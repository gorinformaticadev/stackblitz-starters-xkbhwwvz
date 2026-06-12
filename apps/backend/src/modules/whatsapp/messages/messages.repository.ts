import { Injectable } from '@nestjs/common';
import { PrismaService } from '@core/prisma/prisma.service';

@Injectable()
export class MessagesRepository {
    constructor(private readonly prisma: PrismaService) {}

    async findAllByConversation(conversationId: string, tenantId: string, limit: number = 50, offset: number = 0) {
        const messages = await (this.prisma as any).message.findMany({
            where: { conversationId, tenantId },
            orderBy: { timestamp: 'desc' },
            take: limit,
            skip: offset
        });

        return messages.map((m: any) => ({
            id: m.id,
            conversation_id: m.conversationId,
            session_id: m.sessionId,
            message_id: m.messageId,
            from_phone: m.fromPhone,
            to_phone: m.toPhone,
            type: m.type,
            content: m.content,
            media_url: m.mediaUrl,
            media_mime_type: m.mediaMimeType,
            media_filename: m.mediaFilename,
            direction: m.isFromMe ? 'out' : 'in',
            status: m.status,
            quoted_message_id: m.quotedMessageId,
            quoted_content: m.quotedContent,
            quoted_type: m.quotedType,
            quoted_sender: m.quotedSender,
            created_at: m.timestamp,
            createdAt: m.timestamp,
            reactions: m.reactions,
        }));
    }

    async create(tenantId: string, data: any) {
        const conv = await (this.prisma as any).conversation.findUnique({
            where: { id: data.conversation_id || data.conversationId },
            include: { session: true }
        });

        if (!conv) {
            throw new Error(`Conversation not found for id ${data.conversation_id || data.conversationId}`);
        }

        const isFromMe = data.direction === 'out' || data.is_from_me === true || data.isFromMe === true;
        const sessionPhone = conv.session?.phone_number || '';
        const contactPhone = conv.contactPhone;

        const m = await (this.prisma as any).message.create({
            data: {
                tenantId,
                conversationId: conv.id,
                sessionId: conv.sessionId,
                messageId: data.message_id || data.messageId || `msg_${Date.now()}`,
                fromPhone: isFromMe ? sessionPhone : contactPhone,
                toPhone: isFromMe ? contactPhone : sessionPhone,
                type: data.message_type || data.type || 'text',
                content: data.content,
                mediaUrl: data.media_url || data.mediaUrl,
                mediaMimeType: data.media_mime_type || data.mediaMimeType,
                mediaFilename: data.media_filename || data.mediaFilename,
                isFromMe,
                status: data.status || 'sent',
                quotedMessageId: data.quoted_message_id || data.quotedMessageId,
                quotedContent: data.quoted_content || data.quotedContent,
                timestamp: data.createdAt || data.timestamp || new Date(),
                
                originalJid: data.originalJid || data.original_jid,
                normalizedJid: data.normalizedJid || data.normalized_jid,
                senderJid: data.senderJid || data.sender_jid,
                participant: data.participant,
                deviceMetadata: data.deviceMetadata || data.device_metadata,
                resolvedContactId: data.resolvedContactId || data.resolved_contact_id || conv.contactId,
            }
        });

        return {
            id: m.id,
            conversation_id: m.conversationId,
            session_id: m.sessionId,
            message_id: m.messageId,
            from_phone: m.fromPhone,
            to_phone: m.toPhone,
            type: m.type,
            content: m.content,
            media_url: m.mediaUrl,
            media_mime_type: m.mediaMimeType,
            media_filename: m.mediaFilename,
            direction: m.isFromMe ? 'out' : 'in',
            status: m.status,
            quoted_message_id: m.quotedMessageId,
            quoted_content: m.quotedContent,
            quoted_type: m.quotedType,
            quoted_sender: m.quotedSender,
            created_at: m.timestamp,
            createdAt: m.timestamp,
            original_jid: m.originalJid,
            normalized_jid: m.normalizedJid,
            sender_jid: m.senderJid,
            participant: m.participant,
            device_metadata: m.deviceMetadata,
            resolved_contact_id: m.resolvedContactId
        };
    }

    async updateStatus(messageId: string, tenantId: string, status: string) {
        return (this.prisma as any).message.updateMany({
            where: { messageId, tenantId },
            data: { status }
        });
    }
}

