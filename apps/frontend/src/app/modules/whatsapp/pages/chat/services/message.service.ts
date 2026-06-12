import api from '@/lib/api';
import { IMessage } from '../types/chat.types';

export const messageService = {
    async fetchMessages(ticketId: string): Promise<any[]> {
        const response = await api.get(`/whatsapp/tickets/${ticketId}/messages`);
        return Array.isArray(response.data) ? response.data : [];
    },

    async sendMessage(ticketId: string, content: string, options?: any): Promise<any> {
        return await api.post(`/whatsapp/tickets/${ticketId}/messages`, {
            content,
            options
        });
    },

    async editMessage(messageId: string, content: string): Promise<void> {
        await api.put(`/whatsapp/messages/${messageId}`, { content });
    },

    async sendMedia(ticketId: string, file: File, caption?: string, options?: any): Promise<any> {
        const formData = new FormData();
        formData.append('file', file);
        if (caption) formData.append('caption', caption);
        if (options) formData.append('options', JSON.stringify(options));

        return await api.post(`/whatsapp/tickets/${ticketId}/messages/media`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
    },

    async reactToMessage(ticketId: string, messageId: string, emoji: string | null): Promise<void> {
        await api.post(`/whatsapp/tickets/${ticketId}/messages/${messageId}/react`, { emoji });
    }
};
