import React from 'react';
import { 
    MessageSquare, Pencil, Clock, AlertCircle, Check, CheckCheck, 
    Image as ImageIcon, FileText, Play, Mic, Headphones,
    ChevronDown, Trash2, Forward, MapPin, ExternalLink, Download, Ban, Eye, Smile
} from 'lucide-react';
import { useConversationStore } from '../stores/conversation.store';
import { useMessageStore } from '../stores/message.store';
import { useUiStore } from '../stores/ui.store';
import { format } from 'date-fns';
import { messageRenderers } from '../../../components/renderers/Registry';
import { messageService } from '../services/message.service';
import '../../../components/whatsapp-renderers.css';
import { MediaPreview, MediaSlide } from '../../../components/media/MediaPreview';
import { IMessage } from '../types/chat.types';
import { API_URL } from '@/lib/api';
import EmojiPicker, { Theme } from 'emoji-picker-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export interface TimelineMessage extends IMessage {
    direction?: string;
    is_deleted?: boolean;
    is_edited?: boolean;
    deleted_at?: string;
    edit_history?: any[];
    location_data?: any;
    createdAt?: string;
    thumbnail?: string;
    quoted_sender?: string | null;
    quoted_type?: string | null;
}

export type GroupedTimelineItem =
  | { kind: 'date'; id: string; label: string }
  | { kind: 'ticket'; id: string; label: string }
  | { kind: 'closed'; id: string; label: string }
  | { kind: 'system_event'; id: string; label: string }
  | { kind: 'message'; id: string; message: TimelineMessage }
  | { kind: 'image_album'; id: string; albumId: string; messages: TimelineMessage[] };

const MAX_ALBUM_GAP = 120000; // 2 minutos em milissegundos
const isImageMsg = (msg: TimelineMessage) => {
    if (!msg || msg.is_deleted) return false;
    if (!msg.media_url) return false;
    const type = msg.type?.toLowerCase() || '';
    const mime = msg.media_mime_type?.toLowerCase() || '';
    const ext = msg.media_filename?.split('.').pop()?.toLowerCase() || '';
    return type.includes('image') || type === 'imagemessage' || mime.includes('image') || ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext);
};

const getMediaType = (msg: TimelineMessage): 'image' | 'video' | 'audio' | 'document' => {
    if (!msg) return 'document';
    const type = msg.type?.toLowerCase() || '';
    const mime = msg.media_mime_type?.toLowerCase() || '';
    const ext = msg.media_filename?.split('.').pop()?.toLowerCase() || '';
    
    if (type.includes('image') || type === 'imagemessage' || mime.includes('image') || ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) {
        return 'image';
    }
    if (type.includes('video') || type === 'videomessage' || mime.includes('video') || ['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext)) {
        return 'video';
    }
    if (type.includes('audio') || type === 'audiomessage' || mime.includes('audio') || ['mp3', 'ogg', 'wav', 'aac'].includes(ext)) {
        return 'audio';
    }
    return 'document';
};

const getMsgTimestamp = (msg: TimelineMessage) => {
    const val = msg.created_at || msg.createdAt;
    if (!val) return 0;
    const parsed = new Date(val).getTime();
    return isNaN(parsed) ? 0 : parsed;
};

const getMsgSender = (msg: TimelineMessage) => {
    return msg.participant_jid || msg.participant_contact?.id || msg.senderParticipant || (msg.is_from_me ? 'me' : 'them');
};

const groupTimelineItems = (timeline: any[]): GroupedTimelineItem[] => {
    if (!timeline || timeline.length === 0) return [];
    
    const grouped: GroupedTimelineItem[] = [];
    let tempImageGroup: any[] = [];

    const flushImageGroup = () => {
        if (tempImageGroup.length === 0) return;
        if (tempImageGroup.length === 1) {
            const item = tempImageGroup[0];
            grouped.push({
                kind: 'message',
                id: String(item.id || item.message?.id),
                message: item.message,
            });
        } else {
            const firstItem = tempImageGroup[0];
            const firstMsg = firstItem.message;
            grouped.push({
                kind: 'image_album',
                id: `album-${firstItem.id}`,
                albumId: `album-${firstMsg.id}`,
                messages: tempImageGroup.map(item => item.message),
            });
        }
        tempImageGroup = [];
    };

    for (const item of timeline) {
        if (item.kind === 'message') {
            const msg = item.message;
            if (isImageMsg(msg)) {
                if (tempImageGroup.length > 0) {
                    const firstMsg = tempImageGroup[0].message;
                    const prevMsg = tempImageGroup[tempImageGroup.length - 1].message;
                    
                    const sameSender = getMsgSender(firstMsg) === getMsgSender(msg);
                    const sameDirection = firstMsg.is_from_me === msg.is_from_me;
                    const timeGap = Math.abs(getMsgTimestamp(msg) - getMsgTimestamp(prevMsg));
                    const isWithinGap = timeGap <= MAX_ALBUM_GAP;

                    if (sameSender && sameDirection && isWithinGap) {
                        tempImageGroup.push(item);
                    } else {
                        flushImageGroup();
                        tempImageGroup.push(item);
                    }
                } else {
                    tempImageGroup.push(item);
                }
            } else {
                flushImageGroup();
                grouped.push({
                    kind: 'message',
                    id: String(item.id || msg?.id),
                    message: msg,
                });
            }
        } else {
            flushImageGroup();
            grouped.push(item);
        }
    }
    flushImageGroup();
    return grouped;
};

// Utilities
const getMediaUrl = (url: string) => {
    if (!url) return '';
    if (url.startsWith('http')) return url;
    const backendUrl = API_URL ? API_URL.replace(/\/api$/, '') : 'http://localhost:4000';
    return backendUrl + url;
};

const normalizePhoneNumber = (phone: string) => {
    if (!phone) return '';
    let normalized = String(phone).replace(/@lid/g, '').replace(/@jid/g, '').replace(/\D/g, '');
    if (normalized.length === 13 && normalized.startsWith('55')) normalized = normalized.substring(2);
    else if (normalized.length > 13) normalized = normalized.substring(0, 11);
    else if (normalized.length === 12 && normalized.startsWith('55')) normalized = normalized.substring(2);
    if (normalized.length === 11) return `(${normalized.slice(0, 2)}) ${normalized.slice(2, 7)}-${normalized.slice(7)}`;
    if (normalized.length === 10) return `(${normalized.slice(0, 2)}) ${normalized.slice(2, 6)}-${normalized.slice(6)}`;
    return normalized;
};

const safeFormat = (d: string | null | undefined, fmt: string) => {
    if (!d) return '';
    try {
        const parsed = new Date(d);
        if (isNaN(parsed.getTime())) return '';
        return format(parsed, fmt, { locale: require('date-fns/locale/pt-BR').ptBR });
    } catch {
        return '';
    }
};
class MessageErrorBoundary extends React.Component<{
    typeKey: string;
    msgId: string;
    children: React.ReactNode;
    fallback: React.ReactNode;
}, {
    hasError: boolean;
}> {
    public state = {
        hasError: false
    };

    public static getDerivedStateFromError(_: Error) {
        return { hasError: true };
    }

    public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
        console.warn('[RegistryRenderError]', this.props.typeKey, this.props.msgId, error, errorInfo);
    }

    public render() {
        if (this.state.hasError) {
            return this.props.fallback;
        }
        return this.props.children;
    }
}

const getRealMessage = (m: any): any => {
    if (!m) return m;
    let current = m;
    while (current) {
        if (current.ephemeralMessage?.message) {
            current = current.ephemeralMessage.message;
            continue;
        }
        if (current.viewOnceMessage?.message) {
            current = current.viewOnceMessage.message;
            continue;
        }
        if (current.viewOnceMessageV2?.message) {
            current = current.viewOnceMessageV2.message;
            continue;
        }
        if (current.documentWithCaptionMessage?.message) {
            current = current.documentWithCaptionMessage.message;
            continue;
        }
        if (current.editedMessage?.message) {
            current = current.editedMessage.message;
            continue;
        }
        if (current.deviceSentMessage?.message) {
            current = current.deviceSentMessage.message;
            continue;
        }
        break;
    }
    return current;
};

const parseVCard = (vcard: string) => {
    if (!vcard) return { name: '', phone: '', email: '', company: '', jobTitle: '' };
    const lines = vcard.split('\n');
    let name = '';
    let phone = '';
    let email = '';
    let company = '';
    let jobTitle = '';

    for (let line of lines) {
        line = line.trim();
        // Remove prefixes like "item1.", "item2.", "item_1." etc.
        const cleanLine = line.replace(/^[a-zA-Z0-9_-]+\./, '');
        if (cleanLine.startsWith('FN:')) {
            name = cleanLine.substring(3).trim();
        } else if (cleanLine.startsWith('TEL;')) {
            const idx = cleanLine.indexOf(':');
            if (idx !== -1) {
                phone = cleanLine.substring(idx + 1).trim();
            }
        } else if (cleanLine.startsWith('TEL:')) {
            phone = cleanLine.substring(4).trim();
        } else if (cleanLine.startsWith('EMAIL;')) {
            const idx = cleanLine.indexOf(':');
            if (idx !== -1) {
                email = cleanLine.substring(idx + 1).trim();
            }
        } else if (cleanLine.startsWith('EMAIL:')) {
            email = cleanLine.substring(6).trim();
        } else if (cleanLine.startsWith('ORG:')) {
            company = cleanLine.substring(4).replace(/;$/, '').trim();
        } else if (cleanLine.startsWith('TITLE:')) {
            jobTitle = cleanLine.substring(6).trim();
        }
    }
    return { name, phone, email, company, jobTitle };
};

export function resolveMessageType(msg: any): string {
    if (!msg) return 'unknown';
    if (msg.is_deleted) return 'deleted';

    // Stickers (avaliados antes de mídias genéricas para evitar detecção errônea como 'image' devido ao mimetype image/webp)
    if (msg.type === 'sticker' || msg.type === 'stickerMessage') return 'sticker';

    // Geolocalização
    const locField = msg.location_data || msg.locationData;
    const locData = locField ? (() => {
        try {
            return typeof locField === 'string' ? JSON.parse(locField) : locField;
        } catch {
            return null;
        }
    })() : null;
    const isLocation = !!(locData && locData.latitude !== undefined && locData.latitude !== null && locData.longitude !== undefined && locData.longitude !== null);
    if (isLocation) return 'location';
    if (msg.type === 'liveLocationMessage') return 'live_location';

    // Mídias
    const mediaUrl = msg.media_url || msg.mediaUrl;
    if (mediaUrl) {
        const type = msg.type?.toLowerCase() || '';
        const mime = (msg.media_mime_type || msg.mediaMimeType)?.toLowerCase() || '';
        const filename = msg.media_filename || msg.mediaFilename || '';
        const ext = filename.split('.').pop()?.toLowerCase() || '';

        if (type.includes('image') || type === 'imagemessage' || mime.includes('image') || ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) {
            return 'image';
        }
        if (type.includes('video') || type === 'videomessage' || mime.includes('video') || ['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext)) {
            return 'video';
        }
        if (type.includes('audio') || type === 'audiomessage' || mime.includes('audio') || ['mp3', 'ogg', 'wav', 'aac'].includes(ext)) {
            return 'audio';
        }
        if (ext === 'pdf' || filename.toLowerCase().endsWith('.pdf') || mime.includes('pdf') || mime === 'application/pdf') {
            return 'pdf';
        }
        return 'document';
    }

    // Mensagens Avançadas e Fluxos Interativos
    if (msg.type === 'buttonsMessage') return 'buttons';
    if (msg.type === 'listMessage') return 'list';
    if (msg.type === 'pollCreationMessage') return 'poll';
    if (msg.type === 'contactMessage' || msg.type === 'contactsArrayMessage' || msg.type === 'contacts') return 'contact';
    
    // Tratamento dinâmico para interactiveMessage, templateMessage ou messageContextInfo (caso o backend tenha classificado incorretamente)
    if (msg.type === 'templateMessage' || msg.type === 'interactiveMessage' || msg.type === 'messageContextInfo') {
        const raw = locData?.rawMessageInfo;
        if (raw) {
            const msgContentObj = raw.message || raw;
            const realMessage = getRealMessage(msgContentObj);
            if (realMessage?.interactiveMessage || realMessage?.templateMessage || realMessage?.buttonsMessage) {
                return 'template';
            }
        }
        if (msg.type === 'templateMessage' || msg.type === 'interactiveMessage') {
            return 'template';
        }
    }
    
    if (msg.type === 'productMessage') return 'product';

    // Reações (Dívida Técnica - Conhecido mas não suportado no frontend)
    if (msg.type === 'reactionMessage') return 'reaction';

    // Mensagem de Texto (default)
    if (msg.content) return 'text';

    return 'unknown';
}


const getPayloadForType = (typeKey: string, msg: any, onPreviewMedia: any) => {
    switch (typeKey) {
        case 'text':
            return { text: msg.content?.replace(/^\[(Imagem|Image|Vídeo|Video|VÃ­deo|VÃ­deo|Áudio|Audio|Ã udio|Documento|Arquivo)\]\s*/i, '').trim() || '' };
        case 'location': {
            const locField = msg.location_data || msg.locationData;
            try {
                return typeof locField === 'string' ? JSON.parse(locField) : locField;
            } catch {
                return locField;
            }
        }
        case 'live_location': {
            const locField = msg.location_data || msg.locationData;
            let data: any = null;
            try {
                data = typeof locField === 'string' ? JSON.parse(locField) : locField;
            } catch {
                data = locField;
            }
            return {
                latitude: data?.latitude,
                longitude: data?.longitude,
                speed: data?.speed,
                lastUpdateAt: msg.updatedAt || msg.createdAt
            };
        }
        case 'image':
        case 'video':
        case 'audio':
        case 'pdf':
        case 'document': {
            let gifPlayback = false;
            if (typeKey === 'video') {
                const locField = msg.location_data || msg.locationData;
                const locData = locField ? (() => {
                    try {
                        return typeof locField === 'string' ? JSON.parse(locField) : locField;
                    } catch {
                        return null;
                    }
                })() : null;

                let raw = locData?.rawMessageInfo;
                if (typeof raw === 'string') {
                    try {
                        raw = JSON.parse(raw);
                    } catch {}
                }
                if (raw) {
                    const msgContentObj = raw.message || raw;
                    const realMessage = getRealMessage(msgContentObj);
                    if (realMessage?.videoMessage?.gifPlayback) {
                        gifPlayback = true;
                    }
                } else {
                    try {
                        if (typeof msg.content === 'string' && msg.content.startsWith('{')) {
                            const parsed = JSON.parse(msg.content);
                            if (parsed.gifPlayback) {
                                gifPlayback = true;
                            }
                        }
                    } catch {}
                }
            }

            const mediaUrl = msg.media_url || msg.mediaUrl || '';
            const filename = msg.media_filename || msg.mediaFilename || 'Arquivo';
            const filesize = msg.media_filesize || msg.mediaFilesize;
            const mimeType = msg.media_mime_type || msg.mediaMimeType;

            return {
                url: getMediaUrl(mediaUrl),
                caption: msg.content,
                fileName: filename,
                size: filesize ? `${Math.round(filesize / 1024)} KB` : undefined,
                extension: mimeType?.split('/')[1] || filename.split('.').pop() || '',
                messageId: msg.id,
                thumbnail: msg.thumbnail ? getMediaUrl(msg.thumbnail) : undefined,
                onPreview: onPreviewMedia,
                duration: '',
                gifPlayback
            };
        }
        case 'sticker':
            return { url: getMediaUrl(msg.media_url || '') };
        case 'buttons': {
            let payload: any = null;
            try {
                if (typeof msg.content === 'string' && msg.content.startsWith('{')) {
                    payload = JSON.parse(msg.content);
                }
            } catch {}

            let body = payload?.text || payload?.contentText || payload?.body || '';
            let footer = payload?.footer || payload?.footerText || '';
            let header = payload?.header || payload?.headerText || '';
            let imageUrl = payload?.image?.url || payload?.imageUrl || undefined;
            let videoUrl = payload?.video?.url || payload?.videoUrl || undefined;
            let buttonsArr = payload?.buttons || [];

            const locField = msg.location_data || msg.locationData;
            const locData = locField ? (() => {
                try {
                    return typeof locField === 'string' ? JSON.parse(locField) : locField;
                } catch {
                    return null;
                }
            })() : null;

            let raw = locData?.rawMessageInfo;
            if (typeof raw === 'string') {
                try {
                    raw = JSON.parse(raw);
                } catch {}
            }

            if (raw) {
                const msgContentObj = raw.message || raw;
                const realMessage = getRealMessage(msgContentObj);
                if (realMessage) {
                    const buttonsMsg = realMessage.buttonsMessage;
                    if (buttonsMsg) {
                        body = buttonsMsg.contentText || body;
                        footer = buttonsMsg.footerText || footer;
                        header = buttonsMsg.headerText || header;
                        if (buttonsMsg.imageMessage) {
                            imageUrl = getMediaUrl(buttonsMsg.imageMessage.url || '');
                        } else if (buttonsMsg.videoMessage) {
                            videoUrl = getMediaUrl(buttonsMsg.videoMessage.url || '');
                        }
                        buttonsArr = buttonsMsg.buttons || buttonsArr;
                    }
                }
            }

            const buttons = buttonsArr.map((btn: any, idx: number) => ({
                id: btn.buttonId || btn.id || String(idx),
                text: btn.buttonText?.displayText || btn.text || 'Clique aqui'
            }));

            return { header, body, footer, buttons, imageUrl, videoUrl };
        }
        case 'list': {
            let payload: any = null;
            try {
                if (typeof msg.content === 'string' && msg.content.startsWith('{')) {
                    payload = JSON.parse(msg.content);
                }
            } catch {}

            let body = payload?.text || payload?.description || payload?.body || '';
            let footer = payload?.footer || payload?.footerText || '';
            let header = payload?.title || payload?.header || '';
            let buttonText = payload?.buttonText || '';
            let rawSections = payload?.sections || [];

            const locField = msg.location_data || msg.locationData;
            const locData = locField ? (() => {
                try {
                    return typeof locField === 'string' ? JSON.parse(locField) : locField;
                } catch {
                    return null;
                }
            })() : null;

            let raw = locData?.rawMessageInfo;
            if (typeof raw === 'string') {
                try {
                    raw = JSON.parse(raw);
                } catch {}
            }

            if (raw) {
                const msgContentObj = raw.message || raw;
                const realMessage = getRealMessage(msgContentObj);
                if (realMessage) {
                    const listMsg = realMessage.listMessage;
                    if (listMsg) {
                        body = listMsg.description || body;
                        footer = listMsg.footerText || footer;
                        header = listMsg.title || header;
                        buttonText = listMsg.buttonText || buttonText;
                        rawSections = listMsg.sections || rawSections;
                    }
                }
            }

            const sections = rawSections.map((sec: any) => {
                const rows = (sec.rows || []).map((row: any, idx: number) => ({
                    id: row.rowId || row.id || String(idx),
                    title: row.title || '',
                    description: row.description || ''
                }));
                return {
                    title: sec.title || '',
                    rows
                };
            });

            return { header, body, footer, buttonText, sections };
        }
        case 'poll': {
            let payload: any = null;
            try {
                if (typeof msg.content === 'string' && msg.content.startsWith('{')) {
                    payload = JSON.parse(msg.content);
                }
            } catch {}

            let question = '';
            let options: any[] = [];
            let allowMultiple = false;

            if (payload) {
                const pollObj = payload.poll || payload;
                question = pollObj.name || pollObj.question || '';
                
                if (Array.isArray(pollObj.values)) {
                    options = pollObj.values.map((v: string, idx: number) => ({ id: String(idx), text: v }));
                } else if (Array.isArray(pollObj.options)) {
                    options = pollObj.options.map((opt: any, idx: number) => ({
                        id: opt.optionId || opt.id || String(idx),
                        text: opt.optionName || opt.text || ''
                    }));
                }
                allowMultiple = pollObj.selectableCount > 1 || pollObj.selectableOptionsCount > 1 || pollObj.allowMultiple || false;
            }

            const locField = msg.location_data || msg.locationData;
            const locData = locField ? (() => {
                try {
                    return typeof locField === 'string' ? JSON.parse(locField) : locField;
                } catch {
                    return null;
                }
            })() : null;

            let raw = locData?.rawMessageInfo;
            if (typeof raw === 'string') {
                try {
                    raw = JSON.parse(raw);
                } catch {}
            }

            if (raw) {
                const msgContentObj = raw.message || raw;
                const realMessage = getRealMessage(msgContentObj);
                if (realMessage) {
                    const pollMsg = realMessage.pollCreationMessage || realMessage.pollCreationMessageV2 || realMessage.pollCreationMessageV3;
                    if (pollMsg) {
                        question = pollMsg.name || question;
                        const rawOptions = pollMsg.options || [];
                        options = rawOptions.map((opt: any, idx: number) => ({
                            id: opt.optionId || String(idx),
                            text: opt.optionName || ''
                        }));
                        allowMultiple = (pollMsg.selectableOptionsCount || 1) > 1;
                    }
                }
            }

            return { question, options, allowMultiple };
        }
        case 'template': {
            let payload: any = null;
            try {
                if (typeof msg.content === 'string' && msg.content.startsWith('{')) {
                    payload = JSON.parse(msg.content);
                }
            } catch {}

            let body = payload?.text || payload?.body || payload?.hydratedContentText || '';
            let footer = payload?.footer || payload?.hydratedFooterText || '';
            let header = payload?.header || payload?.hydratedHeader?.title || '';
            let imageUrl = payload?.image?.url || payload?.imageUrl || undefined;
            let videoUrl = payload?.video?.url || payload?.videoUrl || undefined;
            let tButtons = payload?.templateButtons || payload?.hydratedTemplate?.hydratedButtons || payload?.hydratedFourRowTemplate?.hydratedButtons || [];
            let iButtons = payload?.interactiveButtons || payload?.buttons || [];

            const locField = msg.location_data || msg.locationData;
            const locData = locField ? (() => {
                try {
                    return typeof locField === 'string' ? JSON.parse(locField) : locField;
                } catch {
                    return null;
                }
            })() : null;

            let raw = locData?.rawMessageInfo;
            if (typeof raw === 'string') {
                try {
                    raw = JSON.parse(raw);
                } catch {}
            }

            if (raw) {
                const msgContentObj = raw.message || raw;
                const realMessage = getRealMessage(msgContentObj);
                if (realMessage) {
                    const interactive = realMessage.interactiveMessage;
                    if (interactive) {
                        body = interactive.body?.text || body;
                        footer = interactive.footer?.text || footer;
                        header = interactive.header?.title || header;
                        if (interactive.header?.imageMessage) {
                            imageUrl = getMediaUrl(interactive.header.imageMessage.url || '');
                        } else if (interactive.header?.videoMessage) {
                            videoUrl = getMediaUrl(interactive.header.videoMessage.url || '');
                        }
                        iButtons = interactive.nativeFlowMessage?.buttons || iButtons;
                    }

                    const template = realMessage.templateMessage;
                    if (template) {
                        const hydrated = template.hydratedTemplate || template.hydratedFourRowTemplate;
                        if (hydrated) {
                            body = hydrated.hydratedContentText || body;
                            footer = hydrated.hydratedFooterText || footer;
                            header = hydrated.hydratedHeader?.title || header;
                            if (hydrated.hydratedHeader?.imageMessage) {
                                imageUrl = getMediaUrl(hydrated.hydratedHeader.imageMessage.url || '');
                            } else if (hydrated.hydratedHeader?.videoMessage) {
                                videoUrl = getMediaUrl(hydrated.hydratedHeader.videoMessage.url || '');
                            }
                            tButtons = hydrated.hydratedButtons || hydrated.nativeFlowMessage?.buttons || tButtons;
                        }
                    }
                }
            }

            let buttons: any[] = [];
            if (tButtons.length > 0) {
                buttons = tButtons.map((btn: any, idx: number) => {
                    const btnContent = btn.quickReplyButton || btn.urlButton || btn.callButton;
                    const text = btnContent?.displayText || btn.text || 'Abrir';
                    const type = btn.urlButton ? 'url' : btn.callButton ? 'phone' : 'quick_reply';
                    const url = btn.urlButton?.url || undefined;
                    return {
                        id: typeof btn.buttonParamsJson === 'string' ? btn.buttonParamsJson : (btnContent?.id || String(idx)),
                        text,
                        type,
                        url
                    };
                });
            } else if (iButtons.length > 0) {
                buttons = iButtons.map((btn: any, idx: number) => {
                    let text = btn.name || 'Ver detalhes';
                    let type = 'quick_reply';
                    let url = undefined;
                    let parsedParams: any = null;

                    try {
                        if (typeof btn.buttonParamsJson === 'string') {
                            parsedParams = JSON.parse(btn.buttonParamsJson);
                        } else {
                            parsedParams = btn.buttonParamsJson;
                        }
                    } catch {}

                    if (btn.name === 'payment_info') {
                        text = 'Pagar com PIX';
                    } else if (btn.name === 'galaxy_message') {
                        text = 'Preencher Formulário';
                        if (parsedParams?.flow_cta) {
                            text = parsedParams.flow_cta;
                            if (text.startsWith('__localize:')) {
                                text = 'Preencher Formulário';
                            }
                        }
                    } else if (btn.name === 'cta_url' && parsedParams) {
                        text = parsedParams.display_text || 'Acessar Site';
                        type = 'url';
                        url = parsedParams.url || parsedParams.merchant_url;
                    } else if (btn.name === 'cta_call' && parsedParams) {
                        text = parsedParams.display_text || 'Ligar';
                        type = 'phone';
                    } else if (btn.name === 'quick_reply' && parsedParams) {
                        text = parsedParams.display_text || text;
                    }

                    return {
                        id: typeof btn.buttonParamsJson === 'string' ? btn.buttonParamsJson : (JSON.stringify(btn.buttonParamsJson) || String(idx)),
                        text,
                        type,
                        url
                    };
                });
            }

            return { header, body, footer, buttons, imageUrl, videoUrl };
        }
        case 'contact': {
            let payload: any = null;
            try {
                if (typeof msg.content === 'string' && msg.content.startsWith('{')) {
                    payload = JSON.parse(msg.content);
                }
            } catch {}

            if (payload) {
                const contactsObj = payload.contacts || payload;
                const contactList = contactsObj.contacts || [];
                const firstContact = contactList[0] || {};
                const vcard = firstContact.vcard || '';
                const vcardData = parseVCard(vcard);
                return {
                    name: contactsObj.displayName || vcardData.name || 'Contato',
                    phone: vcardData.phone || '',
                    email: vcardData.email || '',
                    company: vcardData.company || '',
                    jobTitle: vcardData.jobTitle || '',
                    vcard: vcard
                };
            }

            const locField = msg.location_data || msg.locationData;
            const locData = locField ? (() => {
                try {
                    return typeof locField === 'string' ? JSON.parse(locField) : locField;
                } catch {
                    return null;
                }
            })() : null;

            let raw = locData?.rawMessageInfo;
            if (typeof raw === 'string') {
                try {
                    raw = JSON.parse(raw);
                } catch {}
            }

            if (raw) {
                const msgContentObj = raw.message || raw;
                const realMessage = getRealMessage(msgContentObj);
                if (realMessage) {
                    const contactMsg = realMessage.contactMessage;
                    if (contactMsg) {
                        const vcardData = parseVCard(contactMsg.vcard || '');
                        return {
                            name: contactMsg.displayName || vcardData.name || 'Contato',
                            phone: vcardData.phone || '',
                            email: vcardData.email || '',
                            company: vcardData.company || '',
                            jobTitle: vcardData.jobTitle || '',
                            vcard: contactMsg.vcard || ''
                        };
                    }

                    const contactsArrayMsg = realMessage.contactsArrayMessage;
                    if (contactsArrayMsg) {
                        const contacts = contactsArrayMsg.contacts || [];
                        const first = contacts[0] || {};
                        const vcardData = parseVCard(first.vcard || '');
                        return {
                            name: contactsArrayMsg.displayName || first.displayName || vcardData.name || 'Contato',
                            phone: vcardData.phone || '',
                            email: vcardData.email || '',
                            company: vcardData.company || '',
                            jobTitle: vcardData.jobTitle || '',
                            vcard: first.vcard || ''
                        };
                    }
                }
            }

            return {
                name: msg.content || 'Contato',
                phone: '',
                email: '',
                company: '',
                jobTitle: '',
                vcard: `BEGIN:VCARD\nVERSION:3.0\nFN:${msg.content || 'Contato'}\nTEL;TYPE=CELL:\nEND:VCARD`
            };
        }
        case 'product': {
            let payload: any = null;
            try {
                if (typeof msg.content === 'string' && msg.content.startsWith('{')) {
                    payload = JSON.parse(msg.content);
                }
            } catch {}

            let title = payload?.title || '';
            let price = payload?.price || '0';
            let currency = payload?.currency || 'R$';
            let description = payload?.description || '';
            let imageUrl = payload?.imageUrl || payload?.image?.url || undefined;

            const locField = msg.location_data || msg.locationData;
            const locData = locField ? (() => {
                try {
                    return typeof locField === 'string' ? JSON.parse(locField) : locField;
                } catch {
                    return null;
                }
            })() : null;

            let raw = locData?.rawMessageInfo;
            if (typeof raw === 'string') {
                try {
                    raw = JSON.parse(raw);
                } catch {}
            }

            if (raw) {
                const msgContentObj = raw.message || raw;
                const realMessage = getRealMessage(msgContentObj);
                if (realMessage) {
                    const prodMsg = realMessage.productMessage;
                    if (prodMsg) {
                        title = prodMsg.product?.title || title;
                        description = prodMsg.product?.description || description;
                        if (prodMsg.product?.image) {
                            imageUrl = getMediaUrl(prodMsg.product.image.url || '');
                        }
                    }
                }
            }

            return { imageUrl, title, price, currency, description };
        }
        default:
            return null;
    }
};

interface MessageReactionsListProps {
    reactions?: Record<string, string> | null;
    isMe: boolean;
    messages: any[];
}

const MessageReactionsList: React.FC<MessageReactionsListProps> = ({ reactions, isMe, messages }) => {
    console.log('[MessageReactionsList] Rendering reactions:', reactions);
    if (!reactions) return null;

    const parsedReactions = typeof reactions === 'string' ? (() => {
        try {
            return JSON.parse(reactions);
        } catch {
            return null;
        }
    })() : reactions;
    
    if (!parsedReactions || typeof parsedReactions !== 'object') return null;

    const reactionEntries = Object.entries(parsedReactions);
    if (reactionEntries.length === 0) return null;

    const emojiGroups = new Map<string, string[]>();
    reactionEntries.forEach(([senderJid, emoji]: any) => {
        if (!emoji) return;
        const senders = emojiGroups.get(emoji) || [];
        senders.push(senderJid);
        emojiGroups.set(emoji, senders);
    });

    if (emojiGroups.size === 0) return null;

    const getReactionTooltip = () => {
        return reactionEntries.map(([senderJid, emoji]: any) => {
            let name = 'Contato';
            if (senderJid) {
                const normalizedSender = senderJid.replace(/:\d+(?=@)/, "");
                const senderMsg = messages.find((m: any) => 
                    m.senderJid?.replace(/:\d+(?=@)/, "") === normalizedSender || 
                    m.participant_jid?.replace(/:\d+(?=@)/, "") === normalizedSender
                );
                if (senderMsg) {
                    name = senderMsg.is_from_me ? 'Você' : (senderMsg.participant_name || 'Contato');
                } else if (senderJid.includes('@s.whatsapp.net')) {
                    name = senderJid.split('@')[0];
                }
            }
            return `${name}: ${emoji}`;
        }).join('\n');
    };

    return (
        <div 
            className={`absolute -bottom-2.5 z-10 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full shadow-sm select-none cursor-default text-[12px] leading-none border ${
                isMe
                    ? 'bg-emerald-600 border-emerald-500 text-white right-3'
                    : 'bg-white dark:bg-slate-800 border-slate-200/60 dark:border-slate-700/60 text-slate-800 dark:text-slate-100 left-3'
            }`}
            title={getReactionTooltip()}
        >
            {Array.from(emojiGroups.keys()).map(emoji => (
                <span key={emoji}>{emoji}</span>
            ))}
            {reactionEntries.length > 1 && (
                <span className={`text-[9px] font-bold ml-0.5 ${
                    isMe ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'
                }`}>{reactionEntries.length}</span>
            )}
        </div>
    );
};

export function ChatMessagesArea({
    endRef,
    showEditHistoryId,
    setShowEditHistoryId,
    chatTimeline,
    editingMessageId,
    deletingMessageId,
    setEditingMessageId,
    setDeletingMessageId,
    editInputText,
    setEditInputText,
    handleEditMessage,
    handleDeleteMessage,
    setContextMenuMsg,
    setContextMenuCoords,
    avatarMapRef,
    onReadPositionChange,
    contactPresence,
}: any) {
    const selected = useConversationStore(s => s.selectedConversation) as any;
    const messages = useMessageStore(s => s.messages);
    const replyingToMessage = useUiStore(s => s.replyingToMessage);
    const [showDeletedId, setShowDeletedId] = React.useState<string | null>(null);
    const [unreadBelowCount, setUnreadBelowCount] = React.useState(0);
    const [isAwayFromBottom, setIsAwayFromBottom] = React.useState(false);
    const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);
    const scrollDebounceRef = React.useRef<number | null>(null);
    const suppressInitialScrollRef = React.useRef(false);
    const initialScrollDoneRef = React.useRef<string | null>(null);
    const prevLastMessageIdRef = React.useRef<string | null>(null);

    const [activeReactionMenuId, setActiveReactionMenuId] = React.useState<string | null>(null);
    const reactionMenuRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            if (target && (
                target.closest('[data-radix-popper-content-wrapper]') ||
                target.closest('.emoji-picker-react') ||
                target.closest('[data-radix-portal]') ||
                target.closest('.epr-main')
            )) {
                return;
            }
            if (reactionMenuRef.current && !reactionMenuRef.current.contains(target)) {
                setActiveReactionMenuId(null);
            }
        };
        if (activeReactionMenuId) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [activeReactionMenuId]);

    const handleReact = async (messageId: string, emoji: string | null) => {
        if (!selected) return;
        try {
            await messageService.reactToMessage(selected.id, messageId, emoji);
            setActiveReactionMenuId(null);
        } catch (error) {
            console.error('Failed to react to message:', error);
        }
    };

    // Estados para o Visualizador Único
    const [isViewerOpen, setIsViewerOpen] = React.useState(false);
    const [activeSlides, setActiveSlides] = React.useState<MediaSlide[]>([]);
    const [initialSlideIndex, setInitialSlideIndex] = React.useState(0);

    // Timeline Agrupada Memoizada
    const groupedTimeline = React.useMemo(() => groupTimelineItems(chatTimeline), [chatTimeline]);

    React.useEffect(() => {
        initialScrollDoneRef.current = null;
        setUnreadBelowCount(0);
        prevLastMessageIdRef.current = null;
    }, [selected?.id]);

    const findLastVisibleMessageId = React.useCallback(() => {
        const container = scrollContainerRef.current;
        if (!container) return null;

        const containerRect = container.getBoundingClientRect();
        const nodes = Array.from(container.querySelectorAll<HTMLElement>('[data-chat-message-id]'));
        let lastVisibleId: string | null = null;

        nodes.forEach((node) => {
            const rect = node.getBoundingClientRect();
            const isVisible = rect.bottom > containerRect.top && rect.top < containerRect.bottom;
            if (isVisible) {
                lastVisibleId = node.dataset.chatMessageId || lastVisibleId;
            }
        });

        return lastVisibleId;
    }, []);

    const updateUnreadBelowCount = React.useCallback(() => {
        const container = scrollContainerRef.current;
        if (!container) return;

        const containerRect = container.getBoundingClientRect();
        const count = (messages as TimelineMessage[]).filter((message) => {
            if (!message.isUnreadByCurrentUser) return false;
            const node = container.querySelector<HTMLElement>(`[data-chat-message-id="${CSS.escape(message.id)}"]`);
            if (!node) return false;
            return node.getBoundingClientRect().top >= containerRect.bottom;
        }).length;

        setUnreadBelowCount(count);
    }, [messages]);

    const updateBottomDistance = React.useCallback(() => {
        const container = scrollContainerRef.current;
        if (!container) return;

        const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
        setIsAwayFromBottom(distanceFromBottom > 200);
    }, []);

    const commitVisibleReadPosition = React.useCallback(() => {
        if (suppressInitialScrollRef.current) return;
        const lastVisibleMessageId = findLastVisibleMessageId();
        if (selected?.id && lastVisibleMessageId) {
            onReadPositionChange?.(selected.id, lastVisibleMessageId);
        }
        updateUnreadBelowCount();
        updateBottomDistance();
    }, [findLastVisibleMessageId, onReadPositionChange, selected?.id, updateBottomDistance, updateUnreadBelowCount]);

    const handleMessagesScroll = React.useCallback(() => {
        updateUnreadBelowCount();
        updateBottomDistance();
        if (scrollDebounceRef.current) {
            window.clearTimeout(scrollDebounceRef.current);
        }
        scrollDebounceRef.current = window.setTimeout(commitVisibleReadPosition, 300);
    }, [commitVisibleReadPosition, updateBottomDistance, updateUnreadBelowCount]);

    React.useEffect(() => {
        if (!selected?.id || messages.length === 0 || initialScrollDoneRef.current === selected.id) return;

        const frame = window.requestAnimationFrame(() => {
            suppressInitialScrollRef.current = true;
            const firstUnread = (messages as TimelineMessage[]).find((message) => message.isUnreadByCurrentUser);
            if (firstUnread) {
                const target = scrollContainerRef.current?.querySelector<HTMLElement>(`[data-chat-message-id="${CSS.escape(firstUnread.id)}"]`);
                target?.scrollIntoView({ behavior: 'auto', block: 'start' });
            } else {
                endRef.current?.scrollIntoView({ behavior: 'auto' });
            }
            window.setTimeout(() => {
                suppressInitialScrollRef.current = false;
                updateUnreadBelowCount();
                updateBottomDistance();
                commitVisibleReadPosition();
            }, 400);
            initialScrollDoneRef.current = selected.id;
        });

        return () => window.cancelAnimationFrame(frame);
    }, [selected?.id, messages, endRef, updateBottomDistance, updateUnreadBelowCount, commitVisibleReadPosition]);

    React.useEffect(() => {
        if (initialScrollDoneRef.current === selected?.id && !suppressInitialScrollRef.current) {
            window.setTimeout(commitVisibleReadPosition, 0);
            updateUnreadBelowCount();
            updateBottomDistance();
        }
    }, [commitVisibleReadPosition, messages, selected?.id, updateBottomDistance, updateUnreadBelowCount]);

    React.useEffect(() => {
        if (!selected?.id || messages.length === 0) return;

        const lastMessage = messages[messages.length - 1] as any;
        const lastMessageId = lastMessage?.id || null;
        const prevLastMessageId = prevLastMessageIdRef.current;
        prevLastMessageIdRef.current = lastMessageId;

        // Se mudou de conversa, deixa o hook de scroll inicial lidar
        if (initialScrollDoneRef.current !== selected.id) {
            return;
        }

        // Apenas rola se for uma nova mensagem adicionada ao final
        if (lastMessageId && lastMessageId !== prevLastMessageId) {
            const isFromMe = lastMessage.direction === 'out' || lastMessage.is_from_me;
            const isReply = !!(lastMessage.quoted_message_id || lastMessage.options?.quoted);

            if (isFromMe) {
                if (!isReply) {
                    endRef.current?.scrollIntoView({ behavior: 'smooth' });
                }
            } else {
                const container = scrollContainerRef.current;
                if (container) {
                    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
                    if (distanceFromBottom <= 200) {
                        endRef.current?.scrollIntoView({ behavior: 'smooth' });
                    }
                }
            }
        }
    }, [messages, selected?.id, endRef]);

    // Garantir leitura quando mensagens do contato são exibidas
    React.useEffect(() => {
        if (suppressInitialScrollRef.current || !selected?.id) return;
        
        const lastMessage = messages[messages.length - 1] as any;
        const isFromContact = !lastMessage?.is_from_me && lastMessage?.direction !== 'out';
        
        // Se a última mensagem é do contato e está visível, marca como lida
        if (isFromContact && !suppressInitialScrollRef.current) {
            window.setTimeout(commitVisibleReadPosition, 200);
        }
    }, [messages, selected?.id, commitVisibleReadPosition]);

    // Scroll automático quando o indicador de digitando aparece
    React.useEffect(() => {
        if (contactPresence === 'composing' || contactPresence === 'recording') {
            endRef?.current?.scrollIntoView({ behavior: 'smooth' });
        }
    }, [contactPresence, endRef]);

    React.useEffect(() => () => {
        if (scrollDebounceRef.current) {
            window.clearTimeout(scrollDebounceRef.current);
        }
    }, []);

    // Callback para disparar o viewer único com slides delimitados ao escopo
    const handleOpenMedia = (messageId: string, customSlidesList?: MediaSlide[]) => {
        if (customSlidesList && customSlidesList.length > 0) {
            const idx = customSlidesList.findIndex((slide) => slide.id === messageId);
            setActiveSlides(customSlidesList);
            setInitialSlideIndex(idx >= 0 ? idx : 0);
            setIsViewerOpen(true);
        } else {
            // Caso de mídia isolada: slide contendo apenas ela mesma
            const msg = messages.find(m => m.id === messageId) as TimelineMessage | undefined;
            if (msg) {
                const singleSlide: MediaSlide = {
                    id: msg.id,
                    url: getMediaUrl(msg.media_url || ''),
                    mimeType: msg.media_mime_type || 'image/jpeg',
                    mediaType: getMediaType(msg),
                    filename: msg.media_filename,
                    caption: msg.content,
                    size: msg.media_filesize ? `${Math.round(msg.media_filesize / 1024)} KB` : undefined,
                    thumbnail: msg.thumbnail ? getMediaUrl(msg.thumbnail) : undefined
                };
                setActiveSlides([singleSlide]);
                setInitialSlideIndex(0);
                setIsViewerOpen(true);
            }
        }
    };

    // Renderização do grid do Álbum de imagens
    const renderAlbumGrid = (album: { messages: TimelineMessage[] }) => {
        const albumMessages = album.messages;
        const total = albumMessages.length;
        
        const handleImgClick = (e: React.MouseEvent, msgId: string) => {
            e.stopPropagation();
            e.preventDefault();
            
            const slidesList: MediaSlide[] = albumMessages.map((m) => ({
                id: m.id,
                url: getMediaUrl(m.media_url || ''),
                mimeType: m.media_mime_type || 'image/jpeg',
                mediaType: 'image',
                filename: m.media_filename,
                caption: m.content,
                size: m.media_filesize ? `${Math.round(m.media_filesize / 1024)} KB` : undefined
            }));
            handleOpenMedia(msgId, slidesList);
        };

        const handleImgContextMenu = (e: React.MouseEvent, msg: TimelineMessage) => {
            e.preventDefault();
            e.stopPropagation();
            setContextMenuMsg(msg);
            setContextMenuCoords({ x: e.clientX, y: e.clientY });
        };

        if (total === 2) {
            return (
                <div className="grid grid-cols-2 gap-1 h-[160px] w-full rounded-xl overflow-hidden">
                    {albumMessages.slice(0, 2).map((msg) => (
                        <div 
                            key={msg.id} 
                            className="relative h-full w-full group cursor-zoom-in overflow-hidden" 
                            onClick={(e) => handleImgClick(e, msg.id)}
                            onContextMenu={(e) => handleImgContextMenu(e, msg)}
                        >
                            <img 
                                src={getMediaUrl(msg.media_url || '')} 
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" 
                                alt="" 
                            />
                        </div>
                    ))}
                </div>
            );
        }

        if (total === 3) {
            return (
                <div className="grid grid-cols-2 gap-1 h-[220px] w-full rounded-xl overflow-hidden">
                    {/* Esquerda: 1 imagem alta */}
                    <div 
                        className="relative h-full w-full group cursor-zoom-in overflow-hidden" 
                        onClick={(e) => handleImgClick(e, albumMessages[0].id)}
                        onContextMenu={(e) => handleImgContextMenu(e, albumMessages[0])}
                    >
                        <img 
                            src={getMediaUrl(albumMessages[0].media_url || '')} 
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" 
                            alt="" 
                        />
                    </div>
                    {/* Direita: 2 imagens empilhadas */}
                    <div className="grid grid-rows-2 gap-1 h-full w-full">
                         {albumMessages.slice(1, 3).map((msg) => (
                             <div 
                                 key={msg.id} 
                                 className="relative h-full w-full group cursor-zoom-in overflow-hidden" 
                                 onClick={(e) => handleImgClick(e, msg.id)}
                                 onContextMenu={(e) => handleImgContextMenu(e, msg)}
                             >
                                 <img 
                                     src={getMediaUrl(msg.media_url || '')} 
                                     className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" 
                                     alt="" 
                                 />
                             </div>
                         ))}
                    </div>
                </div>
            );
        }

        // total >= 4
        const displayed = albumMessages.slice(0, 4);
        const hasMore = total > 4;
        const remaining = total - 4;

        return (
            <div className="grid grid-cols-2 gap-1 h-[220px] w-full rounded-xl overflow-hidden">
                {displayed.map((msg, idx) => {
                    const isLast = idx === 3;
                    return (
                        <div 
                            key={msg.id} 
                            className="relative h-full w-full group cursor-zoom-in overflow-hidden" 
                            onClick={(e) => handleImgClick(e, msg.id)}
                            onContextMenu={(e) => handleImgContextMenu(e, msg)}
                        >
                            <img 
                                src={getMediaUrl(msg.media_url || '')} 
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" 
                                alt="" 
                            />
                            {isLast && hasMore && (
                                <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white text-xl font-bold backdrop-blur-[1px] transition-colors group-hover:bg-black/50 select-none">
                                    +{remaining}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        );
    };

    return (
        <>
                    {/* Messages Scroll Area */}
                    <div
                        ref={scrollContainerRef}
                        onScroll={handleMessagesScroll}
                        className="flex-1 overflow-y-auto p-3 md:p-6 space-y-4 scrollbar-premium bg-slate-100/20 dark:bg-slate-950/20"
                    >
                        {messages.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full text-slate-400/60">
                                <div className="p-4 rounded-3xl bg-slate-100 dark:bg-slate-900/60 mb-2 border border-slate-200/20">
                                    <MessageSquare className="h-10 w-10 text-slate-300 dark:text-slate-700" />
                                </div>
                                <span className="text-xs font-semibold">Sem mensagens nesta conversa</span>
                                <span className="text-[10px] text-slate-400 mt-1">Envie a primeira mensagem abaixo.</span>
                            </div>
                        ) : groupedTimeline.map((item, i) => {
            if (item.kind !== 'message' && item.kind !== 'image_album') {
                const isTicket = item.kind === 'ticket';
                                const isClosed = item.kind === 'closed';
                                const isEvent = item.kind === 'system_event';

                                return (
                                    <div key={item.id} className="flex items-center gap-3 py-1 select-none">
                                        <div className={`h-px flex-1 ${
                                            isClosed ? 'bg-rose-200 dark:bg-rose-900/70' : isEvent ? 'bg-indigo-200 dark:bg-indigo-900/70' : 'bg-slate-200 dark:bg-slate-800'
                                        }`} />
                                        <span className={`rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wide shadow-sm ${
                                            isClosed
                                                ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300'
                                                : isTicket
                                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300'
                                                    : isEvent
                                                        ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/70 dark:bg-indigo-950/40 dark:text-indigo-300'
                                                        : 'border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
                                        }`}>
                                            {item.label}
                                        </span>
                                        <div className={`h-px flex-1 ${
                                            isClosed ? 'bg-rose-200 dark:bg-rose-900/70' : isEvent ? 'bg-indigo-200 dark:bg-indigo-900/70' : 'bg-slate-200 dark:bg-slate-800'
                                        }`} />
                                    </div>
                                );
                            }

                            if (item.kind === 'image_album') {
                                const album = item;
                                const firstMsg = album.messages[0];
                                const isMe = firstMsg.direction === 'out' || firstMsg.is_from_me;
                                const showParticipant = Boolean(selected?.is_group && !isMe);
                                const participantName = firstMsg.participant_name ||
                                    firstMsg.participant_contact?.nome_exibicao ||
                                    normalizePhoneNumber(String(firstMsg.participant_jid || ''));
                                const participantPicture = (firstMsg.participant_contact?.id && avatarMapRef)
                                    ? (avatarMapRef.current?.get(firstMsg.participant_contact.id) || firstMsg.participant_profile_picture || firstMsg.participant_contact?.profile_picture)
                                    : (firstMsg.participant_profile_picture || firstMsg.participant_contact?.profile_picture);
                                const participantInitial = (participantName || '?').charAt(0).toUpperCase();

                                return (
                                    <div 
                                        key={album.albumId}
                                        data-chat-message-id={firstMsg.id}
                                        data-chat-message-ids={album.messages.map((message) => message.id).join(',')}
                                        className={`flex ${isMe ? 'justify-end' : 'justify-start'} animate-message`}
                                    >
                                        {showParticipant && (
                                            <div
                                                className="mr-2 mt-1 h-8 w-8 flex-shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-200 text-[11px] font-bold text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300 flex items-center justify-center"
                                                title={participantName || 'Participante'}
                                            >
                                                {participantPicture ? (
                                                    <img
                                                        src={getMediaUrl(participantPicture || '')}
                                                        className="h-full w-full object-cover"
                                                        alt=""
                                                        onError={(e) => {
                                                            const img = e.target as HTMLImageElement;
                                                            img.style.display = 'none';
                                                            const parent = img.parentElement;
                                                            if (parent) parent.textContent = participantInitial;
                                                        }}
                                                    />
                                                ) : (
                                                    participantInitial
                                                )}
                                            </div>
                                        )}
                                        <div 
                                            className={`w-full max-w-[320px] md:max-w-[360px] px-3 py-3 rounded-2xl text-sm shadow-sm relative group transition-all duration-300 ${
                                                isMe 
                                                    ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-tr-none shadow-emerald-500/10' 
                                                    : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 rounded-tl-none border border-slate-200/50 dark:border-slate-800/80 shadow-slate-200/20'
                                            }`}
                                        >
                                            {showParticipant && participantName && (
                                                <div className="mb-2 pr-5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                                    {participantName}
                                                </div>
                                            )}

                                            <div className="mb-1.5 w-full">
                                                {renderAlbumGrid(album)}
                                            </div>

                                            <div className="flex items-center justify-end gap-1.5 mt-1 select-none">
                                                <span className={`text-[9px] font-medium ${
                                                    isMe ? 'text-white/70' : 'text-slate-400'
                                                }`}>
                                                    {safeFormat(firstMsg.created_at || firstMsg.createdAt, 'HH:mm')}
                                                </span>
                                                {isMe && (
                                                    <div className="flex items-center">
                                                        {firstMsg.status === 'pending' && <Clock className="h-3 w-3 text-white/40" />}
                                                        {firstMsg.status === 'failed' && <AlertCircle className="h-3.5 w-3.5 text-red-200" />}
                                                        {(!firstMsg.status || firstMsg.status === 'sent') && <Check className="h-3.5 w-3.5 text-white/55" />}
                                                        {firstMsg.status === 'delivered' && <CheckCheck className="h-3.5 w-3.5 text-white" />}
                                                        {firstMsg.status === 'read' && <CheckCheck className="h-3.5 w-3.5 text-[#38bdf8] drop-shadow-[0_0_5px_rgba(56,189,248,1)]" />}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            }

                            const msg = item.message;
                            const isMe = msg.direction === 'out' || msg.is_from_me;
                            const locField = msg.location_data || (msg as any).locationData;
                            const locData = locField ? (() => {
                                try {
                                    return typeof locField === 'string' ? JSON.parse(locField) : locField;
                                } catch {
                                    return null;
                                }
                            })() : null;
                            const isLocation = !!(locData && locData.latitude !== undefined && locData.latitude !== null && locData.longitude !== undefined && locData.longitude !== null);
                            const showParticipant = Boolean(selected?.is_group && !isMe);
                            const participantName = msg.participant_name ||
                                msg.participant_contact?.nome_exibicao ||
                                normalizePhoneNumber(String(msg.participant_jid || ''));
                            const participantPicture = (msg.participant_contact?.id && avatarMapRef)
                                ? (avatarMapRef.current?.get(msg.participant_contact.id) || msg.participant_profile_picture || msg.participant_contact?.profile_picture)
                                : (msg.participant_profile_picture || msg.participant_contact?.profile_picture);
                            const participantInitial = (participantName || '?').charAt(0).toUpperCase();

                            return (
                                <div 
                                    key={item.id || i}
                                    data-chat-message-id={msg.id}
                                    data-chat-message-ids={msg.id}
                                    className={`flex ${isMe ? 'justify-end' : 'justify-start'} animate-message`}
                                >
                                    {showParticipant && (
                                        <div
                                            className="mr-2 mt-1 h-8 w-8 flex-shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-200 text-[11px] font-bold text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300 flex items-center justify-center"
                                            title={participantName || 'Participante'}
                                        >
                                            {participantPicture ? (
                                                <img
                                                    src={getMediaUrl(participantPicture)}
                                                    className="h-full w-full object-cover"
                                                    alt=""
                                                    onError={(e) => {
                                                        const img = e.target as HTMLImageElement;
                                                        img.style.display = 'none';
                                                        const parent = img.parentElement;
                                                        if (parent) parent.textContent = participantInitial;
                                                    }}
                                                />
                                            ) : (
                                                participantInitial
                                            )}
                                        </div>
                                    )}
                                    <div 
                                        onContextMenu={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setContextMenuMsg(msg);
                                            setContextMenuCoords({ x: e.clientX, y: e.clientY });
                                        }}
                                        className={`max-w-[70%] px-4 py-3 rounded-2xl text-sm shadow-sm relative group transition-all duration-300 ${
                                             msg.is_deleted
                                                 ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 rounded-2xl border border-slate-200/60 dark:border-slate-700/60'
                                                 : isMe 
                                                     ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-tr-none shadow-emerald-500/10' 
                                                     : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 rounded-tl-none border border-slate-200/50 dark:border-slate-800/80 shadow-slate-200/20'
                                         }`}
                                    >
                                        {/* Corner chevron trigger button */}
                                        {!msg.is_deleted && (
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    e.preventDefault();
                                                    const rect = e.currentTarget.getBoundingClientRect();
                                                    setContextMenuMsg(msg);
                                                    setContextMenuCoords({ x: rect.left, y: rect.bottom });
                                                }}
                                                className={`absolute top-1 right-1 hidden group-hover:flex items-center justify-center p-0.5 rounded-full transition-all shadow-sm z-30 cursor-pointer border-0 ${
                                                    isMe 
                                                        ? 'bg-black/10 hover:bg-black/25 text-white/80 hover:text-white' 
                                                        : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                                                }`}
                                                title="Opções"
                                            >
                                                <ChevronDown className="h-3 w-3" />
                                            </button>
                                        )}

                                        {/* Floating Actions Menu with Reactions for both incoming & outgoing messages */}
                                        {!msg.is_deleted && (
                                            <div className={`absolute top-0 bottom-0 h-full hidden group-hover:flex items-center z-20 animate-in fade-in duration-200 ${
                                                isMe ? 'right-full pr-2.5' : 'left-full pl-2.5'
                                            }`}>
                                                <div className="flex items-center gap-1 bg-white dark:bg-slate-850 shadow-md border border-slate-200/60 dark:border-slate-800 p-1 rounded-xl">
                                                    {/* Emoji Reaction Trigger Button */}
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            e.preventDefault();
                                                            setActiveReactionMenuId(activeReactionMenuId === msg.id ? null : msg.id);
                                                        }}
                                                        className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
                                                        title="Reagir"
                                                    >
                                                        <Smile className="h-3.5 w-3.5" />
                                                    </button>

                                                    {/* Edit Button (only outgoing and text type) */}
                                                    {isMe && editingMessageId !== msg.id && deletingMessageId !== msg.id && (msg.type === 'conversation' || msg.type === 'extendedTextMessage') && (
                                                        <button 
                                                            onClick={() => {
                                                                setEditingMessageId(msg.id);
                                                                setEditInputText(msg.content || '');
                                                            }} 
                                                            className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer" 
                                                            title="Editar mensagem"
                                                        >
                                                            <Pencil className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}

                                                    {/* Delete Button (only outgoing) */}
                                                    {isMe && (
                                                        <button 
                                                            onClick={() => setDeletingMessageId(msg.id)} 
                                                            className="p-1 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer" 
                                                            title="Apagar mensagem para todos"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}

                                                    {/* Reactions Popover Overlay */}
                                                    {activeReactionMenuId === msg.id && (
                                                        <div 
                                                            ref={reactionMenuRef}
                                                            className={`absolute z-[99] flex items-center gap-1.5 p-1.5 rounded-full bg-white dark:bg-slate-900 shadow-xl border border-slate-200/60 dark:border-slate-800/90 -top-12 after:content-[''] after:absolute after:left-0 after:right-0 after:top-full after:h-4 after:bg-transparent ${
                                                                isMe ? 'right-0' : 'left-0'
                                                            }`}
                                                        >
                                                            {['👍', '❤️', '😂', '😮', '😢', '🙏'].map(emoji => (
                                                                <button
                                                                    key={emoji}
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleReact(msg.id, emoji);
                                                                    }}
                                                                    className="hover:scale-125 transition-transform duration-100 text-base p-1 cursor-pointer bg-transparent border-0"
                                                                >
                                                                    {emoji}
                                                                </button>
                                                            ))}
                                                            
                                                            {/* Custom Emoji Picker Trigger Button */}
                                                            <Popover>
                                                                <PopoverTrigger asChild>
                                                                    <button
                                                                        className="hover:scale-125 transition-transform duration-100 text-sm font-bold p-1 cursor-pointer text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center w-6 h-6 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 bg-transparent border-0"
                                                                        title="Mais reações..."
                                                                        onClick={(e) => e.stopPropagation()}
                                                                    >
                                                                        +
                                                                    </button>
                                                                </PopoverTrigger>
                                                                <PopoverContent 
                                                                    className="w-auto p-0 border-none shadow-2xl z-[99999]" 
                                                                    side="top" 
                                                                    align="center"
                                                                    onClick={(e) => e.stopPropagation()}
                                                                >
                                                                    <EmojiPicker 
                                                                        onEmojiClick={(emojiData) => {
                                                                            handleReact(msg.id, emojiData.emoji);
                                                                        }} 
                                                                        theme={Theme.AUTO}
                                                                        lazyLoadEmojis={true}
                                                                    />
                                                                </PopoverContent>
                                                            </Popover>

                                                            {(() => {
                                                                const parsed = typeof msg.reactions === 'string' ? (() => {
                                                                    try { return JSON.parse(msg.reactions); } catch { return null; }
                                                                })() : msg.reactions;
                                                                const hasReactions = parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0;
                                                                if (hasReactions) {
                                                                    return (
                                                                        <button
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                handleReact(msg.id, null);
                                                                            }}
                                                                            className="p-1 text-slate-400 hover:text-red-500 dark:text-slate-500 dark:hover:text-red-400 transition-colors text-[11px] cursor-pointer bg-transparent border-0"
                                                                            title="Remover Reação"
                                                                        >
                                                                            🗑️
                                                                        </button>
                                                                    );
                                                                }
                                                                return null;
                                                            })()}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        )}

                                        {msg.is_forwarded && !msg.is_deleted && (
                                            <div className="flex items-center gap-1 mb-1 text-[10px] font-bold opacity-80">
                                                <Forward className="h-3 w-3" />
                                                <span>Encaminhada</span>
                                            </div>
                                        )}
                                        {showParticipant && participantName && !msg.is_deleted && (
                                            <div className="mb-1 pr-5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                                {participantName}
                                            </div>
                                        )}
                                        {msg.is_deleted ? (
                                             <div className="flex flex-col gap-1.5 select-none">
                                                 <div className="flex items-center gap-1.5 text-sm italic">
                                                     <Ban className="h-4 w-4 text-red-500 shrink-0" />
                                                     <span className="text-red-500 dark:text-red-400 font-semibold">Mensagem apagada</span>
                                                     <button 
                                                         onClick={(e) => {
                                                            e.stopPropagation();
                                                            e.preventDefault();
                                                            setShowDeletedId(showDeletedId === msg.id ? null : msg.id);
                                                         }} 
                                                         className="ml-1.5 hover:bg-slate-200/50 dark:hover:bg-slate-700/50 p-1 rounded-full cursor-pointer text-red-500 hover:text-red-600 dark:hover:text-red-400 transition-all flex items-center justify-center"
                                                         title={showDeletedId === msg.id ? "Ocultar conteúdo original apagado" : "Ver conteúdo original apagado"}
                                                     >
                                                         <Eye className="h-3.5 w-3.5" />
                                                     </button>
                                                 </div>
                                                 {showDeletedId === msg.id && (
                                                     <div className="mt-1.5 p-2 bg-black/5 dark:bg-white/5 rounded-xl border-l-2 border-red-500/40 animate-in fade-in duration-200">
                                                         <div className="font-semibold opacity-60 text-[10px] uppercase tracking-wider mb-2 text-red-500 dark:text-red-400">Conteúdo original apagado:</div>
                                                         {msg.media_url || (msg as any).mediaUrl ? (
                                                             <div className="max-w-full overflow-hidden rounded-lg">
                                                                 {(() => {
                                                                     const mediaUrl = msg.media_url || (msg as any).mediaUrl || '';
                                                                     const filename = msg.media_filename || (msg as any).mediaFilename || 'Arquivo';
                                                                     const filesize = msg.media_filesize || (msg as any).mediaFilesize;
                                                                     const mimeType = msg.media_mime_type || (msg as any).mediaMimeType;
                                                                     const payload = {
                                                                         url: getMediaUrl(mediaUrl),
                                                                         caption: msg.content,
                                                                         fileName: filename,
                                                                         size: filesize ? `${Math.round(filesize / 1024)} KB` : undefined,
                                                                         extension: mimeType?.split('/')[1] || filename.split('.').pop() || '',
                                                                         messageId: msg.id,
                                                                         thumbnail: msg.thumbnail ? getMediaUrl(msg.thumbnail) : undefined,
                                                                         onPreview: () => handleOpenMedia(msg.id)
                                                                     };
                                                                     
                                                                     const type = msg.type?.toLowerCase() || '';
                                                                     const mime = mimeType?.toLowerCase() || '';
                                                                     const ext = payload.extension?.toLowerCase() || '';
                                                                     
                                                                     const isImg = type.includes('image') || type === 'imagemessage' || mime.includes('image') || ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext);
                                                                     const isVid = type.includes('video') || type === 'videomessage' || mime.includes('video') || ['mp4', 'mov', 'avi', 'mkv'].includes(ext);
                                                                     const isAud = type.includes('audio') || type === 'audiomessage' || mime.includes('audio') || ['mp3', 'ogg', 'wav', 'aac'].includes(ext);
                                                                     
                                                                     if (isImg && messageRenderers.image) return <messageRenderers.image payload={payload} />;
                                                                     if (isVid && messageRenderers.video) return <messageRenderers.video payload={{...payload, duration: ''}} />;
                                                                     if (isAud && messageRenderers.audio) return <messageRenderers.audio payload={{...payload, duration: ''}} />;
                                                                     
                                                                     const isPdf = payload.extension === 'pdf' || payload.fileName?.toLowerCase().endsWith('.pdf');
                                                                     if (isPdf && messageRenderers.pdf) return <messageRenderers.pdf payload={payload} />;
                                                                     
                                                                     if (messageRenderers.document) return <messageRenderers.document payload={payload} />;
                                                                     
                                                                     return null;
                                                                 })()}
                                                             </div>
                                                         ) : (
                                                             <div className="text-[13px] text-slate-600 dark:text-slate-350 break-words whitespace-pre-wrap select-text">
                                                                 <messageRenderers.text payload={{ text: msg.content?.replace(/\n\nÃ°Å¸Å¡Â« Esta mensagem foi apagada/g, '')?.replace(/Ã°Å¸Å¡Â« Esta mensagem foi apagada/g, '')?.replace(/\[Mensagem apagada\]/g, '')?.trim() || '' }} />
                                                             </div>
                                                         )}
                                                     </div>
                                                 )}
                                             </div>
                                        ) : (
                                            <>
                                                {/* Novo Fluxo Unificado do Registry (Fase 2) */}
                                                {(() => {
                                                     const typeKey = resolveMessageType(msg);

                                                     if (typeKey === 'unknown') {
                                                         const locField = msg.location_data || (msg as any).locationData;
                                                         const locData = locField ? (() => {
                                                             try { return typeof locField === 'string' ? JSON.parse(locField) : locField; } catch { return null; }
                                                         })() : null;
                                                         const isLocation = !!(locData && locData.latitude !== undefined && locData.latitude !== null && locData.longitude !== undefined && locData.longitude !== null);
                                                         
                                                         const mediaUrl = msg.media_url || (msg as any).mediaUrl;
                                                         const isDeleted = msg.is_deleted || (msg as any).isDeleted || (msg as any).deleted;

                                                         const isLegacyFallback = 
                                                             (isLocation && locData) ||
                                                             (mediaUrl && !isDeleted) ||
                                                             (['buttonsMessage', 'listMessage', 'pollCreationMessage', 'templateMessage', 'productMessage', 'sticker'].includes(msg.type)) ||
                                                             (msg.content && !isLocation && !['buttonsMessage', 'listMessage', 'pollCreationMessage', 'templateMessage', 'productMessage', 'sticker'].includes(msg.type));

                                                         if (!isLegacyFallback) {
                                                             return (
                                                                 <div className="text-[13px] text-slate-500 dark:text-slate-400 italic break-words select-none">
                                                                     Mensagem recebida não suportada na plataforma, veja no seu celular. Message type: {msg.type || 'unknown'}
                                                                 </div>
                                                             );
                                                         }
                                                         return null;
                                                     }
                                                     if (typeKey === 'reaction') {
                                                         return null;
                                                     }
                                                     if (typeKey === 'deleted') return null;
                                                     
                                                     const Renderer = messageRenderers[typeKey as keyof typeof messageRenderers];

                                                     if (!Renderer) {
                                                         return null;
                                                     }
                                                     
                                                     const payload = getPayloadForType(typeKey, msg, () => handleOpenMedia(msg.id));

                                                     if (!payload) {
                                                         return null;
                                                     }
                                                     
                                                     if (typeKey === 'text' && editingMessageId === msg.id) {
                                                         return null; // Deixa o inline antigo desenhar o editor
                                                     }
                                                     
                                                     const isAdvancedType = ['buttons', 'list', 'poll', 'template', 'product', 'sticker'].includes(typeKey);
                                                     
                                                     const componentContent = typeKey === 'text' ? (
                                                         <div className="leading-relaxed break-words whitespace-pre-wrap selection:bg-emerald-500/30 select-text flex flex-col">
                                                             <span>
                                                                 <Renderer payload={payload} />
                                                             </span>
                                                         </div>
                                                     ) : (
                                                         <div className={isAdvancedType ? "mt-2 overflow-hidden rounded-lg" : "mb-2 max-w-full overflow-hidden rounded-lg"}>
                                                             <Renderer payload={payload} />
                                                         </div>
                                                     );

                                                     return (
                                                          <MessageErrorBoundary
                                                              typeKey={typeKey}
                                                              msgId={msg.id}
                                                              fallback={
                                                                  <div className="text-[11px] italic text-red-500 bg-red-500/5 p-2 rounded-lg border border-red-500/20 select-none">
                                                                      Erro de exibição ({typeKey}).
                                                                  </div>
                                                              }
                                                          >
                                                              {msg.quoted_message_id && (
                                                                  <div 
                                                                      className={`p-2 mb-2 rounded-lg border-l-4 text-xs cursor-pointer select-none transition-colors break-words ${
                                                                          isMe 
                                                                              ? 'bg-black/10 border-white/40 text-white/95 hover:bg-black/15' 
                                                                              : 'bg-black/[0.04] dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
                                                                      }`}
                                                                      style={isMe ? undefined : { borderLeftColor: 'var(--color-primary)' }}
                                                                      onClick={() => {
                                                                          const targetMsg = messages.find((m: any) => m.id === msg.quoted_message_id || m.externalMessageId === msg.quoted_message_id);
                                                                          const targetId = targetMsg ? targetMsg.id : msg.quoted_message_id;
                                                                          const targetEl = document.querySelector(`[data-chat-message-id="${targetId}"]`);
                                                                          if (targetEl) {
                                                                              targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                                              targetEl.classList.add('bg-amber-100/30', 'dark:bg-amber-500/10');
                                                                              setTimeout(() => {
                                                                                  targetEl.classList.remove('bg-amber-100/30', 'dark:bg-amber-500/10');
                                                                              }, 1500);
                                                                          }
                                                                      }}
                                                                  >
                                                                      <div className={`font-bold mb-0.5 ${isMe ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                                                          {(() => {
                                                                              const targetMsg = messages.find((m: any) => m.id === msg.quoted_message_id || m.externalMessageId === msg.quoted_message_id);
                                                                              if (targetMsg) {
                                                                                  return targetMsg.is_from_me ? 'Você' : (targetMsg.participant_name || 'Contato');
                                                                              }
                                                                              return msg.quoted_sender || 'Mensagem Respondida';
                                                                          })()}
                                                                      </div>
                                                                      {(() => {
                                                                          let isJson = false;
                                                                          let parsed: any = null;
                                                                          if (msg.quoted_content && msg.quoted_content.startsWith('{') && msg.quoted_content.endsWith('}')) {
                                                                              try {
                                                                                  parsed = JSON.parse(msg.quoted_content);
                                                                                  isJson = true;
                                                                              } catch (e) {
                                                                                  isJson = false;
                                                                              }
                                                                          }

                                                                          if (isJson && parsed) {
                                                                              const mediaUrl = parsed.mediaUrl;
                                                                              const mediaType = parsed.mediaType;
                                                                              return (
                                                                                  <div className="flex justify-between items-center gap-2">
                                                                                      <div className="flex-1 min-w-0">
                                                                                          <div className="line-clamp-2 break-words max-h-[36px] overflow-hidden opacity-90">
                                                                                              {mediaType === 'image' ? '📷 Foto' : mediaType === 'gif' ? '🎥 GIF' : '🎥 Vídeo'}
                                                                                              {parsed.text && parsed.text !== '[Foto]' && parsed.text !== '[Vídeo]' && parsed.text !== '[GIF]' ? `: ${parsed.text}` : ''}
                                                                                          </div>
                                                                                      </div>
                                                                                      {mediaUrl && (
                                                                                          <div 
                                                                                              className="w-10 h-10 rounded overflow-hidden flex-shrink-0 relative bg-black/10 dark:bg-white/10 cursor-zoom-in"
                                                                                              onClick={(e) => {
                                                                                                  e.stopPropagation(); // Evita scroll ao scroll original do card
                                                                                                  const singleSlide: MediaSlide = {
                                                                                                      id: msg.id + '-quoted',
                                                                                                      url: getMediaUrl(mediaUrl),
                                                                                                      mimeType: parsed.mediaMimeType || (mediaType === 'image' ? 'image/jpeg' : 'video/mp4'),
                                                                                                      mediaType: mediaType === 'gif' ? 'video' : mediaType,
                                                                                                      filename: 'status-media',
                                                                                                      caption: parsed.text
                                                                                                  };
                                                                                                  setActiveSlides([singleSlide]);
                                                                                                  setInitialSlideIndex(0);
                                                                                                  setIsViewerOpen(true);
                                                                                              }}
                                                                                          >
                                                                                              {mediaType === 'image' ? (
                                                                                                  <img src={getMediaUrl(mediaUrl)} alt="status preview" className="w-full h-full object-cover" />
                                                                                              ) : mediaType === 'video' || mediaType === 'gif' ? (
                                                                                                  <div className="w-full h-full relative">
                                                                                                      <video src={getMediaUrl(mediaUrl)} className="w-full h-full object-cover" muted loop autoPlay playsInline />
                                                                                                      {mediaType === 'video' && (
                                                                                                          <div className="absolute inset-0 flex items-center justify-center bg-black/35 text-white text-[8px] font-bold">
                                                                                                              ▶
                                                                                                          </div>
                                                                                                      )}
                                                                                                  </div>
                                                                                              ) : null}
                                                                                          </div>
                                                                                      )}
                                                                                  </div>
                                                                              );
                                                                          }

                                                                          // Caso padrão (não JSON)
                                                                          return (
                                                                              <div className="line-clamp-2 break-words max-h-[36px] overflow-hidden opacity-90">
                                                                                  {msg.quoted_content || '[Mensagem]'}
                                                                              </div>
                                                                          );
                                                                      })()}
                                                                  </div>
                                                              )}
                                                              {componentContent}
                                                          </MessageErrorBoundary>
                                                     );
                                                 })()}

                                                {isLocation && resolveMessageType(msg) === 'unknown' && locData && (
                                                    <messageRenderers.location payload={locData} />
                                                )}
                                                {(msg.media_url || (msg as any).mediaUrl) && !msg.is_deleted && resolveMessageType(msg) === 'unknown' && (
                                                    <div className="mb-2 max-w-full overflow-hidden rounded-lg">
                                                        {(() => {
                                                            const mediaUrl = msg.media_url || (msg as any).mediaUrl || '';
                                                            const filename = msg.media_filename || (msg as any).mediaFilename || 'Arquivo';
                                                            const filesize = msg.media_filesize || (msg as any).mediaFilesize;
                                                            const mimeType = msg.media_mime_type || (msg as any).mediaMimeType;
                                                            const payload = {
                                                                url: getMediaUrl(mediaUrl),
                                                                caption: msg.content,
                                                                fileName: filename,
                                                                size: filesize ? `${Math.round(filesize / 1024)} KB` : undefined,
                                                                extension: mimeType?.split('/')[1] || filename.split('.').pop() || '',
                                                                messageId: msg.id,
                                                                thumbnail: msg.thumbnail ? getMediaUrl(msg.thumbnail) : undefined,
                                                                onPreview: () => handleOpenMedia(msg.id)
                                                            };
                                                            
                                                            const type = msg.type?.toLowerCase() || '';
                                                            const mime = mimeType?.toLowerCase() || '';
                                                            const ext = payload.extension?.toLowerCase() || '';
                                                            
                                                            const isImg = type.includes('image') || type === 'imagemessage' || mime.includes('image') || ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext);
                                                            const isVid = type.includes('video') || type === 'videomessage' || mime.includes('video') || ['mp4', 'mov', 'avi', 'mkv'].includes(ext);
                                                            const isAud = type.includes('audio') || type === 'audiomessage' || mime.includes('audio') || ['mp3', 'ogg', 'wav', 'aac'].includes(ext);
                                                            
                                                            if (isImg && messageRenderers.image) return <messageRenderers.image payload={payload} />;
                                                            if (isVid && messageRenderers.video) return <messageRenderers.video payload={{...payload, duration: ''}} />;
                                                            if (isAud && messageRenderers.audio) return <messageRenderers.audio payload={{...payload, duration: ''}} />;
                                                            
                                                            const isPdf = payload.extension === 'pdf' || payload.fileName?.toLowerCase().endsWith('.pdf');
                                                            if (isPdf && messageRenderers.pdf) return <messageRenderers.pdf payload={payload} />;
                                                            
                                                            if (messageRenderers.document) return <messageRenderers.document payload={payload} />;
                                                            
                                                            return null;
                                                        })()}
                                                    </div>
                                                )}
                                                
                                                {/* Renderizadores Avançados (WhatsApp Renderers) */}
                                                {['buttonsMessage', 'listMessage', 'pollCreationMessage', 'templateMessage', 'productMessage', 'sticker'].includes(msg.type) && resolveMessageType(msg) === 'unknown' && (
                                                    <div className="mt-2 overflow-hidden rounded-lg">
                                                        {(() => {
                                                            try {
                                                                const payload = typeof msg.content === 'string' && msg.content.startsWith('{') ? JSON.parse(msg.content) : msg.content;
                                                                
                                                                if (msg.type === 'buttonsMessage' && messageRenderers.buttons) return <messageRenderers.buttons payload={payload} />;
                                                                if (msg.type === 'listMessage' && messageRenderers.list) return <messageRenderers.list payload={payload} />;
                                                                if (msg.type === 'pollCreationMessage' && messageRenderers.poll) return <messageRenderers.poll payload={payload} />;
                                                                if (msg.type === 'templateMessage' && messageRenderers.template) return <messageRenderers.template payload={payload} />;
                                                                if (msg.type === 'productMessage' && messageRenderers.product) return <messageRenderers.product payload={payload} />;
                                                                if (msg.type === 'sticker' && messageRenderers.sticker) {
                                                                    // O payload do sticker espera url
                                                                    return <messageRenderers.sticker payload={{ url: getMediaUrl(msg.media_url || (msg as any).mediaUrl || '') }} />;
                                                                }
                                                                return null;
                                                            } catch (e) {
                                                                console.error("Erro ao renderizar componente avançado", e);
                                                                return null;
                                                            }
                                                        })()}
                                                    </div>
                                                )}

                                                {msg.content && !isLocation && !['buttonsMessage', 'listMessage', 'pollCreationMessage', 'templateMessage', 'productMessage', 'sticker'].includes(msg.type) && (editingMessageId === msg.id || resolveMessageType(msg) === 'unknown') && (() => {
                                                    const cleanText = msg.content.replace(/^\[(Imagem|Image|Vídeo|Video|VÃ­deo|VÃ­deo|Áudio|Audio|Ã udio|Documento|Arquivo)\]\s*/i, '').trim();
                                                    const type = msg.type?.toLowerCase() || '';
                                                    const mime = (msg as any).media_mime_type?.toLowerCase() || '';
                                                    const ext = (msg as any).media_filename?.split('.').pop()?.toLowerCase() || '';
                                                    
                                                    const isImg = type.includes('image') || type === 'imagemessage' || mime.includes('image') || ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext);
                                                    const isVid = type.includes('video') || type === 'videomessage' || mime.includes('video') || ['mp4', 'mov', 'avi', 'mkv'].includes(ext);
                                                    const isImgOrVid = (msg.media_url || (msg as any).mediaUrl) && (isImg || isVid);
                                                    
                                                    // Se for imagem/vídeo, o caption já é renderizado dentro do componente. Não duplica.
                                                    // Se o cleanText ficar vazio (só tinha a tag [Imagem]), também não renderiza a bolha de texto.
                                                    if ((isImgOrVid && !msg.is_deleted) || !cleanText) return null;

                                                    return (
                                                        <div className="leading-relaxed break-words whitespace-pre-wrap selection:bg-emerald-500/30 select-text flex flex-col">
                                                            <span>
                                                                {editingMessageId === msg.id ? (
                                                                    <div className="flex flex-col gap-2 min-w-[200px] mt-1 text-slate-800 dark:text-slate-200">
                                                                        <textarea
                                                                            value={editInputText}
                                                                            onChange={(e) => setEditInputText(e.target.value)}
                                                                            className="w-full text-slate-800 bg-white dark:bg-slate-850 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-sm focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                                                                            rows={2}
                                                                        />
                                                                        <div className="flex items-center justify-end gap-2 text-xs">
                                                                            <button
                                                                                onClick={() => {
                                                                                    setEditingMessageId(null);
                                                                                    setEditInputText('');
                                                                                }}
                                                                                className="px-2.5 py-1 rounded bg-black/10 hover:bg-black/20 text-white/90 dark:text-slate-200 transition-colors"
                                                                            >
                                                                                Cancelar
                                                                            </button>
                                                                            <button
                                                                                onClick={() => handleEditMessage(msg.id, editInputText)}
                                                                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors flex items-center gap-1"
                                                                            >
                                                                                Salvar
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                ) : (
                                                                    <messageRenderers.text payload={{ text: cleanText }} />
                                                                )}
                                                            </span>
                                                        </div>
                                                    ); })()}

                                                    {deletingMessageId === msg.id && (
                                                        <div className="mt-2 p-3 bg-red-500/10 rounded-lg border-l-2 border-red-500/40 text-[13px] relative animate-in fade-in zoom-in-95 duration-200 flex flex-col gap-2">
                                                            <div className="font-semibold text-red-100 opacity-90 text-[11px] uppercase tracking-wider">Apagar mensagem para todos?</div>
                                                            <div className="flex items-center gap-2 mt-1">
                                                                <button
                                                                    onClick={() => setDeletingMessageId(null)}
                                                                    className="px-2 py-0.5 rounded bg-black/10 hover:bg-black/20 text-white/90 text-xs transition-colors"
                                                                >
                                                                    NÃƒÂ£o
                                                                </button>
                                                                <button
                                                                    onClick={() => handleDeleteMessage(msg.id)}
                                                                    className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors"
                                                                >
                                                                    Sim, apagar
                                                                </button>
                                                            </div>
                                                        </div>
                                                    )}
                                                    {msg.is_edited && !msg.is_deleted && (() => {
                                                         const locField = msg.location_data || (msg as any).locationData;
                                                         const parsedLoc = locField ? (() => {
                                                             try {
                                                                 return typeof locField === 'string' ? JSON.parse(locField) : locField;
                                                             } catch {
                                                                 return null;
                                                             }
                                                         })() : null;
                                                         const hasDecryptFailed = !!(parsedLoc?.editDecryptFailed || 
                                                                                  (msg.edit_history && Array.isArray(msg.edit_history) && msg.edit_history.some((h: any) => h.decryptFailed)));
                                                         return (
                                                             <div className="flex flex-col">
                                                                 <div className="flex items-center gap-1 mt-0.5 justify-end">
                                                                     <span className="text-[10px] opacity-70 italic font-medium">
                                                                         {hasDecryptFailed ? "Editada (conteúdo indisponível)" : "Editada"}
                                                                     </span>
                                                                     <button 
                                                                         onClick={() => setShowEditHistoryId(showEditHistoryId === msg.id ? null : msg.id)}
                                                                         className="hover:bg-slate-200 dark:hover:bg-slate-700 p-1 rounded-full cursor-pointer opacity-50 hover:opacity-100 transition-all"
                                                                         title="Ver histórico de edições"
                                                                     >
                                                                         <Pencil className="h-3 w-3" />
                                                                     </button>
                                                                 </div>
                                                                 {showEditHistoryId === msg.id && msg.edit_history && Array.isArray(msg.edit_history) && msg.edit_history.length > 0 && (
                                                                     <div className="mt-2 p-3 bg-slate-500/10 rounded-lg border-l-2 border-emerald-500/40 text-[13px] relative animate-in fade-in zoom-in-95 duration-200 flex flex-col gap-3">
                                                                         <div className="font-semibold opacity-70 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                                                                             <Pencil className="h-3 w-3" /> Histórico de Edição:
                                                                         </div>
                                                                         {msg.edit_history.slice().reverse().map((histItem: any, idx: number) => (
                                                                             <div key={idx} className="flex flex-col gap-1 border-b border-slate-500/10 last:border-0 pb-2 last:pb-0">
                                                                                 <div className="opacity-90">
                                                                                     {histItem.decryptFailed ? (
                                                                                         <span className="italic opacity-60">(Tentativa de edição indisponível - erro de decodificação)</span>
                                                                                     ) : (
                                                                                         <messageRenderers.text payload={{ text: histItem.content }} />
                                                                                     )}
                                                                                 </div>
                                                                                 <div className="text-[10px] italic opacity-60">
                                                                                     Editada em: {safeFormat(histItem.editedAt, 'dd/MM/yy HH:mm')}
                                                                                 </div>
                                                                             </div>
                                                                         ))}
                                                                     </div>
                                                                 )}
                                                             </div>
                                                         );
                                                     })()}
                                            <MessageReactionsList reactions={msg.reactions} isMe={isMe} messages={messages} />
                                            </>
                                        )}

                                        <div className="flex items-center justify-end gap-1.5 mt-1.5 select-none">
                                            <span className={`text-[9px] font-medium ${
                                                isMe ? 'text-white/70' : 'text-slate-400'
                                            }`}>
                                                {safeFormat(msg.created_at || msg.createdAt, 'HH:mm')}
                                            </span>
                                            {isMe && (
                                                <div className="flex items-center">
                                                    {msg.status === 'pending' && <Clock className="h-3 w-3 text-white/40" />}
                                                    {msg.status === 'failed' && <AlertCircle className="h-3.5 w-3.5 text-red-200" />}
                                                    {(!msg.status || msg.status === 'sent') && <Check className="h-3.5 w-3.5 text-white/55" />}
                                                    {msg.status === 'delivered' && <CheckCheck className="h-3.5 w-3.5 text-white" />}
                                                    {msg.status === 'read' && <CheckCheck className="h-3.5 w-3.5 text-[#38bdf8] drop-shadow-[0_0_5px_rgba(56,189,248,1)]" />}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                        {/* Bolha de digitando — aparece como próxima mensagem do contato, estilo WhatsApp */}
                        {(contactPresence === 'composing' || contactPresence === 'recording') && (
                            <div className="flex items-end gap-2 mb-1 animate-in fade-in slide-in-from-bottom-2 duration-300">
                                <div className="h-7 w-7 rounded-full bg-slate-300 dark:bg-slate-700 flex-shrink-0 flex items-center justify-center text-xs font-bold text-slate-600 dark:text-slate-300 overflow-hidden">
                                    {selected?.profile_picture || selected?.profilePicture ? (
                                        <img src={selected.profile_picture || selected.profilePicture} className="h-full w-full object-cover" alt="" />
                                    ) : (
                                        (selected?.contact_name || selected?.contactName || '?').charAt(0).toUpperCase()
                                    )}
                                </div>
                                <div className="max-w-[120px] px-4 py-3 rounded-2xl rounded-tl-none bg-white dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60 shadow-sm">
                                    {contactPresence === 'composing' ? (
                                        /* Três bolinhas pulsando — digitando */
                                        <div className="flex items-center gap-1">
                                            {[0, 1, 2].map(i => (
                                                <span
                                                    key={i}
                                                    className="block h-2 w-2 rounded-full bg-slate-400 dark:bg-slate-500"
                                                    style={{
                                                        animation: 'typing-dot 1.2s infinite',
                                                        animationDelay: `${i * 0.2}s`,
                                                    }}
                                                />
                                            ))}
                                        </div>
                                    ) : (
                                        /* Barras de onda — gravando */
                                        <div className="flex items-center gap-0.5">
                                            {[3, 5, 7, 5, 3].map((h, i) => (
                                                <span
                                                    key={i}
                                                    className="block w-1 rounded-full bg-emerald-500"
                                                    style={{
                                                        height: `${h * 2}px`,
                                                        animation: 'recording-bar 0.8s ease-in-out infinite alternate',
                                                        animationDelay: `${i * 0.12}s`,
                                                    }}
                                                />
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                        <div ref={endRef} />
                    </div>

                    {isAwayFromBottom && (
                        <button
                            type="button"
                            onClick={() => {
                                endRef.current?.scrollIntoView({ behavior: 'smooth' });
                                window.setTimeout(commitVisibleReadPosition, 350);
                            }}
                            className={`fixed right-8 z-30 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-lg shadow-emerald-900/20 transition hover:bg-emerald-700 ${
                                replyingToMessage ? 'bottom-40' : 'bottom-24'
                            }`}
                            title="Ir para novas mensagens"
                        >
                            <ChevronDown className="h-4 w-4" />
                            {unreadBelowCount > 0 && unreadBelowCount}
                        </button>
                    )}

                    {isViewerOpen && activeSlides.length > 0 && (
                        <MediaPreview
                            slides={activeSlides}
                            initialIndex={initialSlideIndex}
                            onClose={() => {
                                setIsViewerOpen(false);
                                setActiveSlides([]);
                                setInitialSlideIndex(0);
                            }}
                        />
                    )}

        </>
    );
}
