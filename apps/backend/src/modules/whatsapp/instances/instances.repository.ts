import { Injectable } from '@nestjs/common';
import { PrismaService } from '@core/prisma/prisma.service';

@Injectable()
export class InstancesRepository {
    constructor(private readonly prisma: PrismaService) {}

    async findAll(tenantId: string) {
        return (this.prisma as any).mod_pluggor_whatsapp_instances.findMany({
            where: { tenant_id: tenantId, deleted_at: null },
        });
    }

    async findById(id: string, tenantId: string) {
        return (this.prisma as any).mod_pluggor_whatsapp_instances.findFirst({
            where: { id, tenant_id: tenantId, deleted_at: null },
        });
    }

    async create(tenantId: string, data: any) {
        return (this.prisma as any).mod_pluggor_whatsapp_instances.create({
            data: {
                ...data,
                tenant_id: tenantId,
            },
        });
    }

    async update(id: string, tenantId: string, data: any) {
        return (this.prisma as any).mod_pluggor_whatsapp_instances.update({
            where: { id, tenant_id: tenantId },
            data,
        });
    }

    async delete(id: string, tenantId: string) {
        return (this.prisma as any).mod_pluggor_whatsapp_instances.update({
            where: { id, tenant_id: tenantId },
            data: { deleted_at: new Date() },
        });
    }
}
