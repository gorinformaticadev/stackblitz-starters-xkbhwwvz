import { useEffect } from 'react';
import { messageService } from '../services/message.service';
import { useMessageStore } from '../stores/message.store';
import { useConversationStore } from '../stores/conversation.store';

export const useMessages = () => {
    const { setMessages, setIsLoading } = useMessageStore();
    const { selectedConversation } = useConversationStore();

    useEffect(() => {
        const fetchMessages = async () => {
            if (!selectedConversation?.id) {
                setMessages([]);
                return;
            }

            try {
                setIsLoading(true);
                const rawMessages = await messageService.fetchMessages(selectedConversation.id);
                
                const mappedMessages = rawMessages.map(data => ({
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
                }));

                setMessages(mappedMessages);
            } catch (error) {
                console.error('Failed to fetch messages:', error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchMessages();
    }, [selectedConversation?.id, setMessages, setIsLoading]);
};
