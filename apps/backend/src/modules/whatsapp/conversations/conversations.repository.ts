import { Injectable } from '@nestjs/common';
import { PrismaService } from '@core/prisma/prisma.service';
import { ContactsService } from '../contacts/contacts.service';
import {
    assertIndividualConversationHasContactId,
    isLidTransportIdentity,
    isTransportIdentity,
    recordIdentityRuntimeWarning,
    recordIdentityShadowValidation,
    recordIdentityTraceEvent,
    recordLegacyIdentityApiUsage,
    toHumanDisplayPhone,
} from '../shared/identity-governance.runtime';
import { IdentityResolutionService } from '../shared/identity/identity-resolution.service';

/** Retorna true se o JID for de um grupo WhatsApp */
const isGroupJid = (jid: string) => jid.includes('@g.us');

const resolveDisplayPhone = (c: any) => {
    const candidate = c.contact?.phoneFormatted || c.contact?.phoneOriginal || c.contact?.phoneNormalized || c.contactPhone;
    if (isTransportIdentity(candidate)) {
        recordIdentityRuntimeWarning({
            code: 'endpoint_returning_lid_as_phone',
            message: 'Conversation DTO candidate contains a transport identity in a phone/display field.',
            scope: 'ConversationsRepository.mapConversation',
            tenantId: c.tenantId,
            featureFlag: 'identity_governance_soft_enforcement',
            metadata: {
                conversationId: c.id,
                candidate,
            },
        });
    }
    return toHumanDisplayPhone(candidate);
};

/** Mapeia um registro Prisma para o shape usado pelo restante do sistema */
function mapConversation(c: any) {
    const altJid = c.altJid || null;
    const isGroup = isGroupJid(altJid || c.contactPhone || '');
    const displayPhone = isGroup ? c.contactPhone : resolveDisplayPhone(c);
    return {
        id: c.id,
        tenant_id: c.tenantId,
        instance_id: c.sessionId,
        session_id: c.sessionId,
        remote_jid: isGroup ? altJid : displayPhone,
        contact_name: c.contactName,
        contact_phone: displayPhone,
        alt_jid: altJid,
        is_group: isGroup,
        conversation_type: isGroup ? 'group' : 'individual',
        profile_picture: c.contactPicture,
        last_message: c.lastMessage,
        last_message_time: c.lastMessageTime,
        unread_count: c.unreadCount,
        status: c.status,
        assigned_staff: c.assignedTo,
        is_pinned: c.isPinned,
        is_muted: c.isMuted,
        is_archived: c.isArchived,
        bot_paused: c.botPaused ?? false,
        created_at: c.createdAt,
        updated_at: c.updatedAt
    };
}

@Injectable()
export class ConversationsRepository {
    constructor(
        private readonly prisma: PrismaService,
        private readonly contactsService: ContactsService,
        private readonly identityResolutionService: IdentityResolutionService
    ) {}

    async findAll(tenantId: string, filters: any = {}) {
        const prismaFilters: any = { tenantId };

        if (filters.status) {
            if (filters.status === 'open') {
                prismaFilters.status = { in: ['open', 'attending', 'waiting'] };
            } else if (filters.status === 'resolved' || filters.status === 'closed') {
                prismaFilters.status = { in: ['resolved', 'closed'] };
            } else {
                prismaFilters.status = filters.status;
            }
        }

        if (filters.assignedTo !== undefined) {
            prismaFilters.assignedTo = filters.assignedTo;
        } else if (filters.assigned_staff !== undefined) {
            prismaFilters.assignedTo = filters.assigned_staff;
        }

        const conversations = await (this.prisma as any).conversation.findMany({
            where: prismaFilters,
            include: { contact: true },
            orderBy: { lastMessageTime: 'desc' }
        });

        return conversations.map(mapConversation);
    }

    async findById(id: string, tenantId: string) {
        const c = await (this.prisma as any).conversation.findFirst({
            where: { id, tenantId },
            include: { contact: true }
        });
        if (!c) return null;
        return mapConversation(c);
    }

    /**
     * Busca conversa pelo JID completo (ex: 5511999999999@s.whatsapp.net ou 120363XXXX@g.us).
     * Para grupos, usa o JID completo (altJid) como chave — nunca colapsa para phone.
     */
    async findByJid(instanceId: string, remoteJid: string, tenantId: string) {
        recordLegacyIdentityApiUsage({
            tenantId,
            scope: 'ConversationsRepository.findByJid',
            legacyApi: 'findByJid',
            replacement: 'findByContactIdentity'
        });
        return this.findByContactIdentity(instanceId, remoteJid, tenantId);
    }

    async findByContactIdentity(instanceId: string, remoteJid: string, tenantId: string) {
        if (this.identityResolutionService.isGroupIdentity(remoteJid)) {
            const c = await (this.prisma as any).conversation.findFirst({
                where: { sessionId: instanceId, altJid: remoteJid, tenantId },
                include: { contact: true }
            });
            if (!c) return null;
            return mapConversation(c);
        }

        const contact = await this.identityResolutionService.resolveContact({
            tenantId,
            identity: remoteJid
        });
        if (!contact?.id) return null;

        const c = await (this.prisma as any).conversation.findFirst({
            where: { sessionId: instanceId, contactId: contact.id, tenantId },
            include: { contact: true }
        });
        if (!c) return null;
        return mapConversation(c);
    }

    async create(tenantId: string, data: any) {
        const rawJid = data.remote_jid || data.altJid || data.contact_phone || data.contactPhone || '';
        const isGroup = data.is_group ?? isGroupJid(rawJid);
        const parsedIdentity = this.identityResolutionService.parse(rawJid);
        let phone = isGroup ? rawJid : (parsedIdentity.userPart || rawJid.replace(/@.*$/, ''));
        const nomeWhatsapp = data.contact_name || data.contactName || '';
        const profilePicture = data.profile_picture || data.profilePicture || data.contactPicture;
        const lastInteraction = data.last_message_time || data.lastMessageTime || new Date();

        let contactId: string | undefined;
        if (!isGroup) {
            const contact = await this.identityResolutionService.resolveContact({
                tenantId,
                identity: rawJid || phone,
                initialData: {
                    name: nomeWhatsapp,
                    profilePicture
                }
            });
            phone = contact?.phoneOriginal || contact?.phoneNormalized || phone;
            contactId = contact?.id || data.contact_id || data.contactId;
        }

        if (!contactId && !isGroup && (data.contact_id || data.contactId)) {
            const contact = await this.contactsService.findOne(data.contact_id || data.contactId, tenantId);
            phone = contact?.phoneOriginal || contact?.phoneNormalized || phone;
            contactId = contact?.id;
        }

        if (!contactId && !isGroup && phone) {
            const contact = await this.identityResolutionService.resolveContact({
                tenantId,
                identity: phone,
                initialData: {
                    name: nomeWhatsapp,
                    profilePicture
                }
            });
            phone = contact?.phoneOriginal || contact?.phoneNormalized || phone;
            contactId = contact?.id;
        }

        if (!isGroup && contactId) {
            await this.contactsService.upsertContact(tenantId, rawJid || phone, {
                nomeWhatsapp,
                profilePicture
            });
        }
        if (!isGroup && isLidTransportIdentity(phone)) {
            recordIdentityRuntimeWarning({
                code: 'lid_persisted_in_phone_semantic_field',
                message: 'Conversation contactPhone is being populated from a LID transport identity.',
                scope: 'ConversationsRepository.create',
                tenantId,
                sessionId: data.instance_id || data.session_id || data.sessionId,
                featureFlag: 'identity_governance_soft_enforcement',
                metadata: {
                    rawJid,
                    phone,
                    contactId,
                },
            });
            recordIdentityShadowValidation({
                code: 'future_conversation_contact_phone_must_not_contain_lid',
                message: 'Future identity constraints would reject LID transport values in conversation contactPhone.',
                scope: 'ConversationsRepository.create',
                tenantId,
                sessionId: data.instance_id || data.session_id || data.sessionId,
                featureFlag: 'identity_constraint_readiness',
                metadata: { rawJid, phone, contactId },
            });
        }

        assertIndividualConversationHasContactId({
            isGroup,
            contactId,
            tenantId,
            sessionId: data.instance_id || data.session_id || data.sessionId,
            scope: 'ConversationsRepository.create'
        });

        const c = await (this.prisma as any).conversation.create({
            data: {
                tenantId,
                sessionId: data.instance_id || data.session_id || data.sessionId,
                contactPhone: phone,
                altJid: isGroup ? rawJid : (data.altJid || null),
                contactName: nomeWhatsapp,
                contactPicture: profilePicture,
                lastMessage: data.last_message || data.lastMessage,
                lastMessageTime: lastInteraction,
                unreadCount: data.unread_count || data.unreadCount || 0,
                status: data.status || 'open',
                assignedTo: data.assigned_staff || data.assignedTo,
                isPinned: data.is_pinned || data.isPinned || false,
                isMuted: data.is_muted || data.isMuted || false,
                isArchived: data.is_archived || data.isArchived || false,
                contactId
            },
            include: { contact: true }
        });
        recordIdentityTraceEvent({
            event: 'persistence_target',
            scope: 'ConversationsRepository.create',
            tenantId,
            sessionId: data.instance_id || data.session_id || data.sessionId,
            metadata: {
                conversationId: c.id,
                contactId: c.contactId,
                contactPhone: c.contactPhone,
                altJid: c.altJid,
                isGroup,
            },
        });

        if (!isGroup && phone) {
            await this.contactsService.upsertContact(tenantId, phone, {
                nomeWhatsapp,
                profilePicture,
                lastInteraction
            });
        }

        return mapConversation(c);
    }

    async update(id: string, tenantId: string, data: any) {
        const prismaData: any = {};
        if (data.status !== undefined) prismaData.status = data.status;
        if (data.assigned_staff !== undefined) prismaData.assignedTo = data.assigned_staff;
        if (data.assignedTo !== undefined) prismaData.assignedTo = data.assignedTo;
        if (data.last_message !== undefined) prismaData.lastMessage = data.last_message;
        if (data.lastMessage !== undefined) prismaData.lastMessage = data.lastMessage;
        if (data.last_message_time !== undefined) prismaData.lastMessageTime = data.last_message_time;
        if (data.lastMessageTime !== undefined) prismaData.lastMessageTime = data.lastMessageTime;
        if (data.unread_count !== undefined) prismaData.unreadCount = data.unread_count;
        if (data.unreadCount !== undefined) prismaData.unreadCount = data.unreadCount;
        if (data.bot_paused !== undefined) prismaData.botPaused = data.bot_paused;
        if (data.botPaused !== undefined) prismaData.botPaused = data.botPaused;

        const existing = await (this.prisma as any).conversation.findUnique({ where: { id } });
        if (existing && !existing.contactId && !isGroupJid(existing.altJid || '')) {
            const contact = await this.contactsService.resolveContactIdentity(tenantId, existing.contactPhone);
            if (contact) prismaData.contactId = contact.id;
        }

        const c = await (this.prisma as any).conversation.update({
            where: { id },
            data: prismaData,
            include: { contact: true }
        });

        const altJidUpdated = c.altJid || '';
        if (!isGroupJid(altJidUpdated)) {
            const lastInteraction = data.last_message_time || data.lastMessageTime || c.lastMessageTime || null;
            await this.contactsService.upsertContact(tenantId, c.contactPhone, { lastInteraction });
        }

        return mapConversation(c);
    }
}
