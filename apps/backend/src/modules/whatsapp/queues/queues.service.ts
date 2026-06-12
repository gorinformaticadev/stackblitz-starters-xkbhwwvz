import { Injectable, NotFoundException } from '@nestjs/common';
import { QueuesRepository } from './queues.repository';

@Injectable()
export class QueuesService {
    constructor(private readonly repository: QueuesRepository) {}

    async findAll(tenantId: string) {
        return this.repository.findAll(tenantId);
    }

    async findOne(id: string, tenantId: string) {
        const queue = await this.repository.findById(id, tenantId);
        if (!queue) {
            throw new NotFoundException('Fila de atendimento não encontrada');
        }
        return queue;
    }

    async create(tenantId: string, data: { name: string; color: string }) {
        return this.repository.create(tenantId, data);
    }

    async update(id: string, tenantId: string, data: { name?: string; color?: string }) {
        await this.findOne(id, tenantId);
        return this.repository.update(id, tenantId, data);
    }

    async remove(id: string, tenantId: string) {
        await this.findOne(id, tenantId);
        return this.repository.delete(id, tenantId);
    }
}
