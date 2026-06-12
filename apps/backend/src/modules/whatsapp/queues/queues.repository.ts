import { Injectable } from '@nestjs/common';
import { PrismaService } from '@core/prisma/prisma.service';

@Injectable()
export class QueuesRepository {
    constructor(private readonly prisma: PrismaService) {}

    async findAll(tenantId: string) {
        return (this.prisma as any).mod_pluggor_whatsapp_queues.findMany({
            where: { tenantId },
            orderBy: { createdAt: 'asc' }
        });
    }

    async findById(id: string, tenantId: string) {
        return (this.prisma as any).mod_pluggor_whatsapp_queues.findFirst({
            where: { id, tenantId }
        });
    }

    async create(tenantId: string, data: { name: string; color: string }) {
        return (this.prisma as any).mod_pluggor_whatsapp_queues.create({
            data: {
                tenantId,
                name: data.name,
                color: data.color
            }
        });
    }

    async update(id: string, tenantId: string, data: { name?: string; color?: string }) {
        return (this.prisma as any).mod_pluggor_whatsapp_queues.update({
            where: { id, tenantId },
            data
        });
    }

    async delete(id: string, tenantId: string) {
        return (this.prisma as any).mod_pluggor_whatsapp_queues.delete({
            where: { id, tenantId }
        });
    }
}
