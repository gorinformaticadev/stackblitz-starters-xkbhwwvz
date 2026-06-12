import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '@core/prisma/prisma.service';
import { WhatsappService } from '../whatsapp.service';

const MAX_RETRIES = 3;
const MIN_PENDING_AGE_SECONDS = 60;

@Injectable()
export class ReconciliationWorker {
    private readonly logger = new Logger(ReconciliationWorker.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly whatsappService: WhatsappService
    ) {}

    @Cron(CronExpression.EVERY_MINUTE)
    async reconcile() {
        const cutoffDate = new Date();
        cutoffDate.setSeconds(cutoffDate.getSeconds() - MIN_PENDING_AGE_SECONDS);

        // Buscar registros PENDING antigos e FAILED com retentativas disponíveis
        const pendingMutations = await (this.prisma as any).ticketMutationLedger.findMany({
            where: {
                OR: [
                    {
                        status: 'PENDING',
                        createdAt: { lt: cutoffDate }
                    },
                    {
                        status: 'FAILED',
                        retryCount: { lt: MAX_RETRIES }
                    }
                ]
            },
            take: 50, // Processar em lotes pequenos
            orderBy: { createdAt: 'asc' }
        });

        for (const mutation of pendingMutations) {
            try {
                this.logger.log(`[RECONCILE] Processing mutation ${mutation.id} | op: ${mutation.operation} | retries: ${mutation.retryCount}`);
                
                // TODO: Reimplementar a ação via Baileys usando mutation.payload na Sprint 1
                // await this.whatsappService.executeChatModify(mutation.ticketId, mutation.operation, mutation.payload);

                await (this.prisma as any).ticketMutationLedger.update({
                    where: { id: mutation.id },
                    data: {
                        status: 'SYNCED',
                        completedAt: new Date()
                    }
                });
            } catch (error: any) {
                const newRetryCount = mutation.retryCount + 1;
                const newStatus = newRetryCount >= MAX_RETRIES ? 'FAILED_PERMANENT' : 'FAILED';

                this.logger.error(`[RECONCILE] Mutation ${mutation.id} failed (attempt ${newRetryCount}): ${error.message}`);

                await (this.prisma as any).ticketMutationLedger.update({
                    where: { id: mutation.id },
                    data: {
                        status: newStatus,
                        retryCount: newRetryCount,
                        lastRetryAt: new Date(),
                        failureReason: error.message?.slice(0, 255)
                    }
                });
            }
        }
    }

    @Cron(CronExpression.EVERY_DAY_AT_3AM)
    async cleanOldLedgerEntries() {
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - 15);

        const deleted = await (this.prisma as any).whatsAppChatLedger.deleteMany({
            where: { createdAt: { lt: cutoffDate } }
        });

        this.logger.log(`[RETENTION] Deleted ${deleted.count} ledger entries older than 15 days`);
    }
}
