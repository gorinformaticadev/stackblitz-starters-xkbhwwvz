import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { CampaignsService } from './campaigns.service';
import { TenantId } from '../shared/decorators/tenant-id.decorator';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('whatsapp/campaigns')
export class CampaignsController {
    constructor(private service: CampaignsService) {}

    @Get()
    async list(@TenantId() tenantId: string) {
        return this.service.list(tenantId);
    }

    @Get('stats')
    async getStats(@TenantId() tenantId: string) {
        return this.service.getStats(tenantId);
    }

    @Get(':id')
    async getOne(@Param('id') id: string, @TenantId() tenantId: string) {
        return this.service.getOne(id, tenantId);
    }

    @Post()
    async create(@TenantId() tenantId: string, @Body() data: any) {
        return this.service.create(tenantId, data);
    }

    @Post(':id/toggle-pause')
    async togglePause(@Param('id') id: string, @TenantId() tenantId: string) {
        return this.service.togglePause(id, tenantId);
    }

    @Put(':id')
    async update(@Param('id') id: string, @TenantId() tenantId: string, @Body() data: any) {
        return this.service.update(id, tenantId, data);
    }

    @Delete(':id')
    async delete(@Param('id') id: string, @TenantId() tenantId: string) {
        return this.service.delete(id, tenantId);
    }
}
