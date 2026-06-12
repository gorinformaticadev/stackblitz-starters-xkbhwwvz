import { Injectable, NotFoundException } from '@nestjs/common';
import { TemplatesRepository } from './templates.repository';
import { CreateTemplateDto, UpdateTemplateDto } from './dto/template.dto';

@Injectable()
export class TemplatesService {
    constructor(private readonly repository: TemplatesRepository) {}

    async findAll(tenantId: string) {
        return this.repository.findAll(tenantId);
    }

    async findOne(id: string, tenantId: string) {
        const template = await this.repository.findById(id, tenantId);
        if (!template) {
            throw new NotFoundException('Template não encontrado');
        }
        return template;
    }

    async create(tenantId: string, data: CreateTemplateDto) {
        return this.repository.create(tenantId, data);
    }

    async update(id: string, tenantId: string, data: UpdateTemplateDto) {
        await this.findOne(id, tenantId);
        return this.repository.update(id, tenantId, data);
    }

    async remove(id: string, tenantId: string) {
        await this.findOne(id, tenantId);
        return this.repository.delete(id, tenantId);
    }
}
