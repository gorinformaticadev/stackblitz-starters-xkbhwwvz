import { Injectable, NotFoundException } from '@nestjs/common';
import { InstancesRepository } from './instances.repository';

@Injectable()
export class InstancesService {
    constructor(private repository: InstancesRepository) {}

    async list(tenantId: string) {
        return this.repository.findAll(tenantId);
    }

    async getOne(id: string, tenantId: string) {
        const instance = await this.repository.findById(id, tenantId);
        if (!instance) {
            throw new NotFoundException('Instância não encontrada');
        }
        return instance;
    }

    async create(tenantId: string, data: any) {
        // Logic to validate with Evolution API could go here
        return this.repository.create(tenantId, data);
    }

    async update(id: string, tenantId: string, data: any) {
        await this.getOne(id, tenantId);
        return this.repository.update(id, tenantId, data);
    }

    async delete(id: string, tenantId: string) {
        await this.getOne(id, tenantId);
        return this.repository.delete(id, tenantId);
    }
}
