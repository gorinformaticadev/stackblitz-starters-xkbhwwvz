import { Controller, Get, Post, Body, Param, UseGuards } from '@nestjs/common';
import { GroupsService } from './groups.service';
import { TenantId } from '../shared/decorators/tenant-id.decorator';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('whatsapp/groups')
export class GroupsController {
    constructor(private readonly groupsService: GroupsService) {}

    /**
     * Obter metadados do grupo (cacheado por 5 min)
     */
    @Get(':id/metadata')
    async getGroupMetadata(
        @Param('id') id: string,
        @TenantId() tenantId: string
    ) {
        return this.groupsService.getGroupMetadata(tenantId, id);
    }

    /**
     * Criar um grupo do WhatsApp
     */
    @Post('create')
    async groupCreate(
        @TenantId() tenantId: string,
        @Body() body: { sessionId: string; subject: string; participants: string[] }
    ) {
        return this.groupsService.groupCreate(
            tenantId,
            body.sessionId,
            body.subject,
            body.participants
        );
    }

    /**
     * Atualizar participantes do grupo (Adicionar, Remover, Promover, Rebaixar)
     */
    @Post(':id/participants')
    async groupParticipantsUpdate(
        @Param('id') id: string,
        @TenantId() tenantId: string,
        @Body() body: { action: 'add' | 'remove' | 'promote' | 'demote'; participants: string[] }
    ) {
        return this.groupsService.groupParticipantsUpdate(
            tenantId,
            id,
            body.action,
            body.participants
        );
    }

    /**
     * Atualizar configurações do grupo (Nome, Descrição, Restrição de envio/edição)
     */
    @Post(':id/settings')
    async groupSettingUpdate(
        @Param('id') id: string,
        @TenantId() tenantId: string,
        @Body() body: { setting: 'subject' | 'description' | 'announce' | 'restrict' | 'leave'; value: any }
    ) {
        return this.groupsService.groupSettingUpdate(
            tenantId,
            id,
            body.setting,
            body.value
        );
    }
}
