import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class CrmService {
    private readonly logger = new Logger(CrmService.name);

    async createLeadFromWhatsapp(tenantId: string, contactData: { name: string, phone: string, profilePicture?: string }) {
        this.logger.log(`Auto-criando lead para o contato ${contactData.phone} no tenant ${tenantId}`);
        
        // Esta é uma implementação simulada. Em um cenário real, isso chamaria o módulo de CRM.
        // Aqui poderíamos emitir um evento ou chamar um repositório compartilhado.
        return {
            id: 'mock-lead-id',
            status: 'created',
            source: 'whatsapp'
        };
    }

    async getContactInfo(tenantId: string, phone: string) {
        // Busca informações do contato no CRM
        return {
            is_client: false,
            crm_id: null,
            tags: ['whatsapp-lead']
        };
    }
}
