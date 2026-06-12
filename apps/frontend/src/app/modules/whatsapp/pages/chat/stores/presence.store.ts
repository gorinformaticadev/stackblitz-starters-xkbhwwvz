import { create } from 'zustand';

/**
 * Store global de presença dos contatos.
 * Indexado por ticketId → 'composing' | 'recording' | 'available' | 'paused' | null
 * Alimentado pelo evento 'presence_update' do socket (page.tsx).
 * Consumido pelo ChatSidebar (cards) e ChatHeader (subtítulo).
 */
interface PresenceState {
    presences: Record<string, string | null>;
    setPresence: (ticketId: string, presence: string | null) => void;
    clearPresence: (ticketId: string) => void;
}

export const usePresenceStore = create<PresenceState>((set) => ({
    presences: {},

    setPresence: (ticketId, presence) =>
        set((state) => ({
            presences: { ...state.presences, [ticketId]: presence },
        })),

    clearPresence: (ticketId) =>
        set((state) => {
            const next = { ...state.presences };
            delete next[ticketId];
            return { presences: next };
        }),
}));
