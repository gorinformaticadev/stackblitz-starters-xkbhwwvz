import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@core/prisma/prisma.service';

@Injectable()
export class TagsService {
    constructor(private readonly prisma: PrismaService) {}

    async findAll(tenantId: string) {
        return this.prisma.tag.findMany({
            where: { tenantId },
            orderBy: { name: 'asc' }
        });
    }

    async syncTicketTags(tenantId: string, ticketId: string, tagIds: string[]) {
        const tags = await this.prisma.tag.findMany({ where: { id: { in: tagIds }, tenantId } });
        
        await this.prisma.whatsAppTicketTag.deleteMany({ where: { tenantId, ticketId } });
        
        for (const tag of tags) {
            await this.prisma.whatsAppTicketTag.create({
                data: {
                    tenantId,
                    ticketId,
                    tagId: tag.id,
                    tagName: tag.name,
                    color: tag.color
                }
            });
        }
        return { success: true };
    }

    async create(tenantId: string, sessionId: string, data: { name: string; color: string }) {
        return this.prisma.tag.create({
            data: {
                tenantId,
                sessionId,
                name: data.name,
                color: data.color
            }
        });
    }

    async update(id: string, tenantId: string, data: { name: string; color: string }) {
        const tag = await this.prisma.tag.findFirst({
            where: { id, tenantId }
        });

        if (!tag) {
            throw new NotFoundException('Tag não encontrada');
        }

        return this.prisma.tag.update({
            where: { id },
            data: {
                name: data.name,
                color: data.color
            }
        });
    }

    async delete(id: string, tenantId: string) {
        const tag = await this.prisma.tag.findFirst({
            where: { id, tenantId }
        });

        if (!tag) {
            throw new NotFoundException('Tag não encontrada');
        }

        await this.prisma.tag.delete({
            where: { id }
        });

        return { success: true };
    }
}
