import { Body, Controller, Delete, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@core/common/guards/jwt-auth.guard';
import { WhatsappService } from './whatsapp.service';
import { TenantId } from './shared/decorators/tenant-id.decorator';

/**
 * Endpoints de conexão (sessões Baileys/Whaileys/Evolution).
 * A página /modules/whatsapp/pages/connection depende destas rotas.
 */
@Controller('whatsapp')
@UseGuards(JwtAuthGuard)
export class WhatsappSessionsController {
    constructor(private readonly whatsappService: WhatsappService) {}

    @Get('sessions')
    async listSessions(@TenantId() tenantId: string) {
        return this.whatsappService.listSessions(tenantId);
    }

    @Post('sessions')
    async createSession(
        @TenantId() tenantId: string,
        @Body()
        body: {
            name: string;
            apiType?: string;
            isDefault?: boolean;
            apiUrl?: string;
            apiKey?: string;
            color?: string;
            allowedQueueIds?: string[];
            defaultQueueId?: string;
        },
    ) {
        return this.whatsappService.createSession(
            tenantId,
            body.name,
            body.apiType,
            body.isDefault,
            body.apiUrl,
            body.apiKey,
            body.color,
            body.allowedQueueIds,
            body.defaultQueueId,
        );
    }

    @Put('sessions/:id')
    async updateSession(
        @Param('id') id: string,
        @TenantId() tenantId: string,
        @Body() body: Record<string, unknown>,
    ) {
        if (body.status === 'connected') {
            return this.whatsappService.connectSession(id, {
                forceNewQr: Boolean(body.forceNewQr),
            });
        }
        if (body.status === 'disconnected') {
            return this.whatsappService.disconnectSession(id, tenantId);
        }

        const updatePayload: Record<string, unknown> = {};
        if (body.name !== undefined) updatePayload.name = body.name;
        if (body.color !== undefined) updatePayload.color = body.color;
        if (body.isDefault !== undefined) updatePayload.is_default = body.isDefault;
        if (body.apiUrl !== undefined) updatePayload.api_url = body.apiUrl;
        if (body.apiKey !== undefined) updatePayload.api_key = body.apiKey;
        if (body.allowedQueueIds !== undefined) updatePayload.allowed_queue_ids = body.allowedQueueIds;
        if (body.defaultQueueId !== undefined) updatePayload.default_queue_id = body.defaultQueueId;

        if (Object.keys(updatePayload).length > 0) {
            return this.whatsappService.updateSession(id, updatePayload, tenantId);
        }
        return { success: true };
    }

    @Delete('sessions/:id')
    async deleteSession(@Param('id') id: string, @TenantId() tenantId: string) {
        return this.whatsappService.deleteSession(id, tenantId);
    }

    @Get('sessions/:id/qr')
    async getSessionQR(@Param('id') id: string, @TenantId() tenantId: string) {
        return this.whatsappService.getSessionQR(id, tenantId);
    }

    /** Compatível com dashboard que ainda chama /whatsapp/instances */
    @Get('instances')
    async listInstancesAlias(@TenantId() tenantId: string) {
        return this.whatsappService.listSessions(tenantId);
    }

    @Get('stats')
    async getStats(@TenantId() tenantId: string) {
        return this.whatsappService.getWhatsappMetrics();
    }
}

