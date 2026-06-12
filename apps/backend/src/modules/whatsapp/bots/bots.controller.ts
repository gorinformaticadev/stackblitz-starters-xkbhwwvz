import { Controller, Get, Post, Body, Param, Patch, Delete, UseGuards } from '@nestjs/common';
import { BotsService } from './bots.service';
import { TenantId } from '../shared/decorators/tenant-id.decorator';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('whatsapp/bots')
export class BotsController {
    constructor(private readonly botsService: BotsService) {}

    @Get('flows')
    async findAllFlows(@TenantId() tenantId: string) {
        return this.botsService.findAllFlows(tenantId);
    }

    @Get('flows/:id')
    async findFlow(
        @Param('id') id: string,
        @TenantId() tenantId: string
    ) {
        return this.botsService.findFlow(id, tenantId);
    }

    @Post('flows')
    async createFlow(
        @TenantId() tenantId: string,
        @Body() data: any
    ) {
        return this.botsService.createFlow(tenantId, data);
    }

    @Patch('flows/:id')
    async updateFlow(
        @Param('id') id: string,
        @TenantId() tenantId: string,
        @Body() data: any
    ) {
        return this.botsService.updateFlow(id, tenantId, data);
    }

    @Delete('flows/:id')
    async removeFlow(
        @Param('id') id: string,
        @TenantId() tenantId: string
    ) {
        return this.botsService.removeFlow(id, tenantId);
    }
}
