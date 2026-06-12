import { Injectable, NotFoundException } from '@nestjs/common';
import { MessagesRepository } from './messages.repository';
import { ConversationsService } from '../conversations/conversations.service';
import { WhatsappService } from '../whatsapp.service';
import { MediaStorageService } from '../media-storage.service';

@Injectable()
export class MessagesService {
    constructor(
        private readonly repository: MessagesRepository,
        private readonly conversationsService: ConversationsService,
        private readonly whatsappService: WhatsappService,
        private readonly mediaStorageService: MediaStorageService
    ) {}

    async findByConversation(conversationId: string, tenantId: string, query: any) {
        const limit = query.limit ? parseInt(query.limit) : 50;
        const offset = query.offset ? parseInt(query.offset) : 0;
        return this.repository.findAllByConversation(conversationId, tenantId, limit, offset);
    }

    async sendMessage(tenantId: string, conversationId: string, content: string, staffId?: string, options?: any) {
        const conversation = await this.conversationsService.findOne(conversationId, tenantId);
        
        // Send via WhatsApp Service (checks evolution vs local)
        const result = await this.whatsappService.sendMessage(
            conversation.session_id,
            conversation.alt_jid || conversation.contact_phone,
            content,
            options
        );

        // Save to database
        const savedMessage = await this.repository.create(tenantId, {
            conversation_id: conversationId,
            message_id: result.messageId || `sent_${Date.now()}`,
            sender_id: 'me',
            direction: 'out',
            message_type: 'text',
            content,
            staff_id: staffId,
            status: 'sent',
            originalJid: conversation.alt_jid || conversation.contact_phone
        });

        // Update conversation last message and reset unread count
        const updatedConv = await this.conversationsService.update(conversationId, tenantId, {
            last_message: content,
            last_message_time: new Date(),
            unread_count: 0
        });

        // Broadcast to WebSocket in real-time
        const notificationPayload = {
            ...savedMessage,
            is_group: conversation.is_group || conversation.alt_jid?.endsWith('@g.us'),
            isGroup: conversation.is_group || conversation.alt_jid?.endsWith('@g.us')
        };
        this.whatsappService.whatsappGateway.notifyNewMessage(tenantId, notificationPayload);
        this.whatsappService.whatsappGateway.notifyConversationUpdate(tenantId, updatedConv);

        return savedMessage;
    }

    async sendMedia(tenantId: string, conversationId: string, file: any, caption?: string, staffId?: string) {
        const conversation = await this.conversationsService.findOne(conversationId, tenantId);
        const session = await this.whatsappService.getSession(conversation.session_id);
        
        if (!session) {
            throw new NotFoundException('Sessão do WhatsApp não encontrada');
        }

        // Save file locally first
        const saved = await this.mediaStorageService.saveMedia(
            tenantId,
            session.name,
            conversation.contact_phone,
            file.buffer,
            file.originalname,
            file.mimetype
        );

        const isEvolution = session.api_type === 'evolution';
        
        let mediaUrlToSend = saved.url;
        if (isEvolution) {
            const domain = process.env.DOMAIN || 'localhost:4000';
            const protocol = process.env.HTTPS_ENABLED === 'true' ? 'https' : 'http';
            const backendUrl = process.env.BACKEND_URL || `${protocol}://${domain}`;
            mediaUrlToSend = saved.url.startsWith('http') ? saved.url : `${backendUrl}${saved.url}`;
        } else {
            mediaUrlToSend = saved.path; // Local absolute path is much more reliable for local Baileys
        }

        const fileType = file.mimetype.split('/')[0]; // image, video, audio

        // Send via WhatsApp Service
        const result = await this.whatsappService.sendMedia(
            conversation.session_id,
            conversation.contact_phone,
            mediaUrlToSend,
            fileType,
            caption,
            file.originalname,
            file.mimetype
        );

        // Save message to database (using the public relative url so the frontend can load it)
        const savedMessage = await this.repository.create(tenantId, {
            conversation_id: conversationId,
            message_id: result.messageId || `sent_${Date.now()}`,
            sender_id: 'me',
            direction: 'out',
            message_type: fileType,
            content: caption || '',
            media_url: saved.url, // relative url /uploads/whatsapp/...
            media_mime_type: file.mimetype,
            media_filename: file.originalname,
            staff_id: staffId,
            status: 'sent'
        });

        // Update conversation last message
        const updatedConv = await this.conversationsService.update(conversationId, tenantId, {
            last_message: caption || `[${fileType}]`,
            last_message_time: new Date(),
            unread_count: 0
        });

        // Broadcast to WebSocket in real-time
        const notificationPayload = {
            ...savedMessage,
            is_group: conversation.is_group || conversation.alt_jid?.endsWith('@g.us'),
            isGroup: conversation.is_group || conversation.alt_jid?.endsWith('@g.us')
        };
        this.whatsappService.whatsappGateway.notifyNewMessage(tenantId, notificationPayload);
        this.whatsappService.whatsappGateway.notifyConversationUpdate(tenantId, updatedConv);

        return savedMessage;
    }
}
