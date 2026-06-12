import { Injectable } from '@nestjs/common';
import { PrismaService } from '@core/prisma/prisma.service';
import { TemplateMapper } from './templates.mapper';
import { CreateTemplateDto, UpdateTemplateDto } from './dto/template.dto';

@Injectable()
export class TemplatesRepository {
    constructor(private readonly prisma: PrismaService) {}

    async findAll(tenantId: string) {
        const records = await (this.prisma as any).mod_pluggor_whatsapp_templates.findMany({
            where: { tenantId },
            orderBy: { createdAt: 'desc' }
        });
        return records.map((r: any) => TemplateMapper.toDto(r));
    }

    async findById(id: string, tenantId: string) {
        const record = await (this.prisma as any).mod_pluggor_whatsapp_templates.findFirst({
            where: { id, tenantId }
        });
        return TemplateMapper.toDto(record);
    }

    async create(tenantId: string, data: CreateTemplateDto) {
        const mappedData = TemplateMapper.toDb(data);
        const record = await (this.prisma as any).mod_pluggor_whatsapp_templates.create({
            data: { ...mappedData, tenantId }
        });
        return TemplateMapper.toDto(record);
    }

    async update(id: string, tenantId: string, data: UpdateTemplateDto) {
        const mappedData = TemplateMapper.toDb(data);
        const record = await (this.prisma as any).mod_pluggor_whatsapp_templates.update({
            where: { id, tenantId },
            data: mappedData
        });
        return TemplateMapper.toDto(record);
    }

    async delete(id: string, tenantId: string) {
        const record = await (this.prisma as any).mod_pluggor_whatsapp_templates.delete({
            where: { id, tenantId }
        });
        return TemplateMapper.toDto(record);
    }
}
