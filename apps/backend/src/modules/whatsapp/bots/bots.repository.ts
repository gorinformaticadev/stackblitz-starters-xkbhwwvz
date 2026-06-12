import { Injectable } from '@nestjs/common';
import { PrismaService } from '@core/prisma/prisma.service';

@Injectable()
export class BotsRepository {
    constructor(private readonly prisma: PrismaService) {}

    async findAllFlows(tenantId: string) {
        return (this.prisma as any).mod_pluggor_whatsapp_bot_flows.findMany({
            where: { tenant_id: tenantId },
            include: { nodes: true, edges: true },
            orderBy: { priority: 'desc' }
        });
    }

    async findFlowById(id: string, tenantId: string) {
        return (this.prisma as any).mod_pluggor_whatsapp_bot_flows.findFirst({
            where: { id, tenant_id: tenantId },
            include: { nodes: true, edges: true }
        });
    }

    async createFlow(tenantId: string, data: any) {
        const { nodes, edges, ...flowData } = data;
        return (this.prisma as any).mod_pluggor_whatsapp_bot_flows.create({
            data: {
                ...flowData,
                tenant_id: tenantId,
                nodes: nodes ? { create: nodes } : undefined,
                edges: edges ? { create: edges } : undefined
            }
        });
    }

    async updateFlow(id: string, tenantId: string, data: any) {
        // Simple update without complex node/edge management for now
        return (this.prisma as any).mod_pluggor_whatsapp_bot_flows.update({
            where: { id, tenant_id: tenantId },
            data
        });
    }

    async deleteFlow(id: string, tenantId: string) {
        return (this.prisma as any).mod_pluggor_whatsapp_bot_flows.delete({
            where: { id, tenant_id: tenantId }
        });
    }
}
