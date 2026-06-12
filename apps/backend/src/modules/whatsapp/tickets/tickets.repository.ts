import { Injectable } from '@nestjs/common';
import { PrismaService } from '@core/prisma/prisma.service';

@Injectable()
export class WhatsappTicketRepository {
    constructor(private readonly prisma: PrismaService) {}

    /**
     * Incrementa logicalTime usando OCC (Optimistic Concurrency Control).
     * Retorna true se o update foi bem-sucedido, false se houve conflito de versão.
     */
    async incrementLogicalTimeOCC(
        ticketId: string,
        tenantId: string,
        currentLogicalTime: number,
        additionalUpdates: Record<string, any> = {}
    ): Promise<boolean> {
        const result = await this.prisma.whatsAppTicket.updateMany({
            where: {
                id: ticketId,
                tenantId,
                logicalTime: currentLogicalTime,
                deletedAt: null
            },
            data: {
                logicalTime: { increment: 1 },
                lastSyncSource: 'LOCAL_ACTION',
                updatedAt: new Date(),
                ...additionalUpdates
            }
        });
        return result.count === 1;
    }

    /**
     * Busca logicalTime atual de um ticket.
     */
    async getTicketLogicalTime(ticketId: string, tenantId: string): Promise<number | null> {
        const ticket = await this.prisma.whatsAppTicket.findFirst({
            where: { id: ticketId, tenantId, deletedAt: null },
            select: { logicalTime: true }
        });
        return ticket?.logicalTime ?? null;
    }
}
