import { Injectable } from '@nestjs/common';
import { CampaignsRepository } from './campaigns.repository';

@Injectable()
export class CampaignsService {
    constructor(private repository: CampaignsRepository) {}

    async list(tenantId: string) {
        return this.repository.list(tenantId);
    }

    async getOne(id: string, tenantId: string) {
        return this.repository.getOne(id, tenantId);
    }

    async create(tenantId: string, data: any) {
        return this.repository.create(tenantId, data);
    }

    async update(id: string, tenantId: string, data: any) {
        return this.repository.update(id, tenantId, data);
    }

    async delete(id: string, tenantId: string) {
        return this.repository.delete(id, tenantId);
    }

    async getStats(tenantId: string) {
        return this.repository.getStats(tenantId);
    }

    async togglePause(id: string, tenantId: string) {
        const campaign = await this.getOne(id, tenantId);
        if (!campaign) throw new Error('Campanha não encontrada');

        return this.update(id, tenantId, {
            is_paused: !campaign.is_paused
        });
    }
}
