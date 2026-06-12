import { create } from 'zustand';
import { IConversation } from '../types/chat.types';

interface ConversationState {
    conversations: IConversation[];
    setConversations: (conversations: IConversation[] | ((prev: IConversation[]) => IConversation[])) => void;
    addOrUpdateConversation: (conversation: IConversation) => void;
    removeConversation: (id: string) => void;
    
    selectedConversation: IConversation | null;
    setSelectedConversation: (conversation: IConversation | null | ((prev: IConversation | null) => IConversation | null)) => void;
    updateSelectedConversation: (partial: Partial<IConversation>) => void;
    
    isLoading: boolean;
    setIsLoading: (isLoading: boolean) => void;
}

export const useConversationStore = create<ConversationState>((set) => ({
    conversations: [],
    setConversations: (conversations) => set((state) => ({ 
        conversations: typeof conversations === 'function' ? conversations(state.conversations) : conversations 
    })),
    addOrUpdateConversation: (conversation) => set((state) => {
        const exists = state.conversations.findIndex(c => c.id === conversation.id);
        if (exists >= 0) {
            const next = [...state.conversations];
            next[exists] = { ...next[exists], ...conversation };
            return { conversations: next };
        }
        return { conversations: [conversation, ...state.conversations] };
    }),
    removeConversation: (id) => set((state) => ({
        conversations: state.conversations.filter(c => c.id !== id)
    })),
    
    selectedConversation: null,
    setSelectedConversation: (conversation) => set((state) => ({
        selectedConversation: typeof conversation === 'function' ? conversation(state.selectedConversation) : conversation
    })),
    updateSelectedConversation: (partial) => set((state) => ({
        selectedConversation: state.selectedConversation ? { ...state.selectedConversation, ...partial } : null
    })),
    
    isLoading: true,
    setIsLoading: (isLoading) => set({ isLoading }),
}));
