import { Logger } from '@nestjs/common';

export type IdentitySource = 'remoteJidAlt' | 'participantAlt' | 'quotedParticipantAlt' | 'historicalMapping' | 'unresolved';
export type IdentityStatus = 'trusted' | 'ambiguous' | 'conflicted' | 'stale';

export interface CanonicalIdentity {
    transportJid: string;
    canonicalJid: string | null;
    source: IdentitySource;
    confidence: 'high' | 'medium' | 'low' | 'none';
    status: IdentityStatus;
}

/**
 * Sanitizador recursivo para impedir que o WhatsApp moderno
 * vaze @lid para o domínio da aplicação.
 * Nunca muta o payload original.
 */
export class IdentitySanitizer {
    private static logger = new Logger(IdentitySanitizer.name);

    public static sanitizeIdentityEverywhere(rawMessage: any): { sanitizedMessage: any, identityContext: CanonicalIdentity } {
        // Clona a mensagem para não mutar a original (imprescindível para debugging/auditoria)
        const sanitizedMessage = JSON.parse(JSON.stringify(rawMessage));

        const transportJid = sanitizedMessage.key?.remoteJid || '';
        let canonicalJid: string | null = null;
        let source: IdentitySource = 'unresolved';
        let confidence: CanonicalIdentity['confidence'] = 'none';
        
        // 1. Extração de Identidade Canônica Central
        if (sanitizedMessage.key?.sender_pn || (sanitizedMessage.key?.remoteJidAlt && !sanitizedMessage.key.remoteJidAlt.includes('@lid'))) {
            canonicalJid = sanitizedMessage.key?.sender_pn || sanitizedMessage.key.remoteJidAlt;
            source = 'remoteJidAlt';
            confidence = 'high';
        } else if (sanitizedMessage.key?.peer_recipient_pn || (sanitizedMessage.key?.participantAlt && !sanitizedMessage.key.participantAlt.includes('@lid'))) {
            canonicalJid = sanitizedMessage.key?.peer_recipient_pn || sanitizedMessage.key.participantAlt;
            source = 'participantAlt';
            confidence = 'medium';
        } else if (transportJid && !transportJid.includes('@lid')) {
            canonicalJid = transportJid; // Fallback se transport não for LID (ex: grupos antigos ou instâncias normais)
            source = 'historicalMapping';
            confidence = 'high';
        }

        const isGroup = transportJid.endsWith('@g.us');
        if (isGroup) {
            // Em grupos, a identidade do contato é o author real.
            // remoteJid é o identificador do grupo
            if (sanitizedMessage.key?.sender_pn || (sanitizedMessage.key?.participantAlt && !sanitizedMessage.key.participantAlt.includes('@lid'))) {
                canonicalJid = sanitizedMessage.key?.sender_pn || sanitizedMessage.key.participantAlt;
                source = 'participantAlt';
                confidence = 'high';
            } else if (sanitizedMessage.key?.participant && !sanitizedMessage.key.participant.includes('@lid')) {
                canonicalJid = sanitizedMessage.key.participant;
                source = 'participantAlt';
                confidence = 'low';
            } else {
                canonicalJid = null;
                source = 'unresolved';
                confidence = 'none';
            }
        }

        // 2. Proteção de Quoted Messages (Dual Identity)
        this.sanitizeContextInfo(sanitizedMessage.message);

        return {
            sanitizedMessage,
            identityContext: {
                transportJid,
                canonicalJid,
                source,
                confidence,
                status: confidence === 'high' ? 'trusted' : (confidence === 'none' ? 'stale' : 'ambiguous')
            }
        };
    }

    private static sanitizeContextInfo(messagePart: any) {
        if (!messagePart) return;

        // Se iterarmos objeto...
        for (const key of Object.keys(messagePart)) {
            if (key === 'contextInfo' && messagePart[key]) {
                const ctx = messagePart[key];
                
                if (ctx.participant || ctx.quotedMessage) {
                    ctx.quotedIdentity = {
                        transportJid: ctx.participant || null,
                        canonicalJid: null,
                        resolvedAt: new Date().toISOString(),
                        confidence: 'none'
                    };

                    // Tentativa de resolver a citação
                    if (ctx.participantAlt && !ctx.participantAlt.includes('@lid')) {
                        ctx.quotedIdentity.canonicalJid = ctx.participantAlt;
                        ctx.quotedIdentity.confidence = 'high';
                    }
                }
            } else if (typeof messagePart[key] === 'object' && messagePart[key] !== null) {
                this.sanitizeContextInfo(messagePart[key]);
            }
        }
    }
}
