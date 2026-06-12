import { Controller, Get, Post, Body, Param, Patch, Delete, UseGuards } from '@nestjs/common';
import { TemplatesService } from './templates.service';
import { TenantId } from '../shared/decorators/tenant-id.decorator';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';
import { CreateTemplateDto, UpdateTemplateDto } from './dto/template.dto';

@UseGuards(JwtAuthGuard)
@Controller('whatsapp/templates')
export class TemplatesController {
    constructor(private readonly templatesService: TemplatesService) {}

    @Get()
    async findAll(@TenantId() tenantId: string) {
        return this.templatesService.findAll(tenantId);
    }

    @Get(':id')
    async findOne(
        @Param('id') id: string,
        @TenantId() tenantId: string
    ) {
        return this.templatesService.findOne(id, tenantId);
    }

    @Post()
    async create(
        @TenantId() tenantId: string,
        @Body() data: CreateTemplateDto
    ) {
        return this.templatesService.create(tenantId, data);
    }

    @Patch(':id')
    async update(
        @Param('id') id: string,
        @TenantId() tenantId: string,
        @Body() data: UpdateTemplateDto
    ) {
        return this.templatesService.update(id, tenantId, data);
    }

    @Delete(':id')
    async remove(
        @Param('id') id: string,
        @TenantId() tenantId: string
    ) {
        return this.templatesService.remove(id, tenantId);
    }
}
