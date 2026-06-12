import { Injectable, NotFoundException } from '@nestjs/common';
import { CannedRepliesRepository } from './canned-replies.repository';

@Injectable()
export class CannedRepliesService {
    constructor(private readonly repository: CannedRepliesRepository) {}

    async findAll(tenantId: string) {
        return this.repository.findAll(tenantId);
    }

    async findOne(id: string, tenantId: string) {
        const reply = await this.repository.findById(id, tenantId);
        if (!reply) {
            throw new NotFoundException('Resposta rápida não encontrada');
        }
        return reply;
    }

    async create(tenantId: string, data: any) {
        return this.repository.create(tenantId, data);
    }

    async update(id: string, tenantId: string, data: any) {
        await this.findOne(id, tenantId);
        return this.repository.update(id, tenantId, data);
    }

    async remove(id: string, tenantId: string) {
        await this.findOne(id, tenantId);
        return this.repository.delete(id, tenantId);
    }

    async use(id: string, tenantId: string) {
        await this.findOne(id, tenantId);
        return this.repository.incrementUsage(id, tenantId);
    }
}
