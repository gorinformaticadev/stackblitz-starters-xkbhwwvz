import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { TagsService } from './tags.service';
import { TenantId } from '../shared/decorators/tenant-id.decorator';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('whatsapp/tags')
export class TagsController {
    constructor(private readonly tagsService: TagsService) {}

    @Get()
    async findAll(@TenantId() tenantId: string) {
        return this.tagsService.findAll(tenantId);
    }

    @Post('sync')
    async syncTags(
        @TenantId() tenantId: string,
        @Body() body: { ticketId: string; tagIds: string[] }
    ) {
        return this.tagsService.syncTicketTags(tenantId, body.ticketId, body.tagIds);
    }

    @Post()
    async create(
        @TenantId() tenantId: string,
        @Body() body: { name: string; color: string }
    ) {
        // Find first session for default fallback
        const session = await this.tagsService['prisma'].whatsAppSession.findFirst({ where: { tenantId } });
        return this.tagsService.create(tenantId, session?.id || 'default', body);
    }

    @Put(':id')
    async update(
        @Param('id') id: string,
        @TenantId() tenantId: string,
        @Body() body: { name: string; color: string }
    ) {
        return this.tagsService.update(id, tenantId, body);
    }

    @Delete(':id')
    async delete(@Param('id') id: string, @TenantId() tenantId: string) {
        return this.tagsService.delete(id, tenantId);
    }
}
