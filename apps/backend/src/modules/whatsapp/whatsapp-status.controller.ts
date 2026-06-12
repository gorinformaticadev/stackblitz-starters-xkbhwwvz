import { Body, Controller, Delete, Get, HttpException, HttpStatus, Param, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '@core/common/guards/jwt-auth.guard';
import { WhatsappService } from './whatsapp.service';
import { TenantId } from './shared/decorators/tenant-id.decorator';

@Controller('whatsapp/status')
@UseGuards(JwtAuthGuard)
export class WhatsappStatusController {
    constructor(private readonly whatsappService: WhatsappService) {}

    @Get('my-status')
    async getMyStatus(
        @TenantId() tenantId: string,
        @Query('sessionId') sessionId: string,
    ) {
        if (!sessionId) {
            throw new HttpException('sessionId é obrigatório', HttpStatus.BAD_REQUEST);
        }
        try {
            return await this.whatsappService.getMyStatusPosts(tenantId, sessionId);
        } catch (err: any) {
            throw new HttpException(err.message || 'Erro ao buscar status', HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    @Post()
    @UseInterceptors(FileInterceptor('file'))
    async sendStatus(
        @TenantId() tenantId: string,
        @Body() body: { sessionId: string; text?: string; bgColor?: string; isGif?: string; caption?: string },
        @UploadedFile() file?: any,
    ) {
        const { sessionId, text, bgColor, isGif, caption } = body;
        if (!sessionId) {
            throw new HttpException('sessionId é obrigatório', HttpStatus.BAD_REQUEST);
        }
        const isGifBool = isGif === 'true' || isGif === '1' || isGif === 'yes';
        try {
            return await this.whatsappService.sendStatusPost(tenantId, sessionId, {
                text,
                bgColor,
                isGif: isGifBool,
                file,
                caption,
            });
        } catch (err: any) {
            throw new HttpException(err.message || 'Erro ao publicar status', HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    @Delete(':id')
    async deleteStatus(
        @Param('id') id: string,
        @TenantId() tenantId: string,
        @Query('sessionId') sessionId: string,
    ) {
        if (!sessionId) {
            throw new HttpException('sessionId é obrigatório', HttpStatus.BAD_REQUEST);
        }
        try {
            return await this.whatsappService.deleteStatusPost(tenantId, sessionId, id);
        } catch (err: any) {
            throw new HttpException(err.message || 'Erro ao excluir status', HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }
}
