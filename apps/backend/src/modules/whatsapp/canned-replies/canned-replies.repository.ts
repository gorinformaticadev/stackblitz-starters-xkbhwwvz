import { Injectable } from '@nestjs/common';
import { PrismaService } from '@core/prisma/prisma.service';

@Injectable()
export class CannedRepliesRepository {
    constructor(private readonly prisma: PrismaService) {}

    async findAll(tenantId: string) {
        const messages = await this.prisma.quickMessage.findMany({
            where: { tenantId },
            orderBy: { shortcode: 'asc' }
        });
        return messages.map(m => ({
            id: m.id,
            shortcut: m.shortcode,
            title: '',
            content: m.message,
            usageCount: 0
        }));
    }

    async findById(id: string, tenantId: string) {
        const m = await this.prisma.quickMessage.findFirst({
            where: { id, tenantId }
        });
        if (!m) return null;
        return {
            id: m.id,
            shortcut: m.shortcode,
            title: '',
            content: m.message,
            usageCount: 0
        };
    }

    async create(tenantId: string, data: any) {
        const m = await this.prisma.quickMessage.create({
            data: { 
                tenantId,
                shortcode: data.shortcut || 'shortcut',
                message: data.content || ''
            }
        });
        return { id: m.id, shortcut: m.shortcode, title: '', content: m.message, usageCount: 0 };
    }

    async update(id: string, tenantId: string, data: any) {
        const m = await this.prisma.quickMessage.update({
            where: { id },
            data: {
                shortcode: data.shortcut,
                message: data.content
            }
        });
        return { id: m.id, shortcut: m.shortcode, title: '', content: m.message, usageCount: 0 };
    }

    async delete(id: string, tenantId: string) {
        return this.prisma.quickMessage.delete({
            where: { id }
        });
    }

    async incrementUsage(id: string, tenantId: string) {
        // No usage_count in QuickMessage
        return null;
    }
}
