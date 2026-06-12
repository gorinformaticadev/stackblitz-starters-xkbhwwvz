import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { InstancesService } from './instances.service';
import { TenantId } from '../shared/decorators/tenant-id.decorator';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';
// import { PermissionGuard } from '../shared/guards/permission.guard';

@UseGuards(JwtAuthGuard)
@Controller('whatsapp/instances')
export class InstancesController {
    constructor(private service: InstancesService) {}

    @Get()
    async list(@TenantId() tenantId: string) {
        return this.service.list(tenantId);
    }

    @Get(':id')
    async getOne(@Param('id') id: string, @TenantId() tenantId: string) {
        return this.service.getOne(id, tenantId);
    }

    @Post()
    async create(@TenantId() tenantId: string, @Body() data: any) {
        return this.service.create(tenantId, data);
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
