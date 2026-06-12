import api from '@/lib/api';
import { IConversation } from '../types/chat.types';

export const chatService = {
    async fetchConversations(): Promise<any[]> {
        const [atendendoResponse, pendentesResponse] = await Promise.all([
            api.get('/whatsapp/tickets', { params: { tab: 'atendendo' } }),
            api.get('/whatsapp/tickets', { params: { tab: 'pendentes' } }),
        ]);

        return [
            ...(Array.isArray(atendendoResponse.data) ? atendendoResponse.data : []),
            ...(Array.isArray(pendentesResponse.data) ? pendentesResponse.data : []),
        ];
    },

    async toggleBot(conversationId: string): Promise<void> {
        await api.post(`/whatsapp/conversations/${conversationId}/toggle-bot`);
    },

    async closeConversation(conversationId: string): Promise<void> {
        await api.post(`/whatsapp/conversations/${conversationId}/close`);
    },

    async deleteMessage(messageId: string): Promise<void> {
        await api.delete(`/whatsapp/messages/${messageId}`);
    },

    async loadQuickMessages(): Promise<any[]> {
        const res = await api.get('/quick-messages');
        return Array.isArray(res.data) ? res.data : [];
    },

    async loadTags(): Promise<any[]> {
        const res = await api.get('/whatsapp/tags');
        return Array.isArray(res.data) ? res.data : [];
    },

    async getAttendants(): Promise<any[]> {
        const res = await api.get('/users/attendants');
        return Array.isArray(res.data) ? res.data : [];
    },

    async getDepartments(): Promise<any[]> {
        const res = await api.get('/departments');
        return Array.isArray(res.data) ? res.data : [];
    },

    async transferTicket(ticketId: string, departmentId?: string, userId?: string): Promise<void> {
        await api.post(`/whatsapp/tickets/${ticketId}/transfer`, {
            departmentId,
            userId,
        });
    },

    async resolveTicket(ticketId: string, tags: string[]): Promise<void> {
        await api.post(`/whatsapp/tickets/${ticketId}/resolve`, { tags });
    }
};
