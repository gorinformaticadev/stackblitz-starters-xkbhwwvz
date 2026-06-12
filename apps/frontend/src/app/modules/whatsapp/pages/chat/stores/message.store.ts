import { create } from 'zustand';
import { IMessage } from '../types/chat.types';

export interface StateVector {
    lifecycle: number; // pending = 0, sent = 1, delivered = 2, read = 3
    editCount: number; // count of edits
    isDeleted: boolean; // terminal state
}

export interface LedgerEvent {
    logicalId: string;
    source: 'WS' | 'REST';
    logicalTime: number;      // server updatedAt or created_at
    stateVector: StateVector;
    sourcePriority: number;   // WS = 2, REST = 1
    payload: IMessage;
}

interface MessageState {
    ledger: Record<string, LedgerEvent>;
    messages: IMessage[];
    setMessages: (messages: IMessage[] | ((prev: IMessage[]) => IMessage[])) => void;
    addOrUpdateMessage: (message: IMessage, source?: 'WS' | 'REST') => void;
    removeMessage: (id: string) => void;
    /**
     * Atomically replaces a temporary/optimistic message (identified by tempId)
     * with the real server-confirmed message.
     */
    replaceMessage: (tempId: string, realMessage: IMessage) => void;
    /**
     * Patches only the status field of a message identified by id OR externalMessageId.
     * Bypasses shouldCommit entirely — the status lifecycle can only move forward
     * (pending → sent → delivered → read). Used by the message_status socket event.
     */
    patchMessageStatus: (msgId: string, status: string) => void;
    isLoading: boolean;
    setIsLoading: (isLoading: boolean) => void;
}

const SOURCE_PRIORITY = {
    WS: 2,
    REST: 1
};

function getLogicalTime(message: IMessage): number {
    // Trava 1: Authority 1: Server updatedAt (monotonic clock from database if present)
    const updateTimeStr = message.updatedAt || message.updated_at;
    if (updateTimeStr) {
        return new Date(updateTimeStr).getTime();
    }
    // Authority 2: creation time
    if (message.created_at) {
        return new Date(message.created_at).getTime();
    }
    // Authority 3: client time fallback
    return Date.now();
}

function getStateVector(message: IMessage, stored?: IMessage): StateVector {
    let lifecycle = 0;
    if (message.status === 'sent') lifecycle = 1;
    else if (message.status === 'delivered') lifecycle = 2;
    else if (message.status === 'read') lifecycle = 3;

    if (stored && !message.status) {
        let storedLifecycle = 0;
        if (stored.status === 'sent') storedLifecycle = 1;
        else if (stored.status === 'delivered') storedLifecycle = 2;
        else if (stored.status === 'read') storedLifecycle = 3;
        lifecycle = storedLifecycle;
    }

    let editCount = 0;
    if (message.is_edited || !!(message as any).editedContent) {
        editCount = 1;
    }
    if (message.edit_history && Array.isArray(message.edit_history)) {
        editCount = Math.max(editCount, message.edit_history.length);
    }

    const editSpecified = message.is_edited !== undefined || (message as any).editedContent !== undefined || message.edit_history !== undefined;
    if (stored && !editSpecified) {
        let storedEditCount = 0;
        if (stored.is_edited || !!(stored as any).editedContent) {
            storedEditCount = 1;
        }
        if (stored.edit_history && Array.isArray(stored.edit_history)) {
            storedEditCount = Math.max(storedEditCount, stored.edit_history.length);
        }
        editCount = storedEditCount;
    }

    const deleteSpecified = message.is_deleted !== undefined || (message as any).deleted !== undefined;
    let isDeleted = !!(message.is_deleted || (message as any).deleted);
    if (stored && !deleteSpecified) {
        isDeleted = !!(stored.is_deleted || (stored as any).deleted);
    }

    return { lifecycle, editCount, isDeleted };
}

function isStateNewerOrEqual(
    stored: StateVector,
    incoming: StateVector,
    storedPriority: number,
    incomingPriority: number
): boolean {
    // Trava 2 & 3: Vectorized comparison with hybrid priority logic

    // 1. Deletion is terminal. If stored is deleted, incoming cannot revert it to active.
    if (stored.isDeleted && !incoming.isDeleted) {
        return false;
    }
    if (incoming.isDeleted && !stored.isDeleted) {
        return true;
    }

    // 2. Check if incoming has newer edit state
    if (incoming.editCount > stored.editCount) {
        return true;
    }
    if (incoming.editCount < stored.editCount) {
        return false;
    }

    // 3. Check lifecycle status evolution (status can only go forward)
    if (incoming.lifecycle > stored.lifecycle) {
        return true;
    }
    if (incoming.lifecycle < stored.lifecycle) {
        return false;
    }

    // 4. Equal state components -> source priority tie-breaker (WS wins by default, else same)
    return incomingPriority >= storedPriority;
}

function shouldCommit(
    stored: LedgerEvent,
    incoming: { logicalTime: number; stateVector: StateVector; sourcePriority: number }
): boolean {
    if (incoming.logicalTime > stored.logicalTime) {
        return true;
    }
    if (incoming.logicalTime < stored.logicalTime) {
        return false;
    }

    // Equal logicalTime: compare state vectors component-by-component (Trava 2)
    return isStateNewerOrEqual(
        stored.stateVector,
        incoming.stateVector,
        stored.sourcePriority,
        incoming.sourcePriority
    );
}

function mergePayloads(stored: IMessage, incoming: IMessage): IMessage {
    const merged = { ...stored };

    // Merge standard properties safely
    for (const key of Object.keys(incoming) as Array<keyof IMessage>) {
        const val = incoming[key];
        if (val !== undefined && val !== null) {
            (merged as any)[key] = val;
        }
    }

    // Double lock terminal state properties to prevent regressions on merge
    const storedDeleted = stored.is_deleted || (stored as any).deleted;
    const incomingDeleted = incoming.is_deleted || (incoming as any).deleted;
    if (storedDeleted || incomingDeleted) {
        merged.is_deleted = true;
    }

    if (stored.is_edited || incoming.is_edited) {
        merged.is_edited = true;
    }

    // Downgrade protection for status lifecycle
    const storedVector = getStateVector(stored);
    const incomingVector = getStateVector(incoming, stored);
    if (storedVector.lifecycle > incomingVector.lifecycle) {
        merged.status = stored.status;
    }

    // Reações são substituídas pelo estado completo mais recente do banco/socket se fornecido
    if (incoming.reactions !== undefined) {
        merged.reactions = incoming.reactions;
    }

    return merged;
}

function computeProjection(ledger: Record<string, LedgerEvent>): IMessage[] {
    return Object.values(ledger)
        .map((event) => event.payload)
        .sort((a, b) => {
            const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
            const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
            if (timeA !== timeB) return timeA - timeB;
            return a.id.localeCompare(b.id);
        });
}

export const useMessageStore = create<MessageState>((set) => ({
    ledger: {},
    messages: [],

    setMessages: (messagesOrUpdater) => set((state) => {
        const prevMessages = state.messages;
        const nextMessages = typeof messagesOrUpdater === 'function' 
            ? messagesOrUpdater(prevMessages) 
            : messagesOrUpdater;

        const isReset = typeof messagesOrUpdater !== 'function';
        const nextLedger = isReset ? {} : { ...state.ledger };

        if (!isReset) {
            // Remove messages that are no longer present in the updated list
            const nextIds = new Set(nextMessages.map((m) => m.id));
            state.messages.forEach((msg) => {
                if (!nextIds.has(msg.id)) {
                    delete nextLedger[msg.id];
                }
            });
        }

        nextMessages.forEach((msg) => {
            const logicalId = msg.id;
            if (!logicalId) return;

            const existing = nextLedger[logicalId];
            const logicalTime = getLogicalTime(msg);
            const stateVector = getStateVector(msg, existing?.payload);
            const source = isReset ? 'REST' : 'WS';
            const sourcePriority = SOURCE_PRIORITY[source];

            if (!existing || shouldCommit(existing, { logicalTime, stateVector, sourcePriority })) {
                nextLedger[logicalId] = {
                    logicalId,
                    source,
                    logicalTime,
                    stateVector,
                    sourcePriority,
                    payload: existing ? mergePayloads(existing.payload, msg) : msg
                };
            }
        });

        const messages = computeProjection(nextLedger);
        return { ledger: nextLedger, messages };
    }),

    addOrUpdateMessage: (message, source = 'WS') => set((state) => {
        const logicalId = message.id;
        if (!logicalId) return {};

        const existing = state.ledger[logicalId];
        const logicalTime = getLogicalTime(message);
        const stateVector = getStateVector(message, existing?.payload);
        const sourcePriority = SOURCE_PRIORITY[source];

        if (!existing || shouldCommit(existing, { logicalTime, stateVector, sourcePriority })) {
            const nextLedger = {
                ...state.ledger,
                [logicalId]: {
                    logicalId,
                    source,
                    logicalTime,
                    stateVector,
                    sourcePriority,
                    payload: existing ? mergePayloads(existing.payload, message) : message
                }
            };
            const messages = computeProjection(nextLedger);
            return { ledger: nextLedger, messages };
        }

        return {};
    }),

    removeMessage: (id) => set((state) => {
        const nextLedger = { ...state.ledger };
        delete nextLedger[id];
        const messages = computeProjection(nextLedger);
        return { ledger: nextLedger, messages };
    }),

    replaceMessage: (tempId, realMessage) => set((state) => {
        const nextLedger = { ...state.ledger };

        // Remove the optimistic/temp entry unconditionally
        delete nextLedger[tempId];

        const logicalId = realMessage.id;
        if (!logicalId) {
            const messages = computeProjection(nextLedger);
            return { ledger: nextLedger, messages };
        }

        const logicalTime = getLogicalTime(realMessage);
        const stateVector = getStateVector(realMessage);

        // Merge with existing ledger entry if the WS already delivered this UUID,
        // but always use the REST payload as the authoritative base.
        const existing = nextLedger[logicalId];
        nextLedger[logicalId] = {
            logicalId,
            source: 'REST',
            logicalTime,
            stateVector,
            sourcePriority: SOURCE_PRIORITY['REST'],
            payload: existing ? mergePayloads(existing.payload, realMessage) : realMessage,
        };

        const messages = computeProjection(nextLedger);
        return { ledger: nextLedger, messages };
    }),

    patchMessageStatus: (msgId, status) => set((state) => {
        // Lifecycle map: lower number = earlier stage
        const lifecycle: Record<string, number> = {
            pending: 0, sent: 1, delivered: 2, read: 3
        };
        const incomingLifecycle = lifecycle[status] ?? -1;
        if (incomingLifecycle < 0) return {};

        // Find ledger entry by id OR by externalMessageId stored in payload
        const key = Object.keys(state.ledger).find(
            (k) =>
                k === msgId ||
                (state.ledger[k].payload as any).externalMessageId === msgId
        );
        if (!key) return {};

        const existing = state.ledger[key];
        const existingLifecycle = lifecycle[existing.payload.status ?? ''] ?? -1;

        // Only advance — never regress the status
        if (incomingLifecycle <= existingLifecycle) return {};

        const nextLedger = {
            ...state.ledger,
            [key]: {
                ...existing,
                stateVector: { ...existing.stateVector, lifecycle: incomingLifecycle },
                payload: { ...existing.payload, status: status as IMessage['status'] },
            },
        };

        const messages = computeProjection(nextLedger);
        return { ledger: nextLedger, messages };
    }),

    isLoading: false,
    setIsLoading: (isLoading) => set({ isLoading }),
}));
