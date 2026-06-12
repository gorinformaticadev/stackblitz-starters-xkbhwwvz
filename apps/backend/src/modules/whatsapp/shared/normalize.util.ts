import { jidNormalizedUser } from 'libzapitu-rf';

/**
 * Normaliza um JID removendo sufixos de agente/dispositivo/dispositivo companheiro.
 * Exemplo: "551199999999:2@s.whatsapp.net" -> "551199999999@s.whatsapp.net"
 */
export function normalizeJid(jid: string): string {
    if (!jid) return '';
    try {
        return jidNormalizedUser(jid);
    } catch {
        // Fallback robusto se jidNormalizedUser lançar erro para JIDs incomuns
        let clean = jid.trim();
        if (clean.includes('@')) {
            const parts = clean.split('@');
            let user = parts[0];
            const domain = parts[1];
            if (user.includes(':')) {
                user = user.split(':')[0];
            }
            return `${user}@${domain}`;
        }
        return clean;
    }
}

/**
 * Verifica se o JID é do tipo LID.
 */
export function isLidJid(jid: string): boolean {
    return typeof jid === 'string' && jid.endsWith('@lid');
}

/**
 * Verifica se o JID é do tipo Phone Number (PN).
 */
export function isPhoneJid(jid: string): boolean {
    return typeof jid === 'string' && jid.endsWith('@s.whatsapp.net');
}

/**
 * Extrai o JID de telefone de um JID, se aplicável.
 * Se for LID, retorna null (já que LID não possui número de telefone direto por string).
 */
export function extractPhoneJid(jid: string): string | null {
    if (!jid) return null;
    const normalized = normalizeJid(jid);
    if (isPhoneJid(normalized)) {
        return normalized;
    }
    return null;
}

export interface ContactIdentityInput {
    jid: string;
    jidType: string; // 'pn' | 'lid' | 'device' | 'unknown'
    lastSeenAt?: Date | null;
}

/**
 * Resolve o JID primário operacional a ser utilizado no envio de mensagens.
 * Prioridade:
 * 1. Último JID ativo/visto recentemente
 * 2. PN JID (@s.whatsapp.net)
 * 3. LID JID (@lid)
 */
export function resolvePrimaryJid(identities: ContactIdentityInput[]): string {
    if (!identities || identities.length === 0) {
        return '';
    }

    // 1. Prioriza o JID visto mais recentemente (com lastSeenAt válido)
    const activeIdentities = identities
        .filter(id => id.lastSeenAt)
        .sort((a, b) => {
            const dateA = a.lastSeenAt ? new Date(a.lastSeenAt).getTime() : 0;
            const dateB = b.lastSeenAt ? new Date(b.lastSeenAt).getTime() : 0;
            return dateB - dateA;
        });
    
    if (activeIdentities.length > 0 && activeIdentities[0].lastSeenAt) {
        return normalizeJid(activeIdentities[0].jid);
    }

    // 2. Se não houver atividade registrada, prioriza Phone Number JID (PN)
    const pnJid = identities.find(id => id.jidType === 'pn' || isPhoneJid(id.jid));
    if (pnJid) {
        return normalizeJid(pnJid.jid);
    }

    // 3. Fallback para LID JID
    const lidJid = identities.find(id => id.jidType === 'lid' || isLidJid(id.jid));
    if (lidJid) {
        return normalizeJid(lidJid.jid);
    }

    // 4. Qualquer JID disponível
    return normalizeJid(identities[0].jid);
}
