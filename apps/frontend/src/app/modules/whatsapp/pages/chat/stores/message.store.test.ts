import { describe, it, expect, beforeEach } from 'vitest';
import { useMessageStore } from './message.store';
import { IMessage } from '../types/chat.types';

describe('useMessageStore - Event Ledger Conflict Resolution for Reactions', () => {
    beforeEach(() => {
        // Reset the store ledger and messages list before each test
        useMessageStore.getState().setMessages([]);
    });

    const originalMsg: IMessage = {
        id: 'msg_uuid_1',
        content: 'Original message text',
        is_from_me: false,
        created_at: '2026-06-03T18:00:00.000Z',
        type: 'conversation',
        status: 'read',
        reactions: null
    };

    it('Scenario 1: Reaction on edited message retains editCount: 1', () => {
        // 1. Load an edited message into the store (editCount = 1)
        const editedMsg: IMessage = {
            ...originalMsg,
            content: 'Edited message text',
            is_edited: true,
            edit_history: [
                { content: 'Original message text', editedAt: '2026-06-03T18:01:00.000Z' }
            ]
        };
        useMessageStore.getState().setMessages([editedMsg]);

        // Verify initial state has editCount = 1
        let ledgerEvent = useMessageStore.getState().ledger['msg_uuid_1'];
        expect(ledgerEvent).toBeDefined();
        expect(ledgerEvent.stateVector.editCount).toBe(1);
        expect(ledgerEvent.stateVector.lifecycle).toBe(3); // 'read' = 3

        // 2. Incoming WS reaction update arrives (lacks edit fields, contains reactions)
        const reactionMsg: IMessage = {
            id: 'msg_uuid_1',
            content: 'Edited message text', // from DB content
            is_from_me: false,
            created_at: '2026-06-03T18:00:00.000Z',
            type: 'conversation',
            reactions: { '5511999999999@s.whatsapp.net': '👍' }
            // status, is_edited, edit_history are unspecified (undefined)
        };

        useMessageStore.getState().addOrUpdateMessage(reactionMsg, 'WS');

        // Verify that the reaction was accepted (committed) and the edit status is preserved!
        ledgerEvent = useMessageStore.getState().ledger['msg_uuid_1'];
        expect(ledgerEvent.stateVector.editCount).toBe(1); // Inherited from stored message
        expect(ledgerEvent.stateVector.lifecycle).toBe(3); // Inherited from stored message
        expect(ledgerEvent.payload.reactions).toEqual({ '5511999999999@s.whatsapp.net': '👍' });
        expect(ledgerEvent.payload.content).toBe('Edited message text');
    });

    it('Scenario 2: Reaction replacement overwrites previous reaction from same JID', () => {
        // 1. Initial state has reaction "👍" from user1
        const initialMsg: IMessage = {
            ...originalMsg,
            reactions: { 'user1@s.whatsapp.net': '👍' }
        };
        useMessageStore.getState().setMessages([initialMsg]);

        // 2. Incoming reaction change event replaces it with "❤️"
        const reactionChangeMsg: IMessage = {
            id: 'msg_uuid_1',
            content: 'Original message text',
            is_from_me: false,
            created_at: '2026-06-03T18:00:00.000Z',
            type: 'conversation',
            reactions: { 'user1@s.whatsapp.net': '❤️' }
        };
        useMessageStore.getState().addOrUpdateMessage(reactionChangeMsg, 'WS');

        // Assert reaction replaced
        const ledgerEvent = useMessageStore.getState().ledger['msg_uuid_1'];
        expect(ledgerEvent.payload.reactions).toEqual({ 'user1@s.whatsapp.net': '❤️' });
    });

    it('Scenario 3: REST Rehydration preserves WebSocket reactions', () => {
        // 1. Load message with a WebSocket reaction
        const wsMsg: IMessage = {
            ...originalMsg,
            reactions: { 'user1@s.whatsapp.net': '👍' }
        };
        useMessageStore.getState().addOrUpdateMessage(wsMsg, 'WS');

        // Verify it is priority 2
        let ledgerEvent = useMessageStore.getState().ledger['msg_uuid_1'];
        expect(ledgerEvent.sourcePriority).toBe(2);

        // 2. REST rehydration occurs (e.g. background polling or page focus loading message list)
        // The REST payload has the same reactions (or different, but it has priority 1)
        const restMsg: IMessage = {
            ...originalMsg,
            reactions: { 'user1@s.whatsapp.net': '👍' }
        };
        useMessageStore.getState().setMessages([restMsg]); // matches REST query loading list

        // Assert reactions are still present and we do not regress or lose state
        ledgerEvent = useMessageStore.getState().ledger['msg_uuid_1'];
        expect(ledgerEvent.payload.reactions).toEqual({ 'user1@s.whatsapp.net': '👍' });
    });

    it('Scenario 4: Reaction removal updates state correctly and preserves editCount', () => {
        // 1. Store has reaction "👍" and edit history
        const initialMsg: IMessage = {
            ...originalMsg,
            is_edited: true,
            edit_history: [{ content: 'Original message text', editedAt: '2026-06-03T18:01:00.000Z' }],
            reactions: { 'user1@s.whatsapp.net': '👍' }
        };
        useMessageStore.getState().setMessages([initialMsg]);

        // 2. Reaction removal arrives (JID deleted or reactions set to null/empty object)
        const reactionRemoveMsg: IMessage = {
            id: 'msg_uuid_1',
            content: 'Original message text',
            is_from_me: false,
            created_at: '2026-06-03T18:00:00.000Z',
            type: 'conversation',
            reactions: {} // empty object signifies reaction cleared
        };

        useMessageStore.getState().addOrUpdateMessage(reactionRemoveMsg, 'WS');

        // Assert reactions cleared but editCount and lifecycle remain preserved
        const ledgerEvent = useMessageStore.getState().ledger['msg_uuid_1'];
        expect(ledgerEvent.payload.reactions).toEqual({});
        expect(ledgerEvent.stateVector.editCount).toBe(1);
        expect(ledgerEvent.stateVector.lifecycle).toBe(3);
    });

    it('Scenario 5: Out of order delayed reaction snapshot regression prevention', () => {
        // 1. Initial state has reaction snapshot A+B (newer)
        const initialMsg: IMessage = {
            ...originalMsg,
            reactions: { 'user1@s.whatsapp.net': '👍', 'user2@s.whatsapp.net': '❤️' },
            updatedAt: '2026-06-03T18:05:00.000Z' // server logical time when B was committed
        };
        useMessageStore.getState().setMessages([initialMsg]);

        // 2. Incoming delayed WS reaction snapshot arrives representing old state A
        // It has a lower logicalTime because it was generated earlier on the server, but arrived late
        const delayedMsg: IMessage = {
            id: 'msg_uuid_1',
            content: 'Original message text',
            is_from_me: false,
            created_at: '2026-06-03T18:00:00.000Z',
            type: 'conversation',
            reactions: { 'user1@s.whatsapp.net': '👍' },
            updatedAt: '2026-06-03T18:02:00.000Z' // older server logical time
        };

        useMessageStore.getState().addOrUpdateMessage(delayedMsg, 'WS');

        // Verify that the delayed reaction snapshot was discarded, preserving the consolidated A+B state!
        const ledgerEvent = useMessageStore.getState().ledger['msg_uuid_1'];
        expect(ledgerEvent.payload.reactions).toEqual({ 'user1@s.whatsapp.net': '👍', 'user2@s.whatsapp.net': '❤️' });
    });

    it('Scenario 6: Differentiates between incomplete payload (undefined reactions) and legitimate clear (empty/null)', () => {
        // 1. Initial state has reaction snapshot A+B
        const initialMsg: IMessage = {
            ...originalMsg,
            reactions: { 'user1@s.whatsapp.net': '👍', 'user2@s.whatsapp.net': '❤️' },
            updatedAt: '2026-06-03T18:05:00.000Z'
        };
        useMessageStore.getState().setMessages([initialMsg]);

        // 2. Event A: Status update (incomplete payload, reactions: undefined) with newer timestamp
        const statusMsg: IMessage = {
            id: 'msg_uuid_1',
            content: 'Original message text',
            is_from_me: false,
            created_at: '2026-06-03T18:00:00.000Z',
            type: 'conversation',
            status: 'read',
            updatedAt: '2026-06-03T18:06:00.000Z' // newer logical time
        };
        useMessageStore.getState().addOrUpdateMessage(statusMsg, 'WS');

        // Assert reactions preserved because they were not specified (undefined) in the incoming payload
        let ledgerEvent = useMessageStore.getState().ledger['msg_uuid_1'];
        expect(ledgerEvent.payload.reactions).toEqual({ 'user1@s.whatsapp.net': '👍', 'user2@s.whatsapp.net': '❤️' });
        expect(ledgerEvent.payload.status).toBe('read');

        // 3. Event B: Legitimate clear (reactions: {}) with newer timestamp
        const clearMsg: IMessage = {
            id: 'msg_uuid_1',
            content: 'Original message text',
            is_from_me: false,
            created_at: '2026-06-03T18:00:00.000Z',
            type: 'conversation',
            reactions: {}, // empty signifies clear
            updatedAt: '2026-06-03T18:07:00.000Z' // newer logical time
        };
        useMessageStore.getState().addOrUpdateMessage(clearMsg, 'WS');

        // Assert reactions cleared because they were explicitly specified as empty/null in a newer event
        ledgerEvent = useMessageStore.getState().ledger['msg_uuid_1'];
        expect(ledgerEvent.payload.reactions).toEqual({});
    });
});
