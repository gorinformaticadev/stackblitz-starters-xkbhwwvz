import { Injectable } from '@nestjs/common';
import { PrismaService } from '@core/prisma/prisma.service';

@Injectable()
export class CampaignsRepository {
    constructor(private readonly prisma: PrismaService) {}

    async list(tenantId: string) {
        return (this.prisma as any).mod_pluggor_whatsapp_campaigns.findMany({
            where: { tenant_id: tenantId },
            include: {
                instance: true,
                template: true,
                _count: {
                    select: { recipients: true }
                }
            },
            orderBy: { created_at: 'desc' }
        });
    }

    async getOne(id: string, tenantId: string) {
        return (this.prisma as any).mod_pluggor_whatsapp_campaigns.findFirst({
            where: { id, tenant_id: tenantId },
            include: {
                instance: true,
                template: true,
                recipients: true
            }
        });
    }

    async create(tenantId: string, data: any) {
        return (this.prisma as any).mod_pluggor_whatsapp_campaigns.create({
            data: {
                ...data,
                tenant_id: tenantId
            }
        });
    }

    async update(id: string, tenantId: string, data: any) {
        return (this.prisma as any).mod_pluggor_whatsapp_campaigns.updateMany({
            where: { id, tenant_id: tenantId },
            data
        });
    }

    async delete(id: string, tenantId: string) {
        return (this.prisma as any).mod_pluggor_whatsapp_campaigns.deleteMany({
            where: { id, tenant_id: tenantId }
        });
    }

    async getStats(tenantId: string) {
        const total = await (this.prisma as any).mod_pluggor_whatsapp_campaigns.count({
            where: { tenant_id: tenantId }
        });

        const sending = await (this.prisma as any).mod_pluggor_whatsapp_campaigns.count({
            where: { tenant_id: tenantId, status: 'sending' }
        });

        const completed = await (this.prisma as any).mod_pluggor_whatsapp_campaigns.count({
            where: { tenant_id: tenantId, status: 'completed' }
        });

        const messagesSent = await (this.prisma as any).mod_pluggor_whatsapp_messages.count({
            where: { tenant_id: tenantId, direction: 'outgoing' }
        });

        return {
            total,
            sending,
            completed,
            messages_sent: messagesSent
        };
    }
}
