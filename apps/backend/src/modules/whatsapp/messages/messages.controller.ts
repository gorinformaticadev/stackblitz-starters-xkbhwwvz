import {
  Controller,
  Param,
  Post,
  Body,
  UseInterceptors,
  UploadedFiles,
  Get,
  Delete,
  BadRequestException,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { MessagesService } from './messages.service';

@Controller('whatsapp/messages')
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Post(':ticketId')
  async sendTextMessage(
    @Param('ticketId') ticketId: string,
    @Body() payload: { content: string; options?: any },
  ) {
    // Implementação futura
  }

  @Get(':ticketId')
  async getMessages(@Param('ticketId') ticketId: string) {
    // Implementação futura
  }

  @Post('send-media-multi/:ticketId')
  @UseInterceptors(FilesInterceptor('files'))
  async sendMultiMedia(
    @Param('ticketId') ticketId: string,
    @UploadedFiles() files: Array<Express.Multer.File>,
    @Body() body: any,
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException('Nenhum arquivo enviado');
    }

    if (!ticketId) {
      throw new BadRequestException('ticketId é obrigatório');
    }

    console.log(`[SEND_MULTI_MEDIA] Recebidos ${files.length} arquivo(s) para o ticket ${ticketId}`);

    const results = [];
    const tenantId = body.tenantId || 'default';

    for (const file of files) {
      try {
        const captionKey = `caption_${file.originalname}`;
        const caption = body[captionKey] || '';

        console.log(`[SEND_MULTI_MEDIA] Processando arquivo: ${file.originalname}`);

        const result = await this.messagesService.sendMedia(
          tenantId,
          ticketId,
          file,
          caption
        );

        results.push({
          success: true,
          filename: file.originalname,
          messageId: result?.id || result?.message_id,
          message: result,
        });

        console.log(`[SEND_MULTI_MEDIA] Arquivo enviado com sucesso: ${file.originalname}`);
      } catch (err: any) {
        console.error(`[SEND_MULTI_MEDIA] Erro ao enviar ${file.originalname}:`, err);
        results.push({
          success: false,
          filename: file.originalname,
          error: err?.message || 'Erro desconhecido',
        });
      }
    }

    return results;
  }

  @Delete(':ticketId/:messageId')
  async deleteMessage(
    @Param('ticketId') ticketId: string,
    @Param('messageId') messageId: string,
  ) {
    // Implementação futura
  }
}
