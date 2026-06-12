import { Controller, Get, Post, Body, Param, Patch, Delete, UseGuards } from '@nestjs/common';
import { QueuesService } from './queues.service';
import { TenantId } from '../shared/decorators/tenant-id.decorator';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('whatsapp/queues')
export class QueuesController {
    constructor(private readonly queuesService: QueuesService) {}

    @Get()
    async findAll(@TenantId() tenantId: string) {
        return this.queuesService.findAll(tenantId);
    }

    @Get(':id')
    async findOne(
        @Param('id') id: string,
        @TenantId() tenantId: string
    ) {
        return this.queuesService.findOne(id, tenantId);
    }

    @Post()
    async create(
        @TenantId() tenantId: string,
        @Body() data: { name: string; color: string }
    ) {
        return this.queuesService.create(tenantId, data);
    }

    @Patch(':id')
    async update(
        @Param('id') id: string,
        @TenantId() tenantId: string,
        @Body() data: { name?: string; color?: string }
    ) {
        return this.queuesService.update(id, tenantId, data);
    }

    @Delete(':id')
    async remove(
        @Param('id') id: string,
        @TenantId() tenantId: string
    ) {
        return this.queuesService.remove(id, tenantId);
    }
}
