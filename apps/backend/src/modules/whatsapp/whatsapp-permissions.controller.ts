import { Controller, Get, Post, Body, Param, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@core/common/guards/jwt-auth.guard';

@Controller('pluggor-whatsapp/permissions')
@UseGuards(JwtAuthGuard)
export class WhatsappPermissionsController {
    @Get('available')
    async getAvailablePermissions() {
        return [
            {
                resource: 'whatsapp',
                name: 'WhatsApp',
                description: 'Permissões do módulo WhatsApp',
                actions: [
                    {
                        action: 'view_connections',
                        name: 'Visualizar Conexões',
                        description: 'Permite visualizar as conexões do WhatsApp',
                    },
                    {
                        action: 'manage_connections',
                        name: 'Gerenciar Conexões',
                        description: 'Permite criar, editar e excluir conexões do WhatsApp',
                    },
                ],
            },
        ];
    }

    @Get('check/:resource/:action')
    async checkPermission(
        @Param('resource') resource: string,
        @Param('action') action: string,
    ) {
        return { hasPermission: true };
    }
}

@Controller('pluggor-whatsapp/config')
@UseGuards(JwtAuthGuard)
export class WhatsappConfigController {
    @Get('profile-permissions')
    async getProfilePermissions() {
        return {
            'whatsapp_view_connections': { admin: true, user: true },
            'whatsapp_manage_connections': { admin: true, user: true },
        };
    }

    @Post('profile-permissions')
    async updateProfilePermissions(@Body() body: any) {
        return { success: true };
    }
}
