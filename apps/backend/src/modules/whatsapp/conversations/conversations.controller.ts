import { Controller, Get, Post, Body, Param, Query, Patch, UseGuards } from '@nestjs/common';
import { ConversationsService } from './conversations.service';
import { TenantId } from '../shared/decorators/tenant-id.decorator';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('whatsapp/conversations')
export class ConversationsController {
    constructor(private readonly conversationsService: ConversationsService) {}

    @Get()
    async findAll(
        @TenantId() tenantId: string,
        @Query() filters: any
    ) {
        return this.conversationsService.findAll(tenantId, filters);
    }

    @Get(':id')
    async findOne(
        @Param('id') id: string,
        @TenantId() tenantId: string
    ) {
        return this.conversationsService.findOne(id, tenantId);
    }

    @Patch(':id')
    async update(
        @Param('id') id: string,
        @TenantId() tenantId: string,
        @Body() data: any
    ) {
        return this.conversationsService.update(id, tenantId, data);
    }

    @Post(':id/close')
    async close(
        @Param('id') id: string,
        @TenantId() tenantId: string
    ) {
        return this.conversationsService.close(id, tenantId);
    }

    @Post(':id/toggle-bot')
    async toggleBot(
        @Param('id') id: string,
        @TenantId() tenantId: string
    ) {
        return this.conversationsService.toggleBot(id, tenantId);
    }

    @Post(':id/transfer')
    async transfer(
        @Param('id') id: string,
        @TenantId() tenantId: string,
        @Body() body: { queueId?: string; staffId?: string }
    ) {
        return this.conversationsService.transfer(id, tenantId, body.queueId, body.staffId);
    }
}
