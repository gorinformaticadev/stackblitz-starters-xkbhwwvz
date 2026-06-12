import { proto } from '@whiskeysockets/baileys';

export interface ParsedStatusEvent {
    isStatus: boolean;
    eventType: 'POST' | 'REPLY' | 'REACTION' | 'REVOKE' | 'UNKNOWN';
    msgId: string;
    senderJid: string;
    timestamp: number;
    text?: string;
    mediaMimetype?: string;
    quotedMsgId?: string;
    quotedContent?: string;
    reactionEmoji?: string;
    targetMsgId?: string;
}

export class StatusParser {
    static getRealMessage(m: proto.IMessage | null | undefined): proto.IMessage | null | undefined {
        if (!m) return null;
        if (m.ephemeralMessage) return this.getRealMessage(m.ephemeralMessage.message);
        if (m.viewOnceMessage) return this.getRealMessage(m.viewOnceMessage.message);
        if (m.viewOnceMessageV2) return this.getRealMessage(m.viewOnceMessageV2.message);
        if (m.documentWithCaptionMessage) return this.getRealMessage(m.documentWithCaptionMessage.message);
        if ((m as any).editedMessage) return this.getRealMessage((m as any).editedMessage.message);
        if ((m as any).deviceSentMessage) return this.getRealMessage((m as any).deviceSentMessage.message);
        return m;
    }

    static parse(msg: any): ParsedStatusEvent {
        const isStatusPost = msg.key?.remoteJid === 'status@broadcast';
        const realMsg = this.getRealMessage(msg.message) as any;
        
        let contextInfo: any = null;
        let msgTypeKey: string | undefined = undefined;
        if (realMsg) {
            const keys = Object.keys(realMsg);
            msgTypeKey = keys.find(k => k !== 'messageContextInfo' && k !== 'senderKeyDistributionMessage');
            if (msgTypeKey) {
                contextInfo = realMsg[msgTypeKey]?.contextInfo;
            }
        }
        
        const isStatusReply = contextInfo?.remoteJid === 'status@broadcast';
        const isReactionToStatus = realMsg?.reactionMessage?.key?.remoteJid === 'status@broadcast';
        const isStatusRevoke = realMsg?.protocolMessage?.key?.remoteJid === 'status@broadcast' && realMsg?.protocolMessage?.type === 'REVOKE';

        const isStatus = isStatusPost || isStatusReply || isReactionToStatus || isStatusRevoke;

        if (!isStatus) {
            return {
                isStatus: false,
                eventType: 'UNKNOWN',
                msgId: msg.key?.id || '',
                senderJid: msg.key?.participant || msg.key?.remoteJid || '',
                timestamp: msg.messageTimestamp ? Number(msg.messageTimestamp) : Math.floor(Date.now() / 1000)
            };
        }

        let eventType: ParsedStatusEvent['eventType'] = 'UNKNOWN';
        if (isStatusRevoke) eventType = 'REVOKE';
        else if (isReactionToStatus) eventType = 'REACTION';
        else if (isStatusPost) eventType = 'POST';
        else if (isStatusReply) eventType = 'REPLY';

        const result: ParsedStatusEvent = {
            isStatus: true,
            eventType,
            msgId: msg.key?.id || '',
            senderJid: msg.key?.participant || msg.key?.remoteJid || msg.key?.sender_pn || '',
            timestamp: msg.messageTimestamp ? Number(msg.messageTimestamp) : Math.floor(Date.now() / 1000)
        };

        if (eventType === 'POST' && realMsg) {
            if (realMsg.extendedTextMessage) {
                result.text = realMsg.extendedTextMessage.text;
            } else if (realMsg.imageMessage) {
                result.mediaMimetype = realMsg.imageMessage.mimetype;
                result.text = realMsg.imageMessage.caption;
            } else if (realMsg.videoMessage) {
                result.mediaMimetype = realMsg.videoMessage.mimetype;
                result.text = realMsg.videoMessage.caption;
            }
        }

        if (eventType === 'REPLY' && realMsg && msgTypeKey) {
            const inner = realMsg[msgTypeKey];
            if (msgTypeKey === 'extendedTextMessage') {
                result.text = inner.text;
            } else if (msgTypeKey === 'stickerMessage') {
                result.mediaMimetype = inner.mimetype;
            } else if (inner.mimetype) {
                result.mediaMimetype = inner.mimetype;
                result.text = inner.caption;
            }

            if (contextInfo) {
                result.quotedMsgId = contextInfo.stanzaId;
                const quotedReal = this.getRealMessage(contextInfo.quotedMessage) as any;
                if (quotedReal) {
                    const quotedKeys = Object.keys(quotedReal);
                    const quotedKey = quotedKeys.find(k => k !== 'messageContextInfo' && k !== 'senderKeyDistributionMessage');
                    if (quotedKey) {
                        const qInner = quotedReal[quotedKey];
                        result.quotedContent = qInner.text || qInner.caption || qInner.conversation || '';
                    }
                }
            }
        }

        if (eventType === 'REACTION' && realMsg?.reactionMessage) {
            result.reactionEmoji = realMsg.reactionMessage.text;
            result.targetMsgId = realMsg.reactionMessage.key?.id;
        }

        if (eventType === 'REVOKE' && realMsg?.protocolMessage?.key) {
            result.targetMsgId = realMsg.protocolMessage.key.id;
        }

        return result;
    }
}
