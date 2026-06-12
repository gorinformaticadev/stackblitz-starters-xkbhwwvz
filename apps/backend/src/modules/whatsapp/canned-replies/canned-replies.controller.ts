import { Controller, Get, Post, Body, Param, Patch, Delete, UseGuards } from '@nestjs/common';
import { CannedRepliesService } from './canned-replies.service';
import { TenantId } from '../shared/decorators/tenant-id.decorator';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller(['whatsapp/canned-replies', 'whatsapp/quick-messages'])
export class CannedRepliesController {
    constructor(private readonly cannedRepliesService: CannedRepliesService) {}

    @Get()
    async findAll(@TenantId() tenantId: string) {
        return this.cannedRepliesService.findAll(tenantId);
    }

    @Get(':id')
    async findOne(
        @Param('id') id: string,
        @TenantId() tenantId: string
    ) {
        return this.cannedRepliesService.findOne(id, tenantId);
    }

    @Post()
    async create(
        @TenantId() tenantId: string,
        @Body() data: any
    ) {
        return this.cannedRepliesService.create(tenantId, data);
    }

    @Patch(':id')
    async update(
        @Param('id') id: string,
        @TenantId() tenantId: string,
        @Body() data: any
    ) {
        return this.cannedRepliesService.update(id, tenantId, data);
    }

    @Delete(':id')
    async remove(
        @Param('id') id: string,
        @TenantId() tenantId: string
    ) {
        return this.cannedRepliesService.remove(id, tenantId);
    }

    @Post(':id/use')
    async use(
        @Param('id') id: string,
        @TenantId() tenantId: string
    ) {
        return this.cannedRepliesService.use(id, tenantId);
    }
}
