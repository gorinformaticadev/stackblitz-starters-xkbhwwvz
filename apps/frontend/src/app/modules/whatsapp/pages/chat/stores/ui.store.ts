import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { IMessage } from '../types/chat.types';
import { AtendendoView, TicketTab } from '../utils/ticketTabs';

interface UiState {
    // Sidebar / Conversation List
    searchQuery: string;
    setSearchQuery: (query: string) => void;
    searchExpanded: boolean;
    setSearchExpanded: (expanded: boolean) => void;
    
    tab: TicketTab;
    setTab: (tab: TicketTab) => void;
    
    atendendoSubFilter: AtendendoView;
    setAtendendoSubFilter: (filter: AtendendoView) => void;
    
    filterType: 'all' | 'mine';
    setFilterType: (filter: 'all' | 'mine') => void;
    
    includeGroups: boolean;
    setIncludeGroups: (include: boolean) => void;
    
    queueModalOpen: boolean;
    setQueueModalOpen: (isOpen: boolean) => void;
    
    selectedQueues: string[];
    setSelectedQueues: (queues: string[]) => void;
    
    queueSearch: string;
    setQueueSearch: (query: string) => void;
    
    activeFilter: 'all' | 'unread' | 'groups' | 'me' | 'waiting' | 'bot' | 'closed';
    setActiveFilter: (filter: 'all' | 'unread' | 'groups' | 'me' | 'waiting' | 'bot' | 'closed') => void;
    
    // Drawers / Panels
    isContactDrawerOpen: boolean;
    setContactDrawerOpen: (isOpen: boolean) => void;
    
    // Modals
    transferModalOpen: boolean;
    setTransferModalOpen: (isOpen: boolean) => void;
    
    resolutionModalOpen: boolean;
    setResolutionModalOpen: (isOpen: boolean) => void;
    
    tagModalOpen: boolean;
    setTagModalOpen: (isOpen: boolean) => void;
    
    pixModalOpen: boolean;
    setPixModalOpen: (isOpen: boolean) => void;
    
    templateModalOpen: boolean;
    setTemplateModalOpen: (isOpen: boolean) => void;
    
    // Reply / Editing
    replyingToMessage: IMessage | null;
    setReplyingToMessage: (msg: IMessage | null) => void;
    
    editingMessage: IMessage | null;
    setEditingMessage: (msg: IMessage | null) => void;

    forwardModalOpen: boolean;
    setForwardModalOpen: (isOpen: boolean) => void;

    messageToForward: IMessage | null;
    setMessageToForward: (msg: IMessage | null) => void;
}

export const useUiStore = create<UiState>()(persist((set) => ({
    searchQuery: '',
    setSearchQuery: (query) => set({ searchQuery: query }),
    
    searchExpanded: false,
    setSearchExpanded: (expanded) => set({ searchExpanded: expanded }),
    
    tab: 'atendendo',
    setTab: (tab) => set({ tab }),
    
    atendendoSubFilter: 'geral',
    setAtendendoSubFilter: (filter) => set({ atendendoSubFilter: filter }),
    
    filterType: 'mine',
    setFilterType: (filter) => set({ filterType: filter }),
    
    includeGroups: false,
    setIncludeGroups: (include) => set({ includeGroups: include }),
    
    queueModalOpen: false,
    setQueueModalOpen: (isOpen) => set({ queueModalOpen: isOpen }),
    
    selectedQueues: [],
    setSelectedQueues: (queues) => set({ selectedQueues: queues }),
    
    queueSearch: '',
    setQueueSearch: (query) => set({ queueSearch: query }),
    
    activeFilter: 'all',
    setActiveFilter: (filter) => set({ activeFilter: filter }),
    
    isContactDrawerOpen: false,
    setContactDrawerOpen: (isOpen) => set({ isContactDrawerOpen: isOpen }),
    
    transferModalOpen: false,
    setTransferModalOpen: (isOpen) => set({ transferModalOpen: isOpen }),
    
    resolutionModalOpen: false,
    setResolutionModalOpen: (isOpen) => set({ resolutionModalOpen: isOpen }),
    
    tagModalOpen: false,
    setTagModalOpen: (isOpen) => set({ tagModalOpen: isOpen }),
    
    pixModalOpen: false,
    setPixModalOpen: (isOpen) => set({ pixModalOpen: isOpen }),
    
    templateModalOpen: false,
    setTemplateModalOpen: (isOpen) => set({ templateModalOpen: isOpen }),
    
    replyingToMessage: null,
    setReplyingToMessage: (msg) => set({ replyingToMessage: msg }),
    
    editingMessage: null,
    setEditingMessage: (msg) => set({ editingMessage: msg }),

    forwardModalOpen: false,
    setForwardModalOpen: (isOpen) => set({ forwardModalOpen: isOpen }),

    messageToForward: null,
    setMessageToForward: (msg) => set({ messageToForward: msg }),
}), {
    name: 'whatsapp-chat-filters',
    storage: createJSONStorage(() => localStorage),
    partialize: (state) => ({
        tab: state.tab,
        atendendoSubFilter: state.atendendoSubFilter,
        selectedQueues: state.selectedQueues,
    }),
}));
