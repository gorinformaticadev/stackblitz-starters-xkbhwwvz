import { Controller, Get, Post, Delete, Body, Param, UseGuards, Req, Query, BadRequestException, ConflictException } from '@nestjs/common';
import { WhatsappTicketService } from './tickets.service';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';
import { WhatsappService, normalizeMessageType } from '../whatsapp.service';
import { PrismaService } from '@core/prisma/prisma.service';
import { NotificationEventBus } from '../../../notifications/event-bus';

@Controller('whatsapp/tickets')
@UseGuards(JwtAuthGuard)
export class WhatsappTicketsController {
    constructor(
        private readonly ticketService: WhatsappTicketService,
        private readonly whatsappService: WhatsappService,
        private readonly prisma: PrismaService,
        private readonly notificationEventBus: NotificationEventBus
    ) {}

    private resolveTicketOperationalTarget(ticket: any): string {
        return ticket.contactId || ticket.conversation?.contactId || ticket.conversation?.altJid || ticket.contactPhone;
    }

    @Get('sync-state')
    async syncState(
        @Req() req: any,
        @Query('afterSequence') afterSequence?: string
    ) {
        const tenantId = req.user.tenantId;
        const seq = afterSequence ? parseInt(afterSequence, 10) : null;
        return this.ticketService.getSyncState(tenantId, seq);
    }

    @Post(':id/modify')
    async modifyTicket(
        @Param('id') ticketId: string,
        @Body() body: {
            operation: 'archive' | 'pin' | 'mute' | 'markRead';
            value: any;
        },
        @Req() req: any
    ) {
        const tenantId = req.user.tenantId;
        const userId = req.user.id;
        const userName = req.user.name || 'Atendente';

        try {
            return await this.ticketService.modifyTicketChat(
                tenantId,
                ticketId,
                body.operation,
                body.value,
                userId,
                userName
            );
        } catch (error: any) {
            if (error.status === 409) throw error;
            throw new BadRequestException(error.message || 'Erro ao modificar ticket');
        }
    }

    @Get()
    async findAll(
        @Req() req: any,
        @Query() filters: any
    ) {
        const tenantId = req.user.tenantId;
        try {
            return await this.ticketService.findAll(tenantId, filters, req.user.id);
        } catch (error: any) {
            throw error;
        }
    }

    @Post()
    async createManualTicket(
        @Req() req: any,
        @Body() body: {
            sessionId: string;
            contactPhone: string;
            contactName: string;
            departmentId?: string;
        }
    ) {
        const tenantId = req.user.tenantId;
        const userId = req.user.id;
        const userName = req.user.name || 'Atendente';
        
        try {
            return await this.ticketService.createManualTicket(
                tenantId,
                body.sessionId,
                body.contactPhone,
                body.contactName,
                userId,
                userName,
                body.departmentId || null
            );
        } catch (error: any) {
            throw new BadRequestException(error.message || 'Internal error creating ticket');
        }
    }

    @Get(':id/timeline')
    async getTimeline(
        @Param('id') ticketId: string,
        @Req() req: any
    ) {
        const tenantId = req.user.tenantId;
        return this.ticketService.getTimeline(tenantId, ticketId, req.user.id);
    }

    @Post(':id/read-state')
    async updateReadState(
        @Param('id') ticketId: string,
        @Body() body: { lastReadMessageId?: string | null },
        @Req() req: any
    ) {
        const tenantId = req.user.tenantId;
        const userId = req.user.id;
        const lastReadMessageId = typeof body?.lastReadMessageId === 'string'
            ? body.lastReadMessageId
            : null;

        if (!lastReadMessageId) {
            return { ok: true, updated: false };
        }

                const ticket = await this.prisma.whatsAppTicket.findFirst({
            where: { id: ticketId, tenantId },
            select: { id: true, conversationId: true }
        });

        if (!ticket) {
            return { ok: false, error: 'Ticket not found' };
        }

        const message = await (this.prisma as any).whatsAppTicketMessage.findFirst({
            where: {
                tenantId,
                ticketId,
                OR: [
                    { id: lastReadMessageId },
                    { externalMessageId: lastReadMessageId }
                ]
            },
            select: { id: true, timestamp: true }
        });

        if (!message) {
            return { ok: false, error: 'Message not found' };
        }

        const current = await (this.prisma as any).whatsAppChatUserState.findUnique({
            where: {
                tenantId_chatId_userId: {
                    tenantId,
                    chatId: ticket.conversationId,
                    userId
                }
            }
        });

        if (current?.lastReadAt && current.lastReadAt > message.timestamp) {
            return {
                ok: true,
                updated: false,
                lastReadMessageId: current.lastReadMessageId,
                lastReadAt: current.lastReadAt
            };
        }

        const state = await (this.prisma as any).whatsAppChatUserState.upsert({
            where: {
                tenantId_chatId_userId: {
                    tenantId,
                    chatId: ticket.conversationId,
                    userId
                }
            },
            create: {
                tenantId,
                chatId: ticket.conversationId,
                userId,
                lastReadMessageId,
                lastReadAt: message.timestamp
            },
            update: {
                lastReadMessageId,
                lastReadAt: message.timestamp
            }
        });

        // Conecta leitura ao domínio de notificações
        this.notificationEventBus.publish({
            tenantId,
            type: 'message.read.v1',
            payload: {
                ticketId,
                userId,
                lastReadMessageId,
                timestamp: message.timestamp.toISOString()
            }
        }).catch(err => console.error(`[NotificationDomain] Failed to publish message.read.v1: ${err.message}`));

        return {
            ok: true,
            updated: true,
            lastReadMessageId: state.lastReadMessageId,
            lastReadAt: state.lastReadAt
        };
    }

    @Post(':id/return-to-pending')
    async returnToPending(
        @Param('id') ticketId: string,
        @Req() req: any
    ) {
        const tenantId = req.user.tenantId;
        return await this.ticketService.returnToPending(tenantId, ticketId);
    }

    @Post(':id/messages')
    async sendMessage(
        @Param('id') ticketId: string,
        @Body() body: { content: string, options?: any },
        @Req() req: any
    ) {
        const tenantId = req.user.tenantId;
        const staffId = req.user.id;

        const ticket = await this.prisma.whatsAppTicket.findFirst({
            where: { id: ticketId, tenantId },
            include: { conversation: true }
        });

        if (!ticket) {
            throw new Error('Ticket not found');
        }

        const remoteJid = this.resolveTicketOperationalTarget(ticket);

        const quotedMessage = body.options?.quoted;
        const quotedMessageId = quotedMessage?.externalMessageId || quotedMessage?.id || null;
        const quotedContent = quotedMessage?.content || null;
        const quotedType = quotedMessage ? normalizeMessageType(quotedMessage.type) : null;

        let quotedSender = null;
        let quotedDbMsg = null;

        if (quotedMessage) {
            quotedDbMsg = await (this.prisma as any).whatsAppTicketMessage.findFirst({
                where: {
                    tenantId,
                    OR: [
                        { id: quotedMessage.id },
                        { externalMessageId: quotedMessage.id },
                        { externalMessageId: quotedMessageId }
                    ]
                }
            });

            if (quotedDbMsg) {
                if (quotedDbMsg.direction === 'out') {
                    if (quotedDbMsg.senderUserId) {
                        const user = await this.prisma.user.findUnique({
                            where: { id: quotedDbMsg.senderUserId },
                            select: { name: true }
                        });
                        quotedSender = user?.name || 'Você';
                    } else {
                        quotedSender = 'Você';
                    }
                } else {
                    const isGroup = ticket.conversation?.altJid?.endsWith('@g.us');
                    if (isGroup && quotedDbMsg.fromPhone) {
                        const identity = await (this.prisma as any).mod_pluggor_whatsapp_contact_identities.findUnique({
                            where: { tenantId_jid: { tenantId, jid: quotedDbMsg.fromPhone } },
                            include: { contact: true }
                        });
                        quotedSender = identity?.contact?.nomeExibicao || identity?.contact?.nomeWhatsapp || 'Contato';
                    } else {
                        quotedSender = ticket.conversation?.contactName || 'Contato';
                    }
                }
            } else {
                quotedSender = quotedMessage.participant_name || quotedMessage.senderName || 'Contato';
            }
        }

        // Send via WhatsApp Service
        const result = await this.whatsappService.sendMessage(
            ticket.conversation.sessionId,
            remoteJid,
            body.content,
            {
                ...body.options,
                conversationId: ticket.conversationId,
                tenantId,
                quotedDbMsg
            }
        );

        // Save Ticket Message
        const savedMessage = await (this.prisma as any).whatsAppTicketMessage.create({
            data: {
                tenantId,
                ticketId,
                conversationId: ticket.conversationId,
                sessionId: ticket.conversation.sessionId,
                externalMessageId: result.messageId || `sent_${Date.now()}`,
                direction: 'out',
                senderType: 'user',
                senderUserId: staffId,
                toPhone: remoteJid,
                type: result.templateSnapshot ? 'interactive' : 'conversation',
                content: body.content,
                status: 'sent',
                payload: result.templateSnapshot ?? null,
                quotedMessageId,
                quotedContent,
                quotedType,
                quotedSender
            }
        });

        // Save legacy message for backwards compatibility
        await (this.prisma as any).message.create({
            data: {
                tenantId,
                sessionId: ticket.conversation.sessionId,
                conversationId: ticket.conversationId,
                messageId: result.messageId || `sent_${Date.now()}`,
                fromPhone: 'me',
                toPhone: remoteJid,
                content: body.content,
                type: 'conversation',
                isFromMe: true,
                status: 'sent',
                quotedMessageId,
                quotedContent,
                quotedType,
                quotedSender,
                originalJid: remoteJid
            }
        });

        // Update Ticket
        const updatedTicket = await this.prisma.whatsAppTicket.update({
            where: { id: ticketId },
            data: {
                lastMessagePreview: body.content.substring(0, 50),
                lastInteractionAt: new Date(),
                status: 'AGUARDANDO_CLIENTE'
            }
        });

        // Update Conversation Last Message
        await this.prisma.conversation.update({
            where: { id: ticket.conversationId },
            data: {
                lastMessage: body.content,
                lastMessageTime: new Date(),
                unreadCount: 0
            }
        });

        await this.ticketService.notifyNewMessage(tenantId, savedMessage);
        await this.ticketService.notifyTicketUpdate(tenantId, updatedTicket);

        return savedMessage;
    }

    @Post(':id/assign')
    async assignTicket(
        @Param('id') ticketId: string,
        @Body() body: any,
        @Req() req: any
    ) {
        const tenantId = req.user.tenantId;
        const currentUserId = req.user.id;
        const currentUserName = req.user.name || 'Atendente';
        
        const targetUserId = body?.userId || currentUserId;
        const queueId = body?.queueId || undefined;
        
        return this.ticketService.assignTicket(tenantId, ticketId, targetUserId, currentUserName, queueId);
    }

    @Post(':id/close')
    async closeTicket(
        @Param('id') ticketId: string,
        @Req() req: any
    ) {
        const tenantId = req.user.tenantId;
        const userId = req.user.id;
        const userName = req.user.name || 'Atendente';
        
        return this.ticketService.closeTicket(tenantId, ticketId, userId, userName);
    }

    @Post(':id/messages/:messageId/edit')
    async editMessage(
        @Param('id') ticketId: string,
        @Param('messageId') messageId: string,
        @Body() body: { content: string },
        @Req() req: any
    ) {
        try {
            const tenantId = req.user.tenantId;

            const ticket = await this.prisma.whatsAppTicket.findFirst({
                where: { id: ticketId, tenantId },
                include: { conversation: true }
            });

            if (!ticket) {
                throw new Error('Ticket not found');
            }

            const message = await this.prisma.whatsAppTicketMessage.findFirst({
                where: { id: messageId, tenantId, ticketId }
            });

            if (!message) {
                throw new Error('Message not found');
            }

            if (message.direction !== 'out') {
                throw new Error('Only outgoing messages can be edited');
            }

            const remoteJid = this.resolveTicketOperationalTarget(ticket);

            await this.whatsappService.editMessage(
                ticket.conversation.sessionId,
                remoteJid,
                message.externalMessageId,
                body.content
            );

            const ticketHistory = message.editHistory ? (Array.isArray(message.editHistory) ? message.editHistory : []) : [];
            ticketHistory.push({ content: message.editedContent || message.content, editedAt: (message.updatedAt || new Date()).toISOString() });

            const updatedMessage = await this.prisma.whatsAppTicketMessage.update({
                where: { id: message.id },
                data: {
                    content: body.content,
                    editedContent: body.content,
                    editedAt: new Date(),
                    editHistory: ticketHistory
                }
            });

            await this.prisma.message.updateMany({
                where: { messageId: message.externalMessageId, tenantId },
                data: {
                    content: body.content
                }
            });

            await this.ticketService.notifyNewMessage(tenantId, updatedMessage);

            return updatedMessage;
        } catch (error: any) {
            throw new BadRequestException(error.message || 'Erro ao editar mensagem');
        }
    }

    @Delete(':id/messages/:messageId')
    async deleteMessage(
        @Param('id') ticketId: string,
        @Param('messageId') messageId: string,
        @Req() req: any
    ) {
        try {
            const tenantId = req.user.tenantId;

            const ticket = await this.prisma.whatsAppTicket.findFirst({
                where: { id: ticketId, tenantId },
                include: { conversation: true }
            });

            if (!ticket) {
                throw new Error('Ticket not found');
            }

            const message = await this.prisma.whatsAppTicketMessage.findFirst({
                where: { id: messageId, tenantId, ticketId }
            });

            if (!message) {
                throw new Error('Message not found');
            }

            if (message.direction !== 'out') {
                throw new Error('Only outgoing messages can be deleted');
            }

            const remoteJid = this.resolveTicketOperationalTarget(ticket);

            await this.whatsappService.deleteMessage(
                ticket.conversation.sessionId,
                remoteJid,
                message.externalMessageId
            );

            const updatedMessage = await this.prisma.whatsAppTicketMessage.update({
                where: { id: message.id },
                data: {
                    content: '[Mensagem apagada]',
                    deleted: true,
                    deletedAt: new Date()
                }
            });

            await this.prisma.message.updateMany({
                where: { messageId: message.externalMessageId, tenantId },
                data: {
                    content: '[Mensagem apagada]'
                }
            });

            await this.ticketService.notifyNewMessage(tenantId, updatedMessage);

            return updatedMessage;
        } catch (error: any) {
            throw new BadRequestException(error.message || 'Erro ao excluir mensagem');
        }
    }

    @Post(':id/messages/:messageId/react')
    async reactToMessage(
        @Param('id') ticketId: string,
        @Param('messageId') messageId: string,
        @Body() body: { emoji: string | null },
        @Req() req: any
    ) {
        try {
            const tenantId = req.user.tenantId;
            return await this.ticketService.reactToMessage(tenantId, ticketId, messageId, body.emoji);
        } catch (error: any) {
            throw new BadRequestException(error.message || 'Erro ao reagir à mensagem');
        }
    }
}
