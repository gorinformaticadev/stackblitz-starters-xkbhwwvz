import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class WhatsappGatewayService {
    private readonly logger = new Logger(WhatsappGatewayService.name);

    async sendMessage(instance: any, to: string, content: string, options: any = {}) {
        const baseUrl = (instance.apiUrl || '').trim().replace(/\/+$/, '');
        const instanceName = instance.instanceKey || instance.id;

        try {
            const response = await axios.post(
                `${baseUrl}/message/sendText/${instanceName}`,
                { number: to, text: content, ...options },
                { headers: { 'Content-Type': 'application/json', apikey: instance.apiKey } },
            );
            return response.data;
        } catch (error: any) {
            this.logger.error(`Erro ao enviar mensagem via ${instance.gatewayType}: ${error.message}`);
            throw error;
        }
    }

    async sendMedia(instance: any, to: string, mediaUrl: string, type: string, caption?: string) {
        const baseUrl = (instance.apiUrl || '').trim().replace(/\/+$/, '');
        const instanceName = instance.instanceKey || instance.id;

        try {
            const response = await axios.post(
                `${baseUrl}/message/sendMedia/${instanceName}`,
                { number: to, media: mediaUrl, mediatype: type, caption },
                { headers: { 'Content-Type': 'application/json', apikey: instance.apiKey } },
            );
            return response.data;
        } catch (error: any) {
            this.logger.error(`Erro ao enviar mídia via ${instance.gatewayType}: ${error.message}`);
            throw error;
        }
    }

    async getQrCode(instance: any): Promise<{ qrcode?: string; status?: string }> {
        const baseUrl = (instance.apiUrl || '').trim().replace(/\/+$/, '');
        const instanceName = instance.instanceKey || instance.id;

        try {
            await axios.post(
                `${baseUrl}/instance/create`,
                { instanceName, qrcode: true, integration: 'WHATSAPP-BAILEYS' },
                { headers: { apikey: instance.apiKey } },
            ).catch(() => null);

            const response = await axios.get(
                `${baseUrl}/instance/connect/${instanceName}`,
                { headers: { apikey: instance.apiKey } },
            );

            const data = response.data;
            const qr = data?.qrcode?.base64 || data?.qrcode?.code || data?.qrcode || data?.base64 || data?.code || null;
            const state = String(data?.instance?.state || data?.state || '').toLowerCase();

            return { qrcode: qr, status: state === 'open' ? 'connected' : qr ? 'qr_ready' : 'connecting' };
        } catch (error: any) {
            this.logger.error(`Erro ao obter QR code: ${error.message}`);
            return { status: 'disconnected' };
        }
    }

    async logout(instance: any): Promise<void> {
        const baseUrl = (instance.apiUrl || '').trim().replace(/\/+$/, '');
        const instanceName = instance.instanceKey || instance.id;

        try {
            await axios.delete(
                `${baseUrl}/instance/logout/${instanceName}`,
                { headers: { apikey: instance.apiKey } },
            );
        } catch (error: any) {
            this.logger.warn(`Erro ao desconectar instância: ${error.message}`);
        }
    }
}
