import { useEffect, useCallback } from 'react';
import { chatService } from '../services/chat.service';
import { useConversationStore } from '../stores/conversation.store';
import { toHumanPhone } from '../utils/formatters'; // We need to create this
import { mergeNormalizedTicketFields } from '../utils/ticketNormalizer';

export const useConversations = () => {
    const { setConversations, setIsLoading } = useConversationStore();

    const fetchConversations = useCallback(async () => {
        try {
            setIsLoading(true);
            const rawTickets = await chatService.fetchConversations();
            
            const mappedConversations = rawTickets.map(t => mergeNormalizedTicketFields({
                id: t.id,
                contact_id: t.contactId || t.contact?.id,
                contact_name: t.contact?.nome_exibicao || t.conversation?.contactName || t.contactName,
                contact_phone: toHumanPhone(t.contact?.phone_formatted || t.contact?.phone || t.contactPhone),
                unreadCount: t.unreadCount,
                last_message: t.lastMessagePreview,
                last_message_time: t.lastInteractionAt,
                botActive: t.botActive === true,
                bot_paused: !t.botActive,
                assigned_staff: t.assignedUserId,
                assigned_name: t.assignedUserName,
                status: t.status,
                ticket_number: t.ticketNumber,
                conversation_id: t.conversationId,
                session_id: t.conversation?.sessionId,
                department_id: t.departmentId,
                profile_picture: t.contact?.profile_picture || t.conversation?.profilePicture || t.profilePicture || t.profile_picture,
                is_group: t.conversation?.isGroup ?? t.isGroup ?? false,
                alt_jid: t.conversation?.altJid ?? t.altJid ?? null,
                _ticket: t
            }));

            // Optional: dedupe if backend returns duplicates
            const dedupeConversations = (list: any[]) => {
                const map = new Map();
                for (const c of list) {
                    if (!map.has(c.id)) {
                        map.set(c.id, c);
                    }
                }
                return Array.from(map.values());
            };

            setConversations(dedupeConversations(mappedConversations));
        } catch (error) {
            console.error('Failed to fetch conversations:', error);
        } finally {
            setIsLoading(false);
        }
    }, [setConversations, setIsLoading]);

    useEffect(() => {
        fetchConversations();
    }, [fetchConversations]);

    return { fetchConversations };
};
