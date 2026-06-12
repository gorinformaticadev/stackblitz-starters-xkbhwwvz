import React, { useMemo } from 'react';
import { useConversationStore } from '../../stores/conversation.store';
import { useUiStore } from '../../stores/ui.store';
import { ConversationItem } from './ConversationItem';

export const ConversationList: React.FC = () => {
    const { conversations } = useConversationStore();
    const { searchQuery, activeFilter } = useUiStore();

    const filteredConversations = useMemo(() => {
        let filtered = conversations;

        // Filtro de texto (Search)
        if (searchQuery) {
            const lowerSearch = searchQuery.toLowerCase();
            filtered = filtered.filter(c => 
                (c.contact_name?.toLowerCase() || '').includes(lowerSearch) ||
                (c.contact_phone || '').includes(lowerSearch) ||
                (c.ticket_number && String(c.ticket_number).includes(lowerSearch))
            );
        }

        // Filtros de aba
        switch (activeFilter) {
            case 'unread':
                filtered = filtered.filter(c => c.unreadCount > 0);
                break;
            case 'groups':
                filtered = filtered.filter(c => c.is_group);
                break;
            case 'waiting':
                filtered = filtered.filter(c => c.status === 'AGUARDANDO_CLIENTE');
                break;
            case 'closed':
                filtered = filtered.filter(c => c.status === 'FINALIZADO' || c.status === 'RESOLVIDO');
                break;
            case 'all':
            default:
                // Pode adicionar filtro para remover fechados do "all" se desejar, como está no monolito original.
                // Mas por enquanto, mantemos fiel ao "all" que mostra de acordo com a aba (atendendo, pendentes).
                // No monolito original existia a tab "pendentes", "atendendo", etc.
                break;
        }

        return filtered;
    }, [conversations, searchQuery, activeFilter]);

    if (filteredConversations.length === 0) {
        return (
            <div className="flex justify-center p-8">
                <span className="text-sm text-slate-400">Nenhuma conversa encontrada.</span>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-1">
            {filteredConversations.map(conv => (
                <ConversationItem key={conv.id} conversation={conv} />
            ))}
        </div>
    );
};
