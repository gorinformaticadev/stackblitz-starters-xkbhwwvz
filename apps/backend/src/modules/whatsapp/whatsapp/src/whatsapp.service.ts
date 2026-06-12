import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class WhatsappService {
    private readonly logger = new Logger(WhatsappService.name);

    async sendMessage(instance: any, to: string, content: string, type: string = 'text', options: any = {}) {
        const url = `${instance.api_url}/message/sendText/${instance.instance_name}`;
        const data = {
            number: to,
            text: content,
            ...options
        };

        try {
            const response = await axios.post(url, data, {
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': instance.api_key
                }
            });
            return response.data;
        } catch (error) {
            this.logger.error(`Error sending message: ${error.message}`);
            throw error;
        }
    }

    async sendMedia(instance: any, to: string, mediaUrl: string, type: string, caption?: string) {
        // Implementation for different media types (image, video, audio, document)
        const url = `${instance.api_url}/message/sendMedia/${instance.instance_name}`;
        const data = {
            number: to,
            media: mediaUrl,
            mediatype: type,
            caption: caption
        };

        try {
            const response = await axios.post(url, data, {
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': instance.api_key
                }
            });
            return response.data;
        } catch (error) {
            this.logger.error(`Error sending media: ${error.message}`);
            throw error;
        }
    }

    // Other gateway methods: fetchInstances, logout, restart, getQrCode, etc.
}
