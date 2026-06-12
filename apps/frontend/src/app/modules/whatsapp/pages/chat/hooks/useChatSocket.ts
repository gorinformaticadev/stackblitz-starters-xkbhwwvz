import { useEffect } from 'react';
import { socketService } from '../services/socket.service';
import { useConversationStore } from '../stores/conversation.store';
import { useMessageStore } from '../stores/message.store';
import { mergeNormalizedTicketFields } from '../utils/ticketNormalizer';

export const useChatSocket = () => {
    const { 
        selectedConversation, 
        updateSelectedConversation, 
        addOrUpdateConversation 
    } = useConversationStore();
    
    const { 
        setMessages, 
        addOrUpdateMessage, 
        removeMessage 
    } = useMessageStore();

    useEffect(() => {
        socketService.connect();

        const handleNewMessage = (data: any) => {
            const currentConvId = useConversationStore.getState().selectedConversation?.conversation_id;
            const currentTicketId = useConversationStore.getState().selectedConversation?.id;
            
            const isGroupMsg = data.isGroup || data.is_group || false;
            const matchesTicket = currentTicketId === data.ticketId;
            const matchesConversation = currentConvId === data.conversationId;

            const shouldDisplay = isGroupMsg
                ? matchesConversation
                : (matchesTicket || matchesConversation);

            if (shouldDisplay) {
                const mapped = {
                    id: data.id || data.messageId || data.externalMessageId,
                    content: data.editedContent || data.content,
                    is_from_me: data.direction === 'out' || data.isFromMe,
                    created_at: data.timestamp || data.createdAt || data.date,
                    media_url: data.mediaUrl || data.media_url,
                    media_mime_type: data.mediaMimeType || data.media_mime_type,
                    media_filename: data.mediaFilename || data.media_filename,
                    type: data.type,
                    status: data.status,
                    quoted_message_id: data.quotedMessageId || data.quoted_message_id,
                    quoted_content: data.quotedContent || data.quoted_content,
                    quoted_type: data.quotedType || data.quoted_type,
                    quoted_sender: data.quotedSender || data.quoted_sender,
                    is_forwarded: data.isForwarded || data.is_forwarded || false,
                    locationData: data.locationData || data.location_data || null,
                    reactions: data.reactions || null,
                    updatedAt: data.updatedAt || data.updated_at || null,
                };
                
                // Need to use the getState because closure might have stale selectedConversation
                useMessageStore.getState().addOrUpdateMessage(mapped);
            }
        };

        const handleConversationUpdate = (data: any) => {
            // Update sidebar
            const mappedConv = mergeNormalizedTicketFields({
                id: data.id,
                contact_id: data.contact_id || data.contactId || data.contact?.id,
                contact_name: data.contact_name || data.contactName,
                contact_phone: data.contact_phone || data.contactPhone,
                unreadCount: typeof data.unreadCount === 'number' ? data.unreadCount : (data.unread_count || 0),
                last_message: data.last_message || data.lastMessagePreview || data.lastMessage,
                last_message_time: data.last_message_time || data.lastInteractionAt || data.lastMessageTime,
                botActive: data.botActive === true,
                bot_paused: data.bot_paused ?? (!data.botActive),
                assigned_staff: data.assigned_staff || data.assignedUserId,
                assigned_name: data.assigned_name || data.assignedUserName,
                status: data.status,
                ticket_number: data.ticket_number || data.ticketNumber,
                conversation_id: data.conversation_id || data.conversationId,
                session_id: data.session_id || data.sessionId,
                department_id: data.department_id || data.departmentId,
                is_group: data.is_group || data.isGroup || false,
                alt_jid: data.alt_jid || data.altJid || null,
            });

            addOrUpdateConversation(mappedConv as any);

            // Also update selected conversation if it matches
            const currentSelectedId = useConversationStore.getState().selectedConversation?.id;
            if (currentSelectedId === data.id) {
                updateSelectedConversation({
                    unreadCount: mappedConv.unreadCount,
                    last_message: mappedConv.last_message,
                    last_message_time: mappedConv.last_message_time,
                    status: mappedConv.status,
                    assigned_staff: mappedConv.assigned_staff,
                    assigned_name: mappedConv.assigned_name,
                    botActive: mappedConv.botActive,
                    bot_paused: mappedConv.bot_paused
                });
            }
        };

        const handleMessageStatus = (data: any) => {
            const msgId = data.messageId || data.externalMessageId || data.id;
            if (!msgId || !data.status) return;
            // patchMessageStatus bypassa o CRDT — avança o lifecycle nunca regride.
            useMessageStore.getState().patchMessageStatus(msgId, data.status);
        };

        const handleMessageDeleted = (data: any) => {
            const msgId = data.messageId || data.id;
            if (!msgId) return;

            setMessages((prev) => prev.map(m => {
                if (m.id === msgId) {
                    return { 
                        ...m, 
                        is_deleted: true, 
                        deleted_at: new Date().toISOString() 
                    };
                }
                return m;
            }));
        };

        socketService.on('new_message', handleNewMessage);
        socketService.on('conversation_update', handleConversationUpdate);
        socketService.on('message_status', handleMessageStatus);
        socketService.on('message_deleted', handleMessageDeleted);

        return () => {
            socketService.off('new_message', handleNewMessage);
            socketService.off('conversation_update', handleConversationUpdate);
            socketService.off('message_status', handleMessageStatus);
            socketService.off('message_deleted', handleMessageDeleted);
        };
    }, []); // Only run once on mount

    return socketService.getSocket();
};
