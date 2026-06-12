import { Injectable, NotFoundException } from '@nestjs/common';
import { BotsRepository } from './bots.repository';

@Injectable()
export class BotsService {
    constructor(private readonly repository: BotsRepository) {}

    async findAllFlows(tenantId: string) {
        return this.repository.findAllFlows(tenantId);
    }

    async findFlow(id: string, tenantId: string) {
        const flow = await this.repository.findFlowById(id, tenantId);
        if (!flow) {
            throw new NotFoundException('Fluxo de chatbot não encontrado');
        }
        return flow;
    }

    async createFlow(tenantId: string, data: any) {
        return this.repository.createFlow(tenantId, data);
    }

    async updateFlow(id: string, tenantId: string, data: any) {
        await this.findFlow(id, tenantId);
        return this.repository.updateFlow(id, tenantId, data);
    }

    async removeFlow(id: string, tenantId: string) {
        await this.findFlow(id, tenantId);
        return this.repository.deleteFlow(id, tenantId);
    }
}
