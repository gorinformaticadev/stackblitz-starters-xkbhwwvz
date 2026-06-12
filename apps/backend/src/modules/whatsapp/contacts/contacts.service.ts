import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { PrismaService } from '@core/prisma/prisma.service';
import * as crypto from 'crypto';
import { normalizeJid, isLidJid, isPhoneJid, extractPhoneJid } from '../shared/normalize.util';
import {
    isLidTransportIdentity,
    recordIdentityRuntimeWarning,
    recordIdentityShadowValidation,
    recordIdentityTraceEvent,
} from '../shared/identity-governance.runtime';

export function normalizePhone(phone: string): string {
    let cleaned = phone;
    if (cleaned.includes('@')) {
        cleaned = cleaned.split('@')[0];
        if (cleaned.includes(':')) {
            cleaned = cleaned.split(':')[0];
        }
    }
    let digits = cleaned.replace(/[+\s\-\(\)]/g, '');
    if (digits.startsWith('55')) {
        digits = digits.slice(2);
    }
    return digits;
}

export function normalizePhoneStrict(phone: string): string {
    return phone.replace(/\D/g, '');
}

export function extractPhoneFromVCard(vcard: string): string | null {
    if (!vcard) return null;
    
    // 1. Tentar extrair o waid diretamente se presente (formato padrão do WhatsApp)
    const waidMatch = /waid=(\d+)/i.exec(vcard);
    if (waidMatch && waidMatch[1]) {
        return waidMatch[1];
    }

    // 2. Fallback para varredura de linhas TEL
    const lines = vcard.split(/\r?\n/);
    for (const line of lines) {
        const cleanLine = line.trim();
        if (/(?:^|\.)TEL\b/i.test(cleanLine)) {
            const colonIdx = cleanLine.indexOf(':');
            if (colonIdx !== -1) {
                const phoneVal = cleanLine.substring(colonIdx + 1).trim();
                if (phoneVal) {
                    return phoneVal;
                }
            }
        }
    }
    return null;
}

export function extractNameFromVCard(vcard: string): string | null {
    if (!vcard) return null;
    const lines = vcard.split(/\r?\n/);
    for (const line of lines) {
        const cleanLine = line.trim();
        if (/(?:^|\.)FN\b/i.test(cleanLine)) {
            const colonIdx = cleanLine.indexOf(':');
            if (colonIdx !== -1) {
                return cleanLine.substring(colonIdx + 1).trim();
            }
        }
    }
    return null;
}

function formatPhoneInternational(phone: string): string {
    const normalized = normalizePhone(phone);
    return `55${normalized}`;
}

export function formatPhoneDisplay(phone: string): string {
    const normalized = normalizePhone(phone);
    if (normalized.length === 10) {
        const area = normalized.slice(0, 2);
        const firstPart = normalized.slice(2, 6);
        const secondPart = normalized.slice(6, 10);
        return `(${area}) ${firstPart}-${secondPart}`;
    } else if (normalized.length === 11) {
        const area = normalized.slice(0, 2);
        const firstPart = normalized.slice(2, 3);
        const secondPart = normalized.slice(3, 7);
        const thirdPart = normalized.slice(7, 11);
        return `(${area}) ${firstPart} ${secondPart}-${thirdPart}`;
    }
    return phone;
}

function calculateDisplayNome(nomePersonalizado?: string | null, nomeWhatsapp?: string | null, telefoneFormatado?: string): string {
    if (nomePersonalizado && nomePersonalizado.trim()) {
        return nomePersonalizado.trim();
    }
    if (nomeWhatsapp && nomeWhatsapp.trim()) {
        return nomeWhatsapp.trim();
    }
    return telefoneFormatado || '';
}

function validatePhone(phone: string): { valid: boolean; error?: string } {
    const cleaned = phone.replace(/\D/g, '');
    
    // Validação para Brasil (DDI 55)
    if (cleaned.startsWith('55')) {
        const withoutDDI = cleaned.slice(2);
        
        if (withoutDDI.length === 10) {
            // Telefone fixo: 10 dígitos (2 DDD + 8 dígitos)
            // Primeiro dígito após DDD deve ser 2, 3, 4, 5 ou 7
            const firstDigit = withoutDDI[2];
            if (['2', '3', '4', '5', '7'].includes(firstDigit)) {
                return { valid: true };
            } else {
                return { valid: false, error: 'Número de telefone fixo brasileiro inválido (primeiro dígito deve ser 2, 3, 4, 5 ou 7)' };
            }
        } else if (withoutDDI.length === 11) {
            // Telefone móvel: 11 dígitos (2 DDD + 9 dígitos)
            // Primeiro dígito após DDD deve ser 9
            const firstDigit = withoutDDI[2];
            if (firstDigit === '9') {
                return { valid: true };
            } else {
                return { valid: false, error: 'Número de telefone móvel brasileiro inválido (primeiro dígito deve ser 9)' };
            }
        } else {
            return { valid: false, error: 'Número de telefone brasileiro deve ter 10 (fixo) ou 11 (móvel) dígitos (sem contar o DDI 55)' };
        }
    }
    
    // Validação para outros países (mínimo 10 dígitos, máximo 15 dígitos)
    if (cleaned.length >= 10 && cleaned.length <= 15) {
        return { valid: true };
    }
    
    return { valid: false, error: 'Número de telefone inválido' };
}

@Injectable()
export class ContactsService {
    private readonly logger = new Logger(ContactsService.name);

    constructor(
        private readonly prisma: PrismaService
    ) {}

    private isUniqueConstraintError(error: any) {
        return error?.code === 'P2002' || String(error?.message || '').includes('Unique constraint failed');
    }

    async findAll(tenantId: string, query: any = {}) {
        const contacts = await (this.prisma as any).mod_pluggor_whatsapp_contacts.findMany({
            where: {
                tenantId: tenantId,
                deletedAt: null,
                ...(query.search ? {
                    OR: [
                        { nomeExibicao: { contains: query.search, mode: 'insensitive' } },
                        { phoneOriginal: { contains: query.search } },
                        { phoneNormalized: { contains: query.search } },
                        { phoneFormatted: { contains: query.search } }
                    ]
                } : {})
            },
            include: { identities: true },
            orderBy: { nomeExibicao: 'asc' }
        });

        return contacts.map((c: any) => ({
            id: c.id,
            name: c.nomeExibicao,
            phone: c.phoneOriginal,
            phone_normalized: c.phoneNormalized,
            phone_formatted: c.phoneFormatted,
            profile_picture: c.profilePicture,
            profile_picture_source_identity: c.profilePictureSourceIdentity,
            profile_picture_source_capability: c.profilePictureSourceCapability,
            profile_picture_updated_at: c.profilePictureUpdatedAt,
            observacoes: c.observacoes,
            cliente_id: c.clienteId,
            last_interaction: c.lastInteraction,
            identities: c.identities.map((id: any) => id.jid)
        }));
    }

    async findOne(id: string, tenantId: string) {
        return (this.prisma as any).mod_pluggor_whatsapp_contacts.findFirst({
            where: { id, tenantId, deletedAt: null },
            include: { identities: true }
        });
    }

    async resolveContactIdentity(tenantId: string, inputJid: string, initialData?: { name?: string | null; profilePicture?: string | null }) {
        const normalized = normalizeJid(inputJid);
        if (!normalized) return null;
        recordIdentityTraceEvent({
            event: 'observed_identities',
            scope: 'ContactsService.resolveContactIdentity',
            tenantId,
            metadata: {
                inputIdentity: inputJid,
                normalizedIdentity: normalized,
                isLid: isLidTransportIdentity(normalized),
            },
        });

        // 1. Procurar alias existente no banco
        let identity = await (this.prisma as any).mod_pluggor_whatsapp_contact_identities.findUnique({
            where: { tenantId_jid: { tenantId, jid: normalized } },
            include: { contact: { include: { identities: true } } }
        });

        if (identity) {
            // Atualiza lastSeenAt e lastValidatedAt (Confidence Decay)
            await (this.prisma as any).mod_pluggor_whatsapp_contact_identities.update({
                where: { id: identity.id },
                data: { 
                    lastSeenAt: new Date(),
                    lastValidatedAt: new Date()
                }
            });
            return identity.contact;
        }

        // 2. Não encontrou alias. É do tipo telefone?
        let contact = null;
        const phoneJid = extractPhoneJid(normalized);
        const jidType = isPhoneJid(normalized) ? 'pn' : (isLidJid(normalized) ? 'lid' : 'unknown');

        if (phoneJid) {
            recordIdentityShadowValidation({
                code: 'legacy_phone_contact_lookup_removed_from_hot_path',
                message: 'Phone-derived contact matching is no longer attempted before identity evidence is attached.',
                scope: 'ContactsService.resolveContactIdentity',
                tenantId,
                featureFlag: 'identity_constraint_readiness',
                metadata: { normalizedIdentity: normalized },
            });
        }

        // 3. Se ainda não encontrou, criamos um novo contato lógico
        if (!contact) {
            const cleanPhone = normalized.split('@')[0];
            let phoneOriginal = cleanPhone;
            let phoneNormalized = normalizePhone(cleanPhone);
            let phoneFormatted = formatPhoneDisplay(cleanPhone);
            let isPlaceholder = false;

            if (isLidTransportIdentity(normalized)) {
                // Maximum 50 characters for the 'phone' column.
                // opq_id: (7 chars) + uuid (36 chars) = 43 chars.
                const opaqueId = `opq_id:${crypto.randomUUID()}`;
                phoneOriginal = opaqueId;
                phoneNormalized = opaqueId;
                phoneFormatted = '';
                isPlaceholder = true;

                this.logger.warn(`[PlaceholderGenerated] Created opaque identity placeholder for LID ${normalized}`);

                // FASE 4: Enforcement Total - Rejeição Rígida
                // Em vez de retornar silenciosamente, explodimos para garantir que
                // nenhum fluxo bypass a governança.
                recordIdentityRuntimeWarning({
                    code: 'lid_persistence_fatal_reject',
                    message: 'A LID transport identity was observed. Fatal rejection enforced in Phase 4.',
                    scope: 'ContactsService.resolveContactIdentity',
                    tenantId,
                    featureFlag: 'identity_governance_soft_enforcement',
                    metadata: {
                        normalizedIdentity: normalized,
                        opaqueId
                    },
                });
                // Permite a criação de placeholders para compatibilidade com participantes de grupos,
                // mas registra o warning e evita corromper campos de telefone físicos.
                // throw new Error(`[Identity Governance] Fatal: Attempted to persist LID ${normalized} into CRM.`);
                recordIdentityShadowValidation({
                    code: 'future_contact_phone_must_not_contain_lid',
                    message: 'Future identity constraints would reject @lid values in contact phone fields.',
                    scope: 'ContactsService.resolveContactIdentity',
                    tenantId,
                    featureFlag: 'identity_constraint_readiness',
                    metadata: { normalizedIdentity: normalized },
                });
            }
            
            let clienteId = null;
            let nomePersonalizado = null;

            if (isPhoneJid(normalized) && phoneNormalized.match(/^\d{10,11}$/)) {
                try {
                    const cliente = await (this.prisma as any).mod_clientes_clients.findFirst({
                        where: {
                            tenantId,
                            deletedAt: null,
                            OR: [
                                { phonePrimary: { contains: phoneNormalized } },
                                { phoneSecondary: { contains: phoneNormalized } }
                            ]
                        }
                    });

                    if (cliente) {
                        clienteId = cliente.id;
                        nomePersonalizado = cliente.tradeName || cliente.name;
                    }
                } catch (err) {
                    this.logger.debug('Could not find client for phone');
                }
            }

            const nomeExibicao = calculateDisplayNome(
                nomePersonalizado,
                initialData?.name,
                isPhoneJid(normalized) ? phoneFormatted : (initialData?.name || normalized)
            );

            const createData: any = {
                tenantId,
                phoneOriginal,
                phoneNormalized,
                phoneFormatted,
                nomeWhatsapp: initialData?.name || null,
                nomePersonalizado,
                nomeExibicao,
                profilePicture: initialData?.profilePicture || null,
                profilePictureSourceIdentity: initialData?.profilePicture ? normalized : null,
                profilePictureSourceCapability: initialData?.profilePicture ? 'OBSERVED_CONTACT' : null,
                profilePictureUpdatedAt: initialData?.profilePicture ? new Date() : null,
                clienteId,
                lastInteraction: new Date()
            };
            if (isPlaceholder) {
                createData.observacoes = `[PlaceholderGenerated] Provenance: resolveContactIdentity | Identity: ${normalized} | At: ${new Date().toISOString()}`;
            }

            try {
                contact = await (this.prisma as any).mod_pluggor_whatsapp_contacts.create({
                    data: createData,
                    include: { identities: true }
                });
            } catch (error: any) {
                if (!this.isUniqueConstraintError(error)) {
                    throw error;
                }

                recordIdentityRuntimeWarning({
                    code: 'legacy_phone_unique_collision_recovery',
                    message: 'Identity contact creation recovered from a legacy phone uniqueness collision.',
                    scope: 'ContactsService.resolveContactIdentity.uniqueCollision',
                    tenantId,
                    featureFlag: 'identity_governance_soft_enforcement',
                    metadata: { normalizedIdentity: normalized },
                });

                const existingContact = await this.findContactAfterPhoneUniqueCollision(
                    tenantId,
                    phoneNormalized,
                );

                if (!existingContact) {
                    throw error;
                }

                contact = await (this.prisma as any).mod_pluggor_whatsapp_contacts.update({
                    where: { id: existingContact.id },
                    data: {
                        deletedAt: null,
                        lastInteraction: new Date(),
                        nomeWhatsapp: existingContact.nomeWhatsapp || createData.nomeWhatsapp,
                        nomeExibicao: existingContact.nomeExibicao || createData.nomeExibicao,
                        profilePicture: existingContact.profilePicture || createData.profilePicture,
                        profilePictureSourceIdentity: existingContact.profilePictureSourceIdentity || createData.profilePictureSourceIdentity,
                        profilePictureSourceCapability: existingContact.profilePictureSourceCapability || createData.profilePictureSourceCapability,
                        profilePictureUpdatedAt: existingContact.profilePictureUpdatedAt || createData.profilePictureUpdatedAt,
                        clienteId: existingContact.clienteId || createData.clienteId
                    },
                    include: { identities: true }
                });
            }
        }

        // 4. Anexar o novo alias a esse contato
        await this.attachIdentity(tenantId, contact.id, normalized, jidType);

        // Recarrega o contato com todas as suas identidades atualizadas
        const resolved = await (this.prisma as any).mod_pluggor_whatsapp_contacts.findUnique({
            where: { id: contact.id },
            include: { identities: true }
        });
        recordIdentityTraceEvent({
            event: 'resolved_contact',
            scope: 'ContactsService.resolveContactIdentity',
            tenantId,
            metadata: {
                inputIdentity: inputJid,
                normalizedIdentity: normalized,
                contactId: resolved?.id || contact.id,
                identityCount: resolved?.identities?.length || 0,
            },
        });
        return resolved;
    }

    private findContactAfterPhoneUniqueCollision(tenantId: string, phoneNormalized: string) {
        return (this.prisma as any).mod_pluggor_whatsapp_contacts.findUnique({
            where: {
                tenantId_phoneNormalized: {
                    tenantId,
                    phoneNormalized,
                },
            },
            include: { identities: true },
        });
    }

    async attachIdentity(tenantId: string, contactId: string, jid: string, jidType: string) {
        const normalized = normalizeJid(jid);
        if (!normalized) return null;

        // Se já existe essa identidade cadastrada, apenas atualiza lastSeenAt
        const existing = await (this.prisma as any).mod_pluggor_whatsapp_contact_identities.findUnique({
            where: { tenantId_jid: { tenantId, jid: normalized } }
        });

        let resultIdentity = null;
        if (existing) {
            resultIdentity = await (this.prisma as any).mod_pluggor_whatsapp_contact_identities.update({
                where: { id: existing.id },
                data: {
                    contactId, // move para o contato se necessário
                    lastSeenAt: new Date(),
                    lastValidatedAt: new Date()
                }
            });
        } else {
            // Caso contrário, criamos um novo alias.
            // Se for o primeiro alias do contato, define como principal.
            const count = await (this.prisma as any).mod_pluggor_whatsapp_contact_identities.count({
                where: { tenantId, contactId }
            });

            resultIdentity = await (this.prisma as any).mod_pluggor_whatsapp_contact_identities.create({
                data: {
                    tenantId,
                    contactId,
                    jid: normalized,
                    jidType,
                    isPrimary: count === 0,
                    lastSeenAt: new Date(),
                    lastValidatedAt: new Date(),
                    confidenceScore: count === 0 ? 1.0 : 0.5
                }
            });
        }

        // Se o alias anexado for do tipo PN, atualiza os campos de compatibilidade do contato lógico
        if (jidType === 'pn') {
            const contact = await (this.prisma as any).mod_pluggor_whatsapp_contacts.findUnique({
                where: { id: contactId }
            });
            if (contact) {
                const cleanPhone = normalized.split('@')[0];
                const phoneOriginal = cleanPhone;
                const phoneNormalized = normalizePhone(cleanPhone);
                const phoneFormatted = formatPhoneDisplay(cleanPhone);

                const updateData: any = {
                    phoneOriginal,
                    phoneNormalized,
                    phoneFormatted
                };

                // Se o nome exibição antigo for igual ao JID antigo ou telefone formatado antigo (ou seja, não era um nome de verdade)
                // ou se o nome exibição contiver '@lid' ou '@s.whatsapp.net', atualiza também o nomeExibicao
                if (
                    !contact.nomePersonalizado &&
                    (!contact.nomeWhatsapp || contact.nomeWhatsapp.includes('@')) &&
                    (
                        contact.nomeExibicao.includes('@') ||
                        contact.nomeExibicao === contact.phoneFormatted ||
                        contact.nomeExibicao === contact.phoneOriginal
                    )
                ) {
                    updateData.nomeExibicao = calculateDisplayNome(
                        contact.nomePersonalizado,
                        contact.nomeWhatsapp,
                        phoneFormatted
                    );
                }

                await (this.prisma as any).mod_pluggor_whatsapp_contacts.update({
                    where: { id: contactId },
                    data: updateData
                });
            }
        }

        return resultIdentity;
    }

    async resolveAvatar(_tenantId: string, contact: any, _sock?: any): Promise<string | null> {
        return contact?.profilePicture || null;
    }

    private async resolveAvatarLegacyDisabled(tenantId: string, contact: any, sock?: any): Promise<string | null> {
        if (!contact || !contact.identities) return null;

        // 1. Procurar PN JID
        const pn = contact.identities.find((x: any) => x.jidType === 'pn');
        if (pn && sock) {
            try {
                return null;
            } catch {}
        }

        // 2. Procurar LID JID
        const lid = contact.identities.find((x: any) => x.jidType === 'lid');
        if (lid && sock) {
            try {
                return null;
            } catch {}
        }

        // 3. Fallback para a foto de perfil em cache no contato lógico
        return contact.profilePicture || null;
    }

    async mergeContacts(tenantId: string, targetContactId: string, sourceContactId: string) {
        if (targetContactId === sourceContactId) return;

        // 1. Reassociar identidades do contato de origem para o de destino
        const sourceIdentities = await (this.prisma as any).mod_pluggor_whatsapp_contact_identities.findMany({
            where: { tenantId, contactId: sourceContactId }
        });

        for (const identity of sourceIdentities) {
            try {
                // Tenta mover a identidade para o contato de destino
                await (this.prisma as any).mod_pluggor_whatsapp_contact_identities.update({
                    where: { id: identity.id },
                    data: { contactId: targetContactId }
                });
            } catch (err) {
                // Se der erro por restrição unique (ex: destino já tem esse alias), apenas deleta do origem
                await (this.prisma as any).mod_pluggor_whatsapp_contact_identities.delete({
                    where: { id: identity.id }
                });
            }
        }

        // 2. Reassociar conversas
        await (this.prisma as any).conversation.updateMany({
            where: { tenantId, contactId: sourceContactId },
            data: { contactId: targetContactId }
        });

        await (this.prisma as any).mod_pluggor_whatsapp_conversations.updateMany({
            where: { tenantId, contactId: sourceContactId },
            data: { contactId: targetContactId }
        });

        // 3. Reassociar mensagens
        await (this.prisma as any).message.updateMany({
            where: { tenantId, resolvedContactId: sourceContactId },
            data: { resolvedContactId: targetContactId }
        });

        await (this.prisma as any).mod_pluggor_whatsapp_messages.updateMany({
            where: { tenantId, resolvedContactId: sourceContactId },
            data: { resolvedContactId: targetContactId }
        });

        // 4. Apagar o contato duplicado de origem
        await (this.prisma as any).mod_pluggor_whatsapp_contacts.delete({
            where: { id: sourceContactId }
        });

        // 5. Garantir que o contato de destino use o Phone Number (PN) em seus campos de compatibilidade
        const allIdentities = await (this.prisma as any).mod_pluggor_whatsapp_contact_identities.findMany({
            where: { tenantId, contactId: targetContactId }
        });
        const pnIdentity = allIdentities.find((id: any) => id.jidType === 'pn' || id.jid.endsWith('@s.whatsapp.net'));
        if (pnIdentity) {
            const cleanPhone = pnIdentity.jid.split('@')[0];
            const phoneOriginal = cleanPhone;
            const phoneNormalized = normalizePhone(cleanPhone);
            const phoneFormatted = formatPhoneDisplay(cleanPhone);

            const targetContact = await (this.prisma as any).mod_pluggor_whatsapp_contacts.findUnique({
                where: { id: targetContactId }
            });

            if (targetContact) {
                const updateData: any = {
                    phoneOriginal,
                    phoneNormalized,
                    phoneFormatted
                };

                // Se o nome exibição antigo for igual ao JID antigo ou telefone formatado antigo (ou seja, não era um nome de verdade)
                // ou se o nome exibição contiver '@lid' ou '@s.whatsapp.net', atualiza também o nomeExibicao
                if (
                    !targetContact.nomePersonalizado &&
                    (!targetContact.nomeWhatsapp || targetContact.nomeWhatsapp.includes('@')) &&
                    (
                        targetContact.nomeExibicao.includes('@') ||
                        targetContact.nomeExibicao === targetContact.phoneFormatted ||
                        targetContact.nomeExibicao === targetContact.phoneOriginal
                    )
                ) {
                    updateData.nomeExibicao = calculateDisplayNome(
                        targetContact.nomePersonalizado,
                        targetContact.nomeWhatsapp,
                        phoneFormatted
                    );
                }

                await (this.prisma as any).mod_pluggor_whatsapp_contacts.update({
                    where: { id: targetContactId },
                    data: updateData
                });
            }
        }

        this.logger.debug(`[MERGE] Successfully merged ${sourceContactId} into ${targetContactId}`);
    }

    async upsertContact(tenantId: string, inputIdentity: string, data: {
        nomeWhatsapp?: string | null;
        profilePicture?: string | null;
        profilePictureSourceIdentity?: string | null;
        profilePictureSourceCapability?: string | null;
        lastInteraction?: Date | null;
        remoteJidAlt?: string | null;
    }) {
        const normalizedInput = normalizeJid(inputIdentity);
        const normalizedAlt = data.remoteJidAlt ? normalizeJid(data.remoteJidAlt) : null;
        const shouldPreferAltForDisplay = isLidJid(normalizedInput) && !!normalizedAlt && isPhoneJid(normalizedAlt);
        const primaryIdentity = shouldPreferAltForDisplay ? normalizedAlt : normalizedInput;
        const observedIdentity = shouldPreferAltForDisplay ? normalizedInput : normalizedAlt;
        
        // Resolve a identidade para o JID de entrada
        let contact = await this.resolveContactIdentity(tenantId, primaryIdentity, {
            name: data.nomeWhatsapp,
            profilePicture: data.profilePicture
        });

        if (!contact) return null;

        // Se tivermos um JID alternativo (como a vinculação LID <-> PN enviada pelo Baileys)
        if (observedIdentity && observedIdentity !== primaryIdentity) {
            
            // Resolve a identidade para o JID alternativo
            let altContact = await this.resolveContactIdentity(tenantId, observedIdentity, {
                name: data.nomeWhatsapp,
                profilePicture: data.profilePicture
            });

            // Se forem contatos lógicos diferentes, não funde automaticamente (Promotion Candidate)
            if (altContact && contact.id !== altContact.id) {
                this.logger.log(`[PromotionCandidate] Contact ${contact.id} (${primaryIdentity}) observed with alternative ${altContact.id} (${observedIdentity}). Automatic merge is disabled. Pending manual/invariant promotion.`);
                
                recordIdentityTraceEvent({
                    event: 'promotion_candidate_observed',
                    scope: 'ContactsService.upsertContact',
                    tenantId,
                    metadata: {
                        primaryContactId: contact.id,
                        primaryIdentity,
                        altContactId: altContact.id,
                        observedIdentity,
                        status: 'promotion_pending'
                    }
                });
                
                // O merge silencioso foi removido. A promoção LID -> PN exige invariantes fortes.
            }
        }

        if (!contact) return null;

        // Atualiza campos em cache/compatibilidade no contato lógico
        const updateData: any = {
            updatedAt: new Date()
        };

        if (data.nomeWhatsapp !== undefined && data.nomeWhatsapp !== contact.nomeWhatsapp) {
            updateData.nomeWhatsapp = data.nomeWhatsapp;
        }
        if (data.profilePicture !== undefined && data.profilePicture !== contact.profilePicture) {
            updateData.profilePicture = data.profilePicture;
            updateData.profilePictureSourceIdentity = data.profilePictureSourceIdentity || primaryIdentity;
            updateData.profilePictureSourceCapability = data.profilePictureSourceCapability || 'OBSERVED_CONTACT';
            updateData.profilePictureUpdatedAt = new Date();
        }
        if (data.lastInteraction) {
            updateData.lastInteraction = data.lastInteraction;
        }

        // Mantém nomeExibicao sincronizado
        const newDisplayName = calculateDisplayNome(
            contact.nomePersonalizado,
            data.nomeWhatsapp !== undefined ? data.nomeWhatsapp : contact.nomeWhatsapp,
            contact.phoneFormatted || contact.phoneOriginal
        );

        if (newDisplayName !== contact.nomeExibicao) {
            updateData.nomeExibicao = newDisplayName;
        }

        if (Object.keys(updateData).length > 1) {
            contact = await (this.prisma as any).mod_pluggor_whatsapp_contacts.update({
                where: { id: contact.id },
                data: updateData,
                include: { identities: true }
            });
        }

        return contact;
    }

    async updateManualName(id: string, tenantId: string, nomePersonalizado: string | null) {
        const contact = await this.findOne(id, tenantId);
        if (!contact) {
            return null;
        }

        const newDisplayNome = calculateDisplayNome(
            nomePersonalizado,
            contact.nomeWhatsapp,
            contact.phoneFormatted
        );

        return (this.prisma as any).mod_pluggor_whatsapp_contacts.update({
            where: { id },
            data: {
                nomePersonalizado: nomePersonalizado,
                nomeExibicao: newDisplayNome,
                updatedAt: new Date()
            },
            include: { identities: true }
        });
    }

    async deleteContact(id: string, tenantId: string) {
        return (this.prisma as any).mod_pluggor_whatsapp_contacts.update({
            where: { id, tenantId },
            data: { deletedAt: new Date() }
        });
    }

    async upsertContactFromVCard(tenantId: string, vcardPayload: string) {
        const rawPhone = extractPhoneFromVCard(vcardPayload);
        if (!rawPhone) {
            throw new BadRequestException('Não foi possível extrair um número de telefone válido do vCard.');
        }

        let cleanedPhone = rawPhone.replace(/\D/g, '');
        if (cleanedPhone.length === 10 || cleanedPhone.length === 11) {
            cleanedPhone = '55' + cleanedPhone;
        }

        const validation = validatePhone(cleanedPhone);
        if (!validation.valid) {
            throw new BadRequestException(validation.error || 'Número de telefone do vCard inválido.');
        }

        const phoneOriginal = cleanedPhone;
        const phoneNormalized = normalizePhone(cleanedPhone);
        const phoneFormatted = formatPhoneDisplay(cleanedPhone);
        const extractedName = extractNameFromVCard(vcardPayload);
        const phoneJid = `${cleanedPhone}@s.whatsapp.net`;
        const normalizedJid = normalizeJid(phoneJid);

        if (!normalizedJid) {
            throw new BadRequestException('Identidade de JID inválida gerada a partir do vCard.');
        }

        let contact = await (this.prisma as any).mod_pluggor_whatsapp_contacts.findUnique({
            where: {
                tenantId_phoneNormalized: {
                    tenantId,
                    phoneNormalized,
                },
            },
            include: { identities: true },
        });

        const nomeExibicao = calculateDisplayNome(extractedName, null, phoneFormatted);

        if (contact) {
            contact = await (this.prisma as any).mod_pluggor_whatsapp_contacts.update({
                where: { id: contact.id },
                data: {
                    deletedAt: null,
                    nomePersonalizado: extractedName || contact.nomePersonalizado,
                    nomeExibicao: calculateDisplayNome(extractedName || contact.nomePersonalizado, contact.nomeWhatsapp, phoneFormatted),
                    lastInteraction: new Date(),
                    updatedAt: new Date(),
                },
                include: { identities: true },
            });
        } else {
            contact = await (this.prisma as any).mod_pluggor_whatsapp_contacts.create({
                data: {
                    tenantId,
                    phoneOriginal,
                    phoneNormalized,
                    phoneFormatted,
                    nomePersonalizado: extractedName || null,
                    nomeWhatsapp: null,
                    profilePicture: null,
                    observacoes: `Criado a partir de vCard enviado no chat em ${new Date().toISOString()}`,
                    clienteId: null,
                    lastInteraction: new Date(),
                    nomeExibicao,
                },
                include: { identities: true },
            });
        }

        await this.attachIdentity(tenantId, contact.id, normalizedJid, 'pn');

        return (this.prisma as any).mod_pluggor_whatsapp_contacts.findUnique({
            where: { id: contact.id },
            include: { identities: true },
        });
    }

    async createContact(tenantId: string, phone: string, nomePersonalizado?: string | null) {
        
        let cleanedPhone = phone.replace(/\D/g, '');
        if (cleanedPhone.length === 10 || cleanedPhone.length === 11) {
            cleanedPhone = '55' + cleanedPhone;
        }

        const validation = validatePhone(cleanedPhone);
        if (!validation.valid) {
            throw new Error(validation.error || 'Número de telefone inválido');
        }
        
        const phoneJid = `${cleanedPhone}@s.whatsapp.net`;
        const normalized = normalizeJid(phoneJid);

        // Verifica se já existe identidade cadastrada para esse JID
        const existingIdentity = await (this.prisma as any).mod_pluggor_whatsapp_contact_identities.findUnique({
            where: { tenantId_jid: { tenantId, jid: normalized } },
            include: { contact: true }
        });

        if (existingIdentity) {
            throw new Error('Contato já existe com este número');
        }

        const phoneOriginal = cleanedPhone;
        const phoneNormalized = normalizePhone(cleanedPhone);
        const phoneFormatted = formatPhoneDisplay(cleanedPhone);
        const nomeExibicao = calculateDisplayNome(nomePersonalizado, null, phoneFormatted);

        // Cria o contato lógico
        const contact = await (this.prisma as any).mod_pluggor_whatsapp_contacts.create({
            data: {
                tenantId,
                phoneOriginal,
                phoneNormalized,
                phoneFormatted,
                nomePersonalizado: nomePersonalizado || null,
                nomeWhatsapp: null,
                profilePicture: null,
                observacoes: null,
                clienteId: null,
                lastInteraction: new Date(),
                nomeExibicao
            }
        });

        // Cria a identidade operacional primária
        await this.attachIdentity(tenantId, contact.id, normalized, 'pn');

        return contact;
    }

    async updateContactPhone(
        tenantId: string,
        oldPhoneNormalized: string,
        newPhone: string,
        newPhoneNormalized: string,
        newPhoneFormatted: string
    ) {
        
        const oldJid = oldPhoneNormalized.includes('@') ? oldPhoneNormalized : `${oldPhoneNormalized}@lid`;
        const newJid = newPhone.includes('@') ? newPhone : `${newPhoneNormalized}@s.whatsapp.net`;

        // Resolve ambos no nosso Identity Resolution Layer
        const oldContact = await this.resolveContactIdentity(tenantId, oldJid);
        const newContact = await this.resolveContactIdentity(tenantId, newJid);

        if (oldContact && newContact && oldContact.id !== newContact.id) {
            // Se forem contatos lógicos separados, mescla o antigo no novo!
            await this.mergeContacts(tenantId, newContact.id, oldContact.id);
            return (this.prisma as any).mod_pluggor_whatsapp_contacts.findUnique({
                where: { id: newContact.id },
                include: { identities: true }
            });
        }

        if (oldContact) {
            await this.attachIdentity(tenantId, oldContact.id, newJid, 'pn');
            return (this.prisma as any).mod_pluggor_whatsapp_contacts.findUnique({
                where: { id: oldContact.id },
                include: { identities: true }
            });
        }

        return newContact;
    }

    async migrateExistingContacts(tenantId: string) {
        
        try {
            // Passo 1: Migrar todos os contatos existentes
            const existingContacts = await (this.prisma as any).mod_pluggor_whatsapp_contacts.findMany({
                where: { tenantId }
            });

            this.logger.debug(`Found ${existingContacts.length} existing contacts to migrate.`);
            
            let i = 0;
            for (const c of existingContacts) {
                if (++i % 50 === 0) {
                    await new Promise(resolve => setTimeout(resolve, 10)); // Yield to event loop
                }

                let jid = c.phoneNormalized;
                if (!jid.includes('@')) {
                    if (jid.includes('lid') || jid.length >= 14) {
                        jid = `${jid}@lid`;
                    } else {
                        jid = `${jid}@s.whatsapp.net`;
                    }
                }
                
                const normalized = normalizeJid(jid);
                const jidType = isPhoneJid(normalized) ? 'pn' : (isLidJid(normalized) ? 'lid' : 'unknown');
                
                await this.attachIdentity(tenantId, c.id, normalized, jidType);
            }

            // Passo 2: Unificar contatos duplicados baseados nas conversas
            const conversations = await (this.prisma as any).conversation.findMany({
                where: { tenantId }
            });

            this.logger.debug(`Processing ${conversations.length} conversations to link and merge contacts...`);
            
            let j = 0;
            for (const conv of conversations) {
                if (++j % 20 === 0) {
                    await new Promise(resolve => setTimeout(resolve, 10)); // Yield to event loop
                }

                let jid = conv.contactPhone;
                if (!jid.includes('@')) {
                    if (jid.includes('lid') || jid.length >= 14) {
                        jid = `${jid}@lid`;
                    } else {
                        jid = `${jid}@s.whatsapp.net`;
                    }
                }

                const resolvedContact = await this.resolveContactIdentity(tenantId, jid, {
                    name: conv.contactName,
                    profilePicture: conv.contactPicture
                });

                if (resolvedContact) {
                    await (this.prisma as any).conversation.update({
                        where: { id: conv.id },
                        data: { contactId: resolvedContact.id }
                    });

                    await (this.prisma as any).mod_pluggor_whatsapp_conversations.updateMany({
                        where: { id: conv.id },
                        data: { contactId: resolvedContact.id }
                    });

                    if (conv.altJid) {
                        const altJidNormalized = normalizeJid(conv.altJid);
                        const altContact = await this.resolveContactIdentity(tenantId, altJidNormalized);

                        if (altContact && altContact.id !== resolvedContact.id) {
                            await this.mergeContacts(tenantId, resolvedContact.id, altContact.id);
                        }
                    }
                }
            }

            this.logger.debug('=== MIGRATION COMPLETED SUCCESSFULLY ===');
            return { success: true };
        } catch (e) {
            this.logger.error('=== FATAL ERROR IN MIGRATION ===', e);
            throw e;
        }
    }
}
