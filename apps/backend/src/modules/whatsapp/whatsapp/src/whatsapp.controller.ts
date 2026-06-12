import { Controller, Get, Post, Param, Delete, Logger, UseGuards } from '@nestjs/common';
import { WhatsappService } from './whatsapp.service';
import { InstancesService } from '../../instances/instances.service';
import { TenantId } from '../../shared/decorators/tenant-id.decorator';
import { JwtAuthGuard } from '@core/common/guards/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('whatsapp')
export class WhatsappController {
    private readonly logger = new Logger(WhatsappController.name);

    constructor(
        private readonly whatsappService: WhatsappService,
        private readonly instancesService: InstancesService,
    ) {}

    // @Get('stats') // Disabled to avoid conflict with WhatsappSessionsController
    // async getStats(@TenantId() tenantId: string) {
    //     // Here we would call repositories to get real counts
    //     return {
    //         sent: 12458,
    //         received: 8234,
    //         contacts: 145,
    //         activeCampaigns: 3
    //     };
    // }

    @Get('instances')
    async listInstances(@TenantId() tenantId: string) {
        return this.instancesService.list(tenantId);
    }

    @Get('instances/connect/:id')
    async connect(@Param('id') id: string, @TenantId() tenantId: string) {
        const instance = await this.instancesService.getOne(id, tenantId);
        // Here we would call Evolution API to get QR Code
        // For now, let's return a dummy QR code or call the service
        return {
            qrcode: 'https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=EvolutionAPI-Mock-Connection',
            status: 'CONNECTING'
        };
    }

    @Post('instances/logout/:id')
    async logout(@Param('id') id: string, @TenantId() tenantId: string) {
        const instance = await this.instancesService.getOne(id, tenantId);
        // Call Evolution API logout
        return { success: true, message: 'Desconectado com sucesso' };
    }

    @Delete('instances/:id')
    async delete(@Param('id') id: string, @TenantId() tenantId: string) {
        return this.instancesService.delete(id, tenantId);
    }
}
