import { useMemo, useCallback } from 'react';
import { useUiStore } from '../stores/ui.store';
import { useConversationStore } from '../stores/conversation.store';
import {
    filterTicketsForView,
    getTicketCounts,
    getVisibleTabs,
    getNextVisibleTab,
    TicketTab,
    AtendendoView,
} from '../utils/ticketTabs';

export const useSidebarLogic = (currentUser?: any) => {
    const conversations = useConversationStore(s => s.conversations) as any[];
    const search = useUiStore(s => s.searchQuery);
    const tab = useUiStore(s => s.tab);
    const atendendoSubFilter = useUiStore(s => s.atendendoSubFilter);
    const selectedQueues = useUiStore(s => s.selectedQueues);

    const counts = useMemo(
        () => getTicketCounts(conversations, { userId: currentUser?.id }),
        [conversations, currentUser?.id],
    );
    const visible = useMemo(() => getVisibleTabs(counts), [counts]);

    const isMatchFilters = useCallback((c: any, currentTab: TicketTab, view: AtendendoView = atendendoSubFilter) => {
        return filterTicketsForView([c], {
            tab: currentTab,
            atendendoView: currentTab === 'atendendo' ? view : undefined,
            userId: currentUser?.id,
            selectedQueues,
        }).length > 0;
    }, [atendendoSubFilter, currentUser?.id, selectedQueues]);

    const filtered = useMemo(() => {
        const domainFiltered = filterTicketsForView(conversations, {
            tab,
            atendendoView: tab === 'atendendo' ? atendendoSubFilter : undefined,
            userId: currentUser?.id,
            selectedQueues,
        });

        return domainFiltered.filter(c => {
            const matchesSearch = (c.contact_name || c.contactName || '').toLowerCase().includes(search.toLowerCase()) ||
                                  (c.contact_phone || c.contactPhone || '').includes(search);
            
            return matchesSearch;
        });
    }, [conversations, search, tab, atendendoSubFilter, currentUser?.id, selectedQueues]);

    return {
        filtered,
        isMatchFilters,
        counts,
        visible,
        nextVisibleSelection: getNextVisibleTab({ tab, view: tab === 'atendendo' ? atendendoSubFilter : 'default' }, visible),
    };
};
