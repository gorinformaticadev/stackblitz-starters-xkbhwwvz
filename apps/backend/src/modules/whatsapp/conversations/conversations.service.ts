import { Injectable, NotFoundException } from '@nestjs/common';
import { ConversationsRepository } from './conversations.repository';
import { PrismaService } from '@core/prisma/prisma.service';

@Injectable()
export class ConversationsService {
    constructor(
        private readonly repository: ConversationsRepository,
        private readonly prisma: PrismaService
    ) {}

    async findAll(tenantId: string, filters: any = {}) {
        const where: any = {};
        
        if (filters.status) {
            where.status = filters.status;
        }

        if (filters.is_group !== undefined) {
            where.is_group = filters.is_group === 'true';
        }

        if (filters.assigned_staff) {
            where.assigned_staff = filters.assigned_staff;
        }

        if (filters.unassigned === 'true') {
            where.assigned_staff = null;
        }

        return this.repository.findAll(tenantId, where);
    }

    async findOne(id: string, tenantId: string) {
        const conversation = await this.repository.findById(id, tenantId);
        if (!conversation) {
            throw new NotFoundException('Conversa não encontrada');
        }
        return conversation;
    }

    async update(id: string, tenantId: string, data: any) {
        await this.findOne(id, tenantId);
        return this.repository.update(id, tenantId, data);
    }

    async close(id: string, tenantId: string) {
        const conversation = await this.findOne(id, tenantId);
        const closedAt = new Date();

        if (conversation.status !== 'closed') {
            try {
                await (this.prisma as any).message.create({
                    data: {
                        tenantId,
                        conversationId: conversation.id,
                        sessionId: conversation.session_id,
                        messageId: `ticket_closed_${conversation.id}_${closedAt.getTime()}`,
                        fromPhone: 'system',
                        toPhone: conversation.contact_phone || 'system',
                        type: 'ticket_closed',
                        content: `Ticket resolvido em ${closedAt.toISOString()}`,
                        isFromMe: true,
                        status: 'system',
                        timestamp: closedAt
                    }
                });
            } catch {
                // O marcador visual nao pode impedir o fechamento do atendimento.
            }
        }

        return this.repository.update(id, tenantId, {
            status: 'closed',
            last_message: 'Atendimento finalizado',
            last_message_time: closedAt
        });
    }

    async toggleBot(id: string, tenantId: string) {
        const conv = await this.findOne(id, tenantId);
        return this.repository.update(id, tenantId, { bot_paused: !conv.bot_paused });
    }

    async transfer(id: string, tenantId: string, queueId?: string, staffId?: string) {
        const conv = await this.findOne(id, tenantId);
        
        const updateData: any = {};
        if (queueId !== undefined) updateData.queue_id = queueId;
        if (staffId !== undefined) updateData.staff_id = staffId;
        
        return this.repository.update(id, tenantId, updateData);
    }
}
