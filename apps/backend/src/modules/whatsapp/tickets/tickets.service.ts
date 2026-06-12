import { Injectable, Logger, Inject, forwardRef, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { WhatsappTicketRepository } from './tickets.repository';
import { PrismaService } from '@core/prisma/prisma.service';
import { ContactsService, normalizePhone } from '../contacts/contacts.service';
import { NotificationEventBus } from '../../../notifications/event-bus';
import { WhatsappService } from '../whatsapp.service';
import { WhatsappGateway } from '../shared/gateways/whatsapp.gateway';
import { normalizeJid } from '../shared/normalize.util';
import {
    assertIndividualConversationHasContactId,
    isLidTransportIdentity,
    recordIdentityRuntimeWarning,
    recordIdentityShadowValidation,
    toHumanDisplayPhone,
} from '../shared/identity-governance.runtime';

@Injectable()
export class WhatsappTicketService {
    private readonly logger = new Logger(WhatsappTicketService.name);

    constructor(
        private readonly ticketRepository: WhatsappTicketRepository,
        private readonly prisma: PrismaService,
        private readonly contactsService: ContactsService,
        @Inject(forwardRef(() => WhatsappService))
        private readonly whatsappService: WhatsappService,
        private readonly whatsappGateway: WhatsappGateway,
        private readonly notificationEventBus: NotificationEventBus,
    ) {}

    private mapConversationGroupMetadata(conversation: any) {
        const altJid = conversation?.altJid || null;
        const isGroup = Boolean(conversation?.isGroup ?? conversation?.is_group ?? altJid?.endsWith('@g.us'));

        return {
            altJid,
            alt_jid: altJid,
            isGroup,
            is_group: isGroup
        };
    }

    private mapWhatsappContact(contact: any) {
        if (!contact) return null;
        const phoneOriginal = this.toDisplayPhone(contact.phoneOriginal);
        const phoneNormalized = this.toDisplayPhone(contact.phoneNormalized);
        const phoneFormatted = this.toDisplayPhone(contact.phoneFormatted);

        return {
            id: contact.id,
            nome_exibicao: contact.nomeExibicao,
            phone: phoneOriginal,
            phone_normalized: phoneNormalized,
            phone_formatted: phoneFormatted,
            profile_picture: contact.profilePicture,
            profile_picture_source_identity: contact.profilePictureSourceIdentity,
            profile_picture_source_capability: contact.profilePictureSourceCapability,
            profile_picture_updated_at: contact.profilePictureUpdatedAt,
            observacoes: contact.observacoes,
            cliente_id: contact.clienteId,
            last_interaction: contact.lastInteraction
        };
    }

    private toDisplayPhone(value?: string | null) {
        return toHumanDisplayPhone(value);
    }

    private getTicketLogicalContactId(ticket: any, conversation?: any): string | null {
        return ticket?.contactId || ticket?.conversation?.contactId || conversation?.contactId || null;
    }

    private async findWhatsappContactById(tenantId: string, contactId?: string | null) {
        if (!contactId) return null;

        return (this.prisma as any).mod_pluggor_whatsapp_contacts.findFirst({
            where: {
                id: contactId,
                tenantId,
                deletedAt: null
            },
            include: { identities: true }
        });
    }

    private async findWhatsappContactsByIds(tenantId: string, contactIds: string[]) {
        const uniqueContactIds = [...new Set(contactIds.filter(Boolean))];
        if (uniqueContactIds.length === 0) return [];

        return (this.prisma as any).mod_pluggor_whatsapp_contacts.findMany({
            where: {
                tenantId,
                deletedAt: null,
                id: { in: uniqueContactIds }
            },
            include: { identities: true }
        });
    }

    private async findLegacyContactsByPhones(tenantId: string, contactPhones: string[]) {
        const uniqueContactPhones = [...new Set(contactPhones.filter(Boolean))];
        if (uniqueContactPhones.length === 0) return [];
        recordIdentityRuntimeWarning({
            code: 'lookup_relational_by_display_phone',
            message: 'Legacy ticket hydration is still performing contact lookup by phone/displayPhone.',
            scope: 'WhatsappTicketService.findLegacyContactsByPhones',
            tenantId,
            featureFlag: 'identity_governance_soft_enforcement',
            metadata: {
                candidateCount: uniqueContactPhones.length,
                containsLid: uniqueContactPhones.some((phone) => isLidTransportIdentity(phone)),
            },
        });

        const normalizedPhones = uniqueContactPhones.map(phone => normalizePhone(phone)).filter(Boolean);

        return (this.prisma as any).mod_pluggor_whatsapp_contacts.findMany({
            where: {
                tenantId,
                deletedAt: null,
                OR: [
                    { phoneNormalized: { in: normalizedPhones } },
                    {
                        identities: {
                            some: {
                                jid: {
                                    in: uniqueContactPhones.flatMap(phone => {
                                        const clean = phone.split('@')[0];
                                        return [
                                            phone,
                                            clean,
                                            `${clean}@s.whatsapp.net`,
                                            `${clean}@lid`
                                        ];
                                    })
                                }
                            }
                        }
                    }
                ]
            },
            include: { identities: true }
        });
    }

    private findLegacyContactForPhone(contacts: any[], contactPhone?: string | null) {
        const ticketPhone = contactPhone || '';
        const normalized = ticketPhone ? normalizePhone(ticketPhone) : '';

        return contacts.find((contact: any) => {
            if (contact.phoneNormalized === normalized) return true;
            if (contact.phoneOriginal === normalized) return true;
            if (contact.identities && contact.identities.length > 0) {
                return contact.identities.some((identity: any) => {
                    const idJid = identity.jid || '';
                    const idClean = idJid.split('@')[0];
                    return (
                        idJid === ticketPhone ||
                        idClean === normalized ||
                        idJid === `${normalized}@s.whatsapp.net` ||
                        idJid === `${normalized}@lid`
                    );
                });
            }
            return false;
        }) || null;
    }

    private getGroupParticipantJid(message: any, legacyMessage?: any) {
        const rawJid = legacyMessage?.participant || legacyMessage?.senderJid || message?.fromPhone || null;
        if (!rawJid || rawJid === message?.toPhone || String(rawJid).endsWith('@g.us')) return null;

        const normalized = normalizeJid(rawJid);
        return normalized && !normalized.endsWith('@g.us') ? normalized : null;
    }

    async notifyTicketUpdate(tenantId: string, ticket: any) {
        try {
            const conversation = await this.prisma.conversation.findUnique({
                where: { id: ticket.conversationId }
            });
            const sessionId = conversation?.sessionId || '';
            const groupMetadata = this.mapConversationGroupMetadata(conversation);

            const contactId = this.getTicketLogicalContactId(ticket, conversation);
            const contact = contactId
                ? await this.findWhatsappContactById(tenantId, contactId)
                : this.findLegacyContactForPhone(
                    await this.findLegacyContactsByPhones(tenantId, [ticket.contactPhone]),
                    ticket.contactPhone
                );

            const mappedContact = this.mapWhatsappContact(contact);

            const mappedTicket = {
                id: ticket.id,
                contact_name: mappedContact?.nome_exibicao || ticket.conversation?.contactName || ticket.contactName,
                contact_phone: mappedContact?.phone_formatted || mappedContact?.phone || this.toDisplayPhone(ticket.contactPhone),
                unreadCount: ticket.unreadCount,
                last_message: ticket.lastMessagePreview,
                last_message_time: ticket.lastInteractionAt,
                bot_paused: !ticket.botActive,
                assigned_staff: ticket.assignedUserId,
                assigned_name: ticket.assignedUserName,
                status: ticket.status,
                ticket_number: ticket.ticketNumber,
                conversation_id: ticket.conversationId,
                session_id: sessionId,
                department_id: ticket.departmentId,
                profile_picture: groupMetadata.isGroup 
                    ? (conversation?.contactPicture || null) 
                    : (mappedContact?.profile_picture || null),
                is_group: groupMetadata.isGroup,
                isGroup: groupMetadata.isGroup,
                alt_jid: groupMetadata.altJid,
                altJid: groupMetadata.altJid,
                _ticket: {
                    ...ticket,
                    contact: mappedContact,
                    conversation: conversation
                        ? {
                            ...conversation,
                            ...groupMetadata
                        }
                        : ticket.conversation
                }
            };

            this.whatsappGateway.notifyConversationUpdate(tenantId, mappedTicket);
        } catch (err: any) {
            this.logger.error(`Error notifying ticket update: ${err.message}`);
        }
    }

    async notifyNewMessage(tenantId: string, message: any) {
        try {
            // Busca altJid da conversa para detectar grupos (JID de grupo termina em @g.us)
            let isGroup = message.isGroup ?? message.is_group ?? false;
            if (!isGroup && message.conversationId) {
                try {
                    const conv = await this.prisma.conversation.findUnique({
                        where: { id: message.conversationId },
                        select: { altJid: true }
                    });
                    if (conv?.altJid) {
                        isGroup = conv.altJid.endsWith('@g.us');
                    }
                } catch (_) { /* ignora erro de lookup */ }
            }

            const mappedMsg = {
                id: message.id,
                externalMessageId: message.externalMessageId,
                content: message.editedContent || message.content,
                direction: message.direction,
                is_from_me: message.direction === 'out',
                created_at: message.timestamp || message.createdAt,
                media_url: message.mediaUrl,
                media_mime_type: message.mediaMimeType,
                media_filename: message.mediaFilename,
                status: message.status,
                type: message.type,
                is_edited: !!message.editedContent,
                is_deleted: !!message.deleted,
                ticketId: message.ticketId,
                conversationId: message.conversationId,
                isGroup,
                is_group: isGroup,
                participant_jid: isGroup && message.direction !== 'out' ? normalizeJid(message.fromPhone || '') : null,
                quoted_message_id: message.quotedMessageId || null,
                quoted_content: message.quotedContent || null,
                quoted_type: message.quotedType || null,
                quoted_sender: message.quotedSender || null
            };

            if (mappedMsg.participant_jid) {
                const identity = await (this.prisma as any).mod_pluggor_whatsapp_contact_identities.findUnique({
                    where: { tenantId_jid: { tenantId, jid: mappedMsg.participant_jid } },
                    include: { contact: true }
                });
                const participantContact = this.mapWhatsappContact(identity?.contact);
                Object.assign(mappedMsg, {
                    participant_name: participantContact?.nome_exibicao || normalizePhone(mappedMsg.participant_jid),
                    participant_profile_picture: participantContact?.profile_picture || null,
                    participant_contact: participantContact
                });
            }
            this.whatsappGateway.notifyNewMessage(tenantId, mappedMsg);
        } catch (err: any) {
            this.logger.error(`Error notifying new message: ${err.message}`);
        }
    }

    async resolveTicketForIncomingMessage(tenantId: string, conversationId: string, contactPhone: string, contactName: string, externalMessageId: string) {
        const isGroup = contactPhone.endsWith('@g.us');
        if (!isGroup && isLidTransportIdentity(contactPhone)) {
            recordIdentityRuntimeWarning({
                code: 'lid_persisted_in_phone_semantic_field',
                message: 'Ticket contactPhone is being populated from a LID transport identity.',
                scope: 'WhatsappTicketService.resolveTicketForIncomingMessage',
                tenantId,
                featureFlag: 'identity_governance_soft_enforcement',
                metadata: {
                    conversationId,
                    externalMessageId,
                    contactPhone,
                },
            });
            recordIdentityShadowValidation({
                code: 'future_ticket_contact_phone_must_not_contain_lid',
                message: 'Future identity constraints would reject LID transport values in ticket contactPhone.',
                scope: 'WhatsappTicketService.resolveTicketForIncomingMessage',
                tenantId,
                featureFlag: 'identity_constraint_readiness',
                metadata: { conversationId, externalMessageId },
            });
        }

        let resolvedContact: any = null;

        if (!isGroup) {
            // Upsert contact first
            resolvedContact = await this.contactsService.upsertContact(tenantId, contactPhone, {
                nomeWhatsapp: contactName || null,
                lastInteraction: new Date()
            });
        }

        const conversation = await this.prisma.conversation.findFirst({
            where: { id: conversationId, tenantId },
            select: { contactId: true }
        });
        const ticketContactId = isGroup ? null : (conversation?.contactId || resolvedContact?.id || null);

        assertIndividualConversationHasContactId({
            isGroup,
            contactId: ticketContactId,
            tenantId,
            sessionId: null,
            scope: 'WhatsappTicketService.resolveTicketForIncomingMessage'
        });

        // Find an open ticket for this conversation
        let ticket = await this.prisma.whatsAppTicket.findFirst({
            where: {
                tenantId,
                conversationId,
                status: {
                    in: ['BOT', 'PENDENTE', 'EM_ATENDIMENTO', 'AGUARDANDO_CLIENTE', 'AGUARDANDO_SETOR']
                }
            },
            orderBy: { createdAt: 'desc' }
        });

        if (ticket) {
            return ticket;
        }

        // If no open ticket, look for the last resolved ticket to see if we can reopen it
        const lastResolvedTicket = await this.prisma.whatsAppTicket.findFirst({
            where: {
                tenantId,
                conversationId,
                status: 'FINALIZADO'
            },
            orderBy: { resolvedAt: 'desc' }
        });

        const settings = await this.prisma.whatsAppTicketSetting.findUnique({
            where: { tenantId }
        });

        const autoReopenEnabled = settings?.autoReopenEnabled ?? true;
        const autoReopenWindowMinutes = settings?.autoReopenWindowMinutes ?? 1440;

        if (lastResolvedTicket && autoReopenEnabled && lastResolvedTicket.resolvedAt) {
            const now = new Date();
            const diffMinutes = (now.getTime() - lastResolvedTicket.resolvedAt.getTime()) / 60000;

            if (diffMinutes <= autoReopenWindowMinutes) {
                // Reopen the ticket
                ticket = await this.prisma.whatsAppTicket.update({
                    where: { id: lastResolvedTicket.id },
                    data: {
                        status: 'PENDENTE',
                        reopened: true,
                        contactId: lastResolvedTicket.contactId || ticketContactId,
                        lastInteractionAt: new Date()
                    }
                });

                await this.prisma.whatsAppTicketEvent.create({
                    data: {
                        tenantId,
                        ticketId: ticket.id,
                        eventType: 'ticket.reopened',
                        actorType: 'system',
                        message: 'Ticket reaberto automaticamente'
                    }
                });

                // Notifica domínio de notificações
                this.notificationEventBus.publish({
                    tenantId,
                    type: 'ticket.created.v1',
                    payload: {
                        ticketId: ticket.id,
                        conversationId: ticket.conversationId,
                        createdBy: 'system',
                        reopened: true
                    }
                }).catch(err => this.logger.error(`[NotificationDomain] Failed to publish ticket.created.v1 (reopened): ${err.message}`));

                await this.notifyTicketUpdate(tenantId, ticket);
                return ticket;
            }
        }

        // Create a new ticket
        const ticketCode = await this.generateTicketCode(tenantId);
        ticket = await this.prisma.whatsAppTicket.create({
            data: {
                tenantId,
                conversationId,
                contactId: ticketContactId,
                contactPhone,
                contactName,
                ticketCode,
                status: 'PENDENTE',
                previousTicketId: lastResolvedTicket ? lastResolvedTicket.id : null,
                lastInteractionAt: new Date()
            }
        });

        await this.prisma.whatsAppTicketEvent.create({
            data: {
                tenantId,
                ticketId: ticket.id,
                eventType: 'ticket.created',
                actorType: 'system',
                message: 'Ticket criado'
            }
        });

        // Notifica domínio de notificações
        this.notificationEventBus.publish({
            tenantId,
            type: 'ticket.created.v1',
            payload: {
                ticketId: ticket.id,
                conversationId: ticket.conversationId,
                createdBy: 'system'
            }
        }).catch(err => this.logger.error(`[NotificationDomain] Failed to publish ticket.created.v1: ${err.message}`));

        await this.notifyTicketUpdate(tenantId, ticket);
        return ticket;
    }

    async assignTicket(tenantId: string, ticketId: string, targetUserId: string, currentUserName: string, queueId?: string) {
        const ticket = await this.prisma.whatsAppTicket.findFirst({
            where: { id: ticketId, tenantId }
        });

        if (!ticket) throw new Error('Ticket not found');
        
        let targetUserName = currentUserName;
        if (targetUserId) {
            const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
            if (user) targetUserName = user.name || user.email;
        }

        const dataToUpdate: any = {
            assignedUserId: targetUserId || null,
            assignedUserName: targetUserId ? targetUserName : null,
            assignedAt: new Date(),
            status: ticket.status === 'PENDENTE' ? 'EM_ATENDIMENTO' : ticket.status,
            unreadCount: 0
        };

        if (queueId !== undefined) {
            dataToUpdate.departmentId = queueId;
        }

        const updated = await this.prisma.whatsAppTicket.update({
            where: { id: ticketId },
            data: dataToUpdate
        });

        const eventMsg = queueId 
            ? `Ticket transferido para fila/setor por ${currentUserName}` 
            : `Ticket assumido por ${targetUserName}`;

        await this.prisma.whatsAppTicketEvent.create({
            data: {
                tenantId,
                ticketId,
                eventType: 'ticket.assigned',
                actorType: 'user',
                actorUserId: targetUserId,
                actorName: currentUserName,
                message: eventMsg
            }
        });

        // Notifica domínio de notificações
        if (targetUserId) {
            this.notificationEventBus.publish({
                tenantId,
                type: 'ticket.assigned.v1',
                payload: {
                    ticketId,
                    assignedUserId: targetUserId,
                    assignedBy: currentUserName
                }
            }).catch(err => this.logger.error(`[NotificationDomain] Failed to publish ticket.assigned.v1: ${err.message}`));
        }

        await this.notifyTicketUpdate(tenantId, updated);
        return updated;
    }

    async closeTicket(tenantId: string, ticketId: string, userId: string, userName: string) {
        const ticket = await this.prisma.whatsAppTicket.findFirst({
            where: { id: ticketId, tenantId }
        });

        if (!ticket) throw new Error('Ticket not found');

        const updated = await this.prisma.whatsAppTicket.update({
            where: { id: ticketId },
            data: {
                status: 'FINALIZADO',
                resolvedAt: new Date()
            }
        });

        await this.prisma.whatsAppTicketEvent.create({
            data: {
                tenantId,
                ticketId,
                eventType: 'ticket.closed',
                actorType: 'user',
                actorUserId: userId,
                actorName: userName,
                message: `Ticket encerrado por ${userName}`
            }
        });

        // Notifica domínio de notificações
        this.notificationEventBus.publish({
            tenantId,
            type: 'ticket.resolved.v1',
            payload: {
                ticketId,
                userId,
                resolvedBy: userName
            }
        }).catch(err => this.logger.error(`[NotificationDomain] Failed to publish ticket.resolved.v1: ${err.message}`));

        // Close conversation as well for backward compatibility
        await this.prisma.conversation.update({
            where: { id: ticket.conversationId },
            data: { status: 'closed' }
        });

        await this.notifyTicketUpdate(tenantId, updated);
        return updated;
    }

    async returnToPending(tenantId: string, ticketId: string) {
        const ticket = await this.prisma.whatsAppTicket.findFirst({
            where: { id: ticketId, tenantId }
        });

        if (!ticket) throw new Error('Ticket not found');

        // Se já for PENDENTE, não fazer nada
        if (ticket.status === 'PENDENTE' || ticket.status === 'BOT') {
            return ticket;
        }

        const updated = await this.prisma.whatsAppTicket.update({
            where: { id: ticketId },
            data: {
                status: 'PENDENTE',
                assignedUserId: null,
                assignedUserName: null,
                assignedAt: null,
                lastInteractionAt: new Date()
            }
        });

        await this.prisma.whatsAppTicketEvent.create({
            data: {
                tenantId,
                ticketId,
                eventType: 'ticket.returned_to_pending',
                actorType: 'system',
                message: 'Ticket retornado para fila de pendentes'
            }
        });

        await this.notifyTicketUpdate(tenantId, updated);
        return updated;
    }

    async findAll(tenantId: string, filters: any = {}, userId?: string) {
        try {
            const prismaFilters: any = { tenantId };

            if (filters.tab === 'atendendo') {
                prismaFilters.status = { in: ['EM_ATENDIMENTO', 'AGUARDANDO_CLIENTE'] };
            } else if (filters.tab === 'pendentes') {
                prismaFilters.status = { in: ['PENDENTE', 'BOT', 'AGUARDANDO_SETOR'] };
                prismaFilters.conversation = {
                    is: {
                        OR: [
                            { altJid: null },
                            { altJid: { not: { endsWith: '@g.us' } } },
                        ],
                    },
                };
            } else if (filters.tab === 'resolvidos' || filters.tab === 'finalizados') {
                prismaFilters.status = 'FINALIZADO';
            }

            if (filters.status) {
                prismaFilters.status = filters.status;
            }

            if (filters.subStatus) {
                if (filters.subStatus === 'aguardando_cliente') {
                    prismaFilters.status = 'AGUARDANDO_CLIENTE';
                } else if (filters.subStatus === 'sem_resposta') {
                    prismaFilters.status = { in: ['EM_ATENDIMENTO', 'PENDENTE'] };
                    const tenMinutesAgo = new Date(Date.now() - 10 * 60000);
                    prismaFilters.lastInteractionAt = { lte: tenMinutesAgo };
                } else if (filters.subStatus === 'sla_vencido') {
                    prismaFilters.slaDueAt = { lt: new Date() };
                    prismaFilters.status = { not: 'FINALIZADO' };
                }
            }

            if (filters.queues && filters.queues.length > 0) {
                const queuesArray = typeof filters.queues === 'string' ? filters.queues.split(',') : filters.queues;
                prismaFilters.departmentId = { in: queuesArray };
            }

            if (filters.assignedUserId) {
                prismaFilters.assignedUserId = filters.assignedUserId;
            }

            if (filters.contactPhone) {
                prismaFilters.contactPhone = { contains: filters.contactPhone };
            }

            const tickets = await this.prisma.whatsAppTicket.findMany({
                where: prismaFilters,
                orderBy: { lastInteractionAt: 'desc' },
                include: {
                    tags: true,
                    assignments: true
                }
            });

            const conversationIds = [...new Set(tickets.map((ticket: any) => ticket.conversationId).filter(Boolean))];
            const conversations = conversationIds.length > 0
                ? await this.prisma.conversation.findMany({
                    where: {
                        tenantId,
                        id: { in: conversationIds }
                    }
                })
                : [];
            const conversationById = new Map<string, any>(conversations.map((conversation: any) => [conversation.id, conversation]));

            const logicalContactIds = tickets
                .map((ticket: any) => this.getTicketLogicalContactId(ticket, conversationById.get(ticket.conversationId)))
                .filter(Boolean);
            const contactsByLogicalId = await this.findWhatsappContactsByIds(tenantId, logicalContactIds);
            const contactById = new Map(contactsByLogicalId.map((contact: any) => [contact.id, contact]));

            const legacyContactPhones = tickets
                .filter((ticket: any) => !this.getTicketLogicalContactId(ticket, conversationById.get(ticket.conversationId)))
                .map((ticket: any) => ticket.contactPhone)
                .filter(Boolean);
            const legacyContacts = await this.findLegacyContactsByPhones(tenantId, legacyContactPhones);
            const contacts = [...contactsByLogicalId, ...legacyContacts];
        
            // Disparar busca de foto em background para contatos que não têm foto de perfil salva
            for (const contact of contacts) {
                const displayPhone = this.toDisplayPhone(contact.phoneNormalized || contact.phoneOriginal);
                if (!contact.profilePicture && displayPhone) {
                    this.whatsappService.getProfilePicture(tenantId, displayPhone).catch(() => null);
                }
            }

            // Disparar busca de foto em background para grupos que não têm contactPicture salva
            for (const ticket of tickets) {
                const conversation = conversationById.get(ticket.conversationId) || null;
                const groupMetadata = this.mapConversationGroupMetadata(conversation);
                const sessionId = conversation?.sessionId;
                if (groupMetadata.isGroup && !conversation?.contactPicture && groupMetadata.altJid && sessionId) {
                    this.whatsappService.enqueueAvatarRefresh(groupMetadata.altJid, sessionId, tenantId, null, 'low');
                }
            }

            const readStates = userId
                ? await (this.prisma as any).whatsAppChatUserState.findMany({
                    where: {
                        tenantId,
                        userId,
                        chatId: { in: tickets.map((ticket: any) => ticket.id) }
                    }
                })
                : [];
            const stateByChatId = new Map<string, any>(readStates.map((state: any) => [state.chatId, state]));
            const unreadCountByTicketId = new Map<string, number>();

            if (userId) {
                await Promise.all(tickets.map(async (ticket: any) => {
                    const state = stateByChatId.get(ticket.id);
                    const count = await (this.prisma as any).whatsAppTicketMessage.count({
                        where: {
                            tenantId,
                            ticketId: ticket.id,
                            direction: 'in',
                            ...(state?.lastReadAt ? { timestamp: { gt: state.lastReadAt } } : {})
                        }
                    });
                    unreadCountByTicketId.set(ticket.id, count);
                }));
            }

            // Enrich tickets with contact data (map to snake_case for frontend)
            return tickets.map((ticket: any) => {
                const conversation = conversationById.get(ticket.conversationId) || null;
                const contactId = this.getTicketLogicalContactId(ticket, conversation);
                const contact = contactId
                    ? contactById.get(contactId) || null
                    : this.findLegacyContactForPhone(legacyContacts, ticket.contactPhone);
                const mappedContact = this.mapWhatsappContact(contact);
                const groupMetadata = this.mapConversationGroupMetadata(conversation);
                
                return {
                    ...ticket,
                    unreadCount: userId ? (unreadCountByTicketId.get(ticket.id) || 0) : ticket.unreadCount,
                    ...groupMetadata,
                    conversation: conversation
                        ? {
                            ...conversation,
                            ...groupMetadata
                        }
                        : null,
                    contact: mappedContact,
                    profile_picture: groupMetadata.isGroup 
                        ? (conversation?.contactPicture || null) 
                        : (mappedContact?.profile_picture || null)
                };
            });
        } catch (error: any) {
            throw error;
        }
    }

    async getTimeline(tenantId: string, ticketId: string, userId?: string) {
        const ticket = await this.prisma.whatsAppTicket.findFirst({
            where: { id: ticketId, tenantId },
            include: {
                messages: {
                    orderBy: { timestamp: 'asc' }
                },
                events: {
                    orderBy: { createdAt: 'asc' }
                },
                conversation: true
            }
        });

        if (!ticket) throw new Error('Ticket not found');

        const groupMetadata = this.mapConversationGroupMetadata(ticket.conversation);
        
        // Usar conversationId como chatId para WhatsAppChatUserState
        const chatId = ticket.conversation?.id || ticketId;
        const readState = userId
            ? await (this.prisma as any).whatsAppChatUserState.findUnique({
                where: {
                    tenantId_chatId_userId: {
                        tenantId,
                        chatId,
                        userId
                    }
                }
            })
            : null;
        
        this.logger.log(`[getTimeline] ticketId=${ticketId}, conversationId=${ticket.conversation?.id}, userId=${userId}, chatId=${chatId}, readState=${readState ? 'found' : 'not found'}, lastReadAt=${readState?.lastReadAt}, lastReadMessageId=${readState?.lastReadMessageId}`);
        const externalMessageIds = ticket.messages
            .map((message: any) => message.externalMessageId)
            .filter(Boolean);

        const legacyMessages = externalMessageIds.length > 0
            ? await (this.prisma as any).message.findMany({
                where: {
                    tenantId,
                    messageId: { in: externalMessageIds }
                },
                include: {
                    resolvedContact: {
                        include: { identities: true }
                    }
                }
            })
            : [];

        const legacyByExternalId = new Map<string, any>(
            legacyMessages.map((message: any) => [message.messageId, message])
        );

        const participantJids = ticket.messages
            .map((message: any) => this.getGroupParticipantJid(message, legacyByExternalId.get(message.externalMessageId)))
            .filter(Boolean);

        const participantIdentities = participantJids.length > 0
            ? await (this.prisma as any).mod_pluggor_whatsapp_contact_identities.findMany({
                where: {
                    tenantId,
                    jid: { in: [...new Set(participantJids)] }
                },
                include: {
                    contact: {
                        include: { identities: true }
                    }
                }
            })
            : [];

        const contactByParticipantJid = new Map<string, any>(
            participantIdentities.map((identity: any) => [identity.jid, identity.contact])
        );

        // Merge messages and events into a single timeline sorted by date
        const timeline = [
            ...ticket.messages.map((m: any) => {
                const legacyMessage = legacyByExternalId.get(m.externalMessageId);
                const participantJid = groupMetadata.isGroup && m.direction !== 'out'
                    ? this.getGroupParticipantJid(m, legacyMessage)
                    : null;
                const participantContact = participantJid
                    ? (legacyMessage?.resolvedContact || contactByParticipantJid.get(participantJid))
                    : null;
                const mappedParticipant = this.mapWhatsappContact(participantContact);

                return {
                    ...m,
                    timelineType: 'message',
                    date: m.timestamp,
                    isUnreadByCurrentUser: m.direction === 'in' && (!readState?.lastReadAt || m.timestamp > readState.lastReadAt),
                    readState: {
                        lastReadMessageId: readState?.lastReadMessageId || null,
                        lastReadAt: readState?.lastReadAt || null
                    },
                    isGroup: groupMetadata.isGroup,
                    is_group: groupMetadata.isGroup,
                    altJid: groupMetadata.altJid,
                    alt_jid: groupMetadata.altJid,
                    participant_jid: participantJid,
                    participant_name: mappedParticipant?.nome_exibicao || (participantJid ? normalizePhone(participantJid) : null),
                    participant_profile_picture: mappedParticipant?.profile_picture || null,
                    participant_contact: mappedParticipant,
                    reactions: legacyMessage?.reactions || null,
                    quotedMessageId: m.quotedMessageId || legacyMessage?.quotedMessageId || null,
                    quotedContent: m.quotedContent || legacyMessage?.quotedContent || null,
                    quotedType: m.quotedType || legacyMessage?.quotedType || null,
                    quotedSender: m.quotedSender || legacyMessage?.quotedSender || null
                };
            }),
            ...ticket.events.map((e: any) => {
                let adjustedDate = new Date(e.createdAt);
                
                if (e.eventType === 'ticket.created' || e.eventType === 'ticket.reopened') {
                    const triggerMsg = ticket.messages.find((m: any) => {
                        const mTime = new Date(m.timestamp).getTime();
                        const eTime = e.createdAt.getTime();
                        return mTime <= eTime + 5000 && mTime >= eTime - 120000;
                    });
                    
                    if (triggerMsg && triggerMsg.timestamp) {
                        const msgTime = new Date(triggerMsg.timestamp).getTime();
                        adjustedDate = new Date(Math.min(adjustedDate.getTime(), msgTime - 1000));
                    }
                } else if (e.eventType === 'ticket.closed') {
                    const triggerMsg = [...ticket.messages].reverse().find((m: any) => {
                        const mTime = new Date(m.timestamp).getTime();
                        const eTime = e.createdAt.getTime();
                        return mTime <= eTime + 5000 && mTime >= eTime - 120000;
                    });
                    
                    if (triggerMsg && triggerMsg.timestamp) {
                        const msgTime = new Date(triggerMsg.timestamp).getTime();
                        adjustedDate = new Date(Math.max(adjustedDate.getTime(), msgTime + 1000));
                    }
                }

                return { ...e, timelineType: 'event', date: adjustedDate };
            })
        ].sort((a, b) => a.date.getTime() - b.date.getTime());

        return timeline;
    }

    private async generateTicketCode(tenantId: string): Promise<string> {
        // Tentar buscar o próximo sequencial usando aggregate, ou algo seguro.
        // O Prisma autoincrement já preenche o ticketNumber, mas ticketCode não.
        // Para simplificar, o ticketCode será preenchido após a inserção num trigger ou gerado como fallback.
        // Aqui usaremos um prefixo randômico ou um número sequencial caso dê.
        // Como o ID autoincrement é inserido pelo banco, vamos colocar um code temporário e atualizar se necessário.
        return `#TKT-${Date.now().toString().slice(-6)}`;
    }

    async createManualTicket(
        tenantId: string,
        sessionId: string,
        contactPhone: string,
        contactName: string,
        userId: string,
        userName: string,
        departmentId?: string | null
    ) {
        // Upsert contact first
        const contact = await this.contactsService.upsertContact(tenantId, contactPhone, {
            nomeWhatsapp: contactName || null,
            lastInteraction: new Date()
        });

        assertIndividualConversationHasContactId({
            isGroup: false,
            contactId: contact?.id,
            tenantId,
            sessionId,
            scope: 'WhatsappTicketService.createManualTicket'
        });

        if (!contact?.id) {
            throw new Error('Manual ticket creation requires a resolved contact identity');
        }

        // Find or create conversation
        let conversation = await this.prisma.conversation.findFirst({
            where: {
                tenantId,
                sessionId,
                contactId: contact.id
            }
        });

        if (!conversation) {
            conversation = await this.prisma.conversation.create({
                data: {
                    tenantId,
                    sessionId,
                    contactId: contact.id,
                    contactPhone: contactPhone,
                    contactName: contactName,
                    status: 'open',
                    lastMessage: '',
                    lastMessageTime: new Date(),
                    unreadCount: 0
                }
            });
        }

        // Create ticket
        const ticketCode = await this.generateTicketCode(tenantId);
        const ticket = await this.prisma.whatsAppTicket.create({
            data: {
                tenantId,
                conversationId: conversation.id,
                contactId: contact.id,
                contactPhone,
                contactName,
                ticketCode,
                status: 'EM_ATENDIMENTO',
                assignedUserId: userId,
                assignedUserName: userName,
                assignedAt: new Date(),
                lastInteractionAt: new Date(),
                departmentId: departmentId || null
            }
        });

        await this.prisma.whatsAppTicketEvent.create({
            data: {
                tenantId,
                ticketId: ticket.id,
                eventType: 'ticket.created',
                actorType: 'user',
                actorUserId: userId,
                actorName: userName,
                message: 'Ticket criado manualmente'
            }
        });

        // Notifica domínio de notificações
        this.notificationEventBus.publish({
            tenantId,
            type: 'ticket.created.v1',
            payload: {
                ticketId: ticket.id,
                conversationId: ticket.conversationId,
                createdBy: userId,
                manual: true
            }
        }).catch(err => this.logger.error(`[NotificationDomain] Failed to publish ticket.created.v1 (manual): ${err.message}`));

        // Se já nasceu atribuído, notifica atribuição também
        if (ticket.assignedUserId) {
            this.notificationEventBus.publish({
                tenantId,
                type: 'ticket.assigned.v1',
                payload: {
                    ticketId: ticket.id,
                    assignedUserId: ticket.assignedUserId,
                    assignedBy: userName
                }
            }).catch(err => this.logger.error(`[NotificationDomain] Failed to publish ticket.assigned.v1 (manual creation): ${err.message}`));
        }

        await this.notifyTicketUpdate(tenantId, ticket);
        return ticket;
    }

    async reactToMessage(
        tenantId: string,
        ticketId: string,
        messageId: string,
        emoji: string | null
    ) {
        // 1. Find the ticket message to get the external ID
        const ticketMsg = await this.prisma.whatsAppTicketMessage.findFirst({
            where: {
                tenantId,
                ticketId,
                OR: [
                    { id: messageId },
                    { externalMessageId: messageId }
                ]
            }
        });

        if (!ticketMsg) {
            throw new Error('Ticket message not found');
        }

        // 2. Find the legacy message to get originalJid, isFromMe, participant
        const legacyMsg = await this.prisma.message.findFirst({
            where: { messageId: ticketMsg.externalMessageId, tenantId }
        });

        if (!legacyMsg) {
            throw new Error('Associated legacy message not found');
        }

        // 3. Resolve JID with fallback if missing
        let originalJid = legacyMsg.originalJid;
        if (!originalJid) {
            const ticket = await this.prisma.whatsAppTicket.findFirst({
                where: { id: ticketId, tenantId },
                include: { conversation: true }
            });
            if (ticket) {
                const target = ticket.conversation?.altJid || ticket.contactPhone;
                if (target) {
                    originalJid = target.includes('@') ? target : `${target}@s.whatsapp.net`;
                }
            }
        }

        if (!originalJid) {
            throw new Error('Cannot react: originalJid is missing in the message database and fallback resolution failed');
        }

        if (!legacyMsg.messageId) {
            throw new Error('Cannot react: messageId is missing in the message database');
        }

        // For group chats, if the message is NOT from me, participant is mandatory
        const isGroup = originalJid.endsWith('@g.us');
        if (isGroup && !legacyMsg.isFromMe && !legacyMsg.participant) {
            throw new Error('Cannot react: participant is required for incoming group messages but was missing');
        }

        // 4. Reconstruct msgKey
        const key: any = {
            remoteJid: originalJid,
            fromMe: legacyMsg.isFromMe,
            id: legacyMsg.messageId
        };

        if (legacyMsg.participant) {
            key.participant = legacyMsg.participant;
        }

        // 5. Send reaction via whatsappService
        if (!ticketMsg.sessionId) {
            throw new Error('Conversation session not found for this message');
        }

        return this.whatsappService.sendMessage(
            ticketMsg.sessionId,
            originalJid,
            '', // text is empty for reactions
            {
                react: {
                    text: emoji || '', // empty string removes reaction in Baileys
                    key
                }
            }
        );
    }

    async getSyncState(tenantId: string, afterSequence: number | null): Promise<{
        mode: 'PATCHES' | 'SNAPSHOT';
        patches?: any[];
        snapshotChunks?: any[][];
        totalTickets?: number;
    }> {
        const RETENTION_DAYS = 15;
        const CHUNK_SIZE = 500;

        if (afterSequence !== null) {
            // Verificar se a sequência ainda está dentro da janela de retenção
            const oldestRetained = await (this.prisma as any).whatsAppChatLedger.findFirst({
                where: { tenantId },
                orderBy: { id: 'asc' },
                select: { id: true, createdAt: true }
            });

            const cutoffDate = new Date();
            cutoffDate.setDate(cutoffDate.getDate() - RETENTION_DAYS);

            const sequenceExpired = oldestRetained && 
                Number(oldestRetained.id) > afterSequence;

            if (!sequenceExpired) {
                // Retornar patches incrementais
                const patches = await (this.prisma as any).whatsAppChatLedger.findMany({
                    where: {
                        tenantId,
                        id: { gt: BigInt(afterSequence) }
                    },
                    orderBy: { id: 'asc' },
                    take: 1000
                });

                // Serializar BigInt para string para evitar falha no JSON parser
                const serializedPatches = patches.map((patch: any) => ({
                    ...patch,
                    id: patch.id.toString()
                }));

                return { mode: 'PATCHES', patches: serializedPatches };
            }
        }

        // Fallback: snapshot completo paginado
        const tickets = await this.prisma.whatsAppTicket.findMany({
            where: { tenantId, deletedAt: null },
            select: {
                id: true,
                logicalTime: true,
                updatedAt: true,
                status: true,
                conversation: {
                    select: {
                        isArchived: true,
                        isPinned: true,
                        isMuted: true
                    }
                }
            },
            orderBy: { updatedAt: 'desc' }
        });

        // Mapear tickets para a estrutura esperada pelo frontend
        const mappedTickets = tickets.map((t: any) => ({
            ticketId: t.id,
            logicalTime: t.logicalTime,
            updatedAt: t.updatedAt.toISOString(),
            state: {
                isArchived: t.conversation?.isArchived ?? false,
                isPinned: t.conversation?.isPinned ?? false,
                mutedUntil: null,
                unreadCount: 0
            }
        }));

        // Paginar em chunks de 500
        const chunks: any[][] = [];
        for (let i = 0; i < mappedTickets.length; i += CHUNK_SIZE) {
            chunks.push(mappedTickets.slice(i, i + CHUNK_SIZE));
        }

        return {
            mode: 'SNAPSHOT',
            snapshotChunks: chunks,
            totalTickets: mappedTickets.length
        };
    }

    async modifyTicketChat(
        tenantId: string,
        ticketId: string,
        operation: 'archive' | 'pin' | 'mute' | 'markRead',
        value: any,
        userId: string,
        userName: string
    ) {
        // 1. Buscar ticket atual
        const ticket = await this.prisma.whatsAppTicket.findFirst({
            where: { id: ticketId, tenantId, deletedAt: null },
            include: { conversation: true }
        });
        if (!ticket) throw new NotFoundException('Ticket não encontrado');

        // 2. Verificar idempotência (já está no estado desejado?)
        const alreadyApplied = this.checkIdempotence(ticket, operation, value);
        if (alreadyApplied) {
            return { status: 'OK', message: 'Estado já aplicado', logicalTime: ticket.logicalTime };
        }

        // 3. Criar registro de mutação (PENDING)
        const ledgerEntry = await (this.prisma as any).ticketMutationLedger.create({
            data: {
                ticketId,
                tenantId,
                operation,
                payload: { value },
                status: 'PENDING'
            }
        });

        // 4. Executar no WhatsApp (com timeout de 15s)
        let jid = ticket.conversation?.altJid || ticket.contactPhone;
        if (jid && !jid.includes('@')) {
            jid = `${jid}@s.whatsapp.net`;
        }
        jid = normalizeJid(jid);

        const sessionId = ticket.conversation?.sessionId;

        try {
            if (!sessionId) {
                throw new Error('Sessão WhatsApp não associada à conversa');
            }
            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('TIMEOUT')), 15_000)
            );
            const modifyPromise = this.executeBaileysModify(sessionId, jid, operation, value, ticket);
            await Promise.race([modifyPromise, timeoutPromise]);
        } catch (error: any) {
            const isAppStateError = error.message?.includes('myAppStateKey') || 
                                     error.message?.includes('AppStateSyncKey') || 
                                     error.message?.includes('not present');
            
            if (isAppStateError) {
                console.warn(`[AppState Warning] Sincronização remota falhou devido a chaves de estado ausentes no Baileys, mas prosseguindo com alteração local: ${error.message}`);
                await (this.prisma as any).ticketMutationLedger.update({
                    where: { id: ledgerEntry.id },
                    data: {
                        status: 'SYNCED',
                        failureReason: 'REMOTE_APPSTATE_KEY_MISSING_LOCAL_APPLIED',
                        lastRetryAt: new Date()
                    }
                });
            } else {
                // Atualizar Ledger para FAILED
                await (this.prisma as any).ticketMutationLedger.update({
                    where: { id: ledgerEntry.id },
                    data: {
                        status: 'FAILED',
                        failureReason: error.message === 'TIMEOUT' ? 'TIMEOUT' : 'WHATSAPP_REJECTED',
                        retryCount: 0,
                        lastRetryAt: new Date()
                    }
                });
                throw new BadRequestException(`Falha na sincronização com WhatsApp: ${error.message}`);
            }
        }

        // 5. Executar UPDATE com OCC
        const currentLogicalTime = ticket.logicalTime;
        const conversationUpdates = this.buildConversationUpdateFields(operation, value);
        const ticketUpdates = this.buildTicketUpdateFields(operation, value);

        try {
            await this.prisma.$transaction(async (tx) => {
                if (Object.keys(conversationUpdates).length > 0 && ticket.conversationId) {
                    await tx.conversation.update({
                        where: { id: ticket.conversationId },
                        data: conversationUpdates
                    });
                }

                const result = await tx.whatsAppTicket.updateMany({
                    where: {
                        id: ticketId,
                        tenantId,
                        logicalTime: currentLogicalTime,
                        deletedAt: null
                    },
                    data: {
                        logicalTime: { increment: 1 },
                        lastSyncSource: 'LOCAL_ACTION',
                        updatedAt: new Date(),
                        ...ticketUpdates
                    }
                });

                if (result.count !== 1) {
                    throw new ConflictException('Conflito de versão — o ticket foi modificado por outro operador');
                }
            });
        } catch (error: any) {
            if (error instanceof ConflictException) {
                await (this.prisma as any).ticketMutationLedger.update({
                    where: { id: ledgerEntry.id },
                    data: { status: 'FAILED', failureReason: 'DB_WRITE_ERROR' }
                });
            }
            throw error;
        }

        // 6. Atualizar Ledger para SYNCED
        await (this.prisma as any).ticketMutationLedger.update({
            where: { id: ledgerEntry.id },
            data: { status: 'SYNCED', completedAt: new Date() }
        });

        // 7. Emitir CHAT_UPDATED via WebSocket
        const newLogicalTime = currentLogicalTime + 1;
        const changes = this.buildChatUpdatedChanges(operation, value);
        this.whatsappGateway.notifyChatUpdated(tenantId, {
            ticketId,
            logicalTime: newLogicalTime,
            updatedAt: new Date().toISOString(),
            lastSyncSource: 'LOCAL_ACTION',
            changes
        });

        return {
            status: 'OK',
            ticketId,
            operation,
            logicalTime: newLogicalTime
        };
    }

    private checkIdempotence(ticket: any, operation: string, value: any): boolean {
        const conversation = ticket.conversation;
        if (!conversation) return false;

        switch (operation) {
            case 'archive':
                return conversation.isArchived === !!value;
            case 'pin':
                return conversation.isPinned === !!value;
            case 'mute':
                const targetMuted = value !== null;
                return conversation.isMuted === targetMuted;
            case 'markRead':
                return ticket.unreadCount === 0 && conversation.unreadCount === 0;
            default:
                return false;
        }
    }

    private buildTicketUpdateFields(operation: string, value: any): Record<string, any> {
        switch (operation) {
            case 'markRead':
                return { unreadCount: 0 };
            default:
                return {};
        }
    }

    private buildConversationUpdateFields(operation: string, value: any): Record<string, any> {
        switch (operation) {
            case 'archive':
                return { isArchived: !!value };
            case 'pin':
                return { isPinned: !!value };
            case 'mute':
                return { isMuted: value !== null };
            case 'markRead':
                return { unreadCount: 0 };
            default:
                return {};
        }
    }

    private buildChatUpdatedChanges(operation: string, value: any) {
        switch (operation) {
            case 'archive':
                return { isArchived: !!value };
            case 'pin':
                return { isPinned: !!value };
            case 'mute':
                return { mutedUntil: value ? Date.now() + (value as number) * 1000 : null };
            case 'markRead':
                return { unreadCount: 0 };
            default:
                return {};
        }
    }

    private async executeBaileysModify(
        sessionId: string,
        jid: string,
        operation: string,
        value: any,
        ticket: any
    ): Promise<void> {
        const sock = await this.whatsappService.getSocketBySessionId(sessionId);
        if (!sock) throw new Error('Sessão WhatsApp não encontrada ou não ativa');

        const lastMsg = await this.prisma.whatsAppTicketMessage.findFirst({
            where: { ticketId: ticket.id, tenantId: ticket.tenantId },
            orderBy: { timestamp: 'desc' },
            select: { externalMessageId: true, timestamp: true, direction: true, fromPhone: true }
        });
        
        let lastMessages: any[] = [];
        if (lastMsg?.externalMessageId) {
            const fromMe = lastMsg.direction === 'out';
            const isGroup = jid.endsWith('@g.us');
            const key: any = {
                remoteJid: jid,
                id: lastMsg.externalMessageId,
                fromMe
            };
            if (isGroup && !fromMe && lastMsg.fromPhone) {
                let participant = lastMsg.fromPhone;
                if (participant && !participant.includes('@')) {
                    participant = `${participant}@s.whatsapp.net`;
                }
                key.participant = normalizeJid(participant);
            }
            lastMessages = [
                {
                    key,
                    message: {},
                    messageTimestamp: Math.floor(new Date(lastMsg.timestamp).getTime() / 1000)
                }
            ];
        }

        switch (operation) {
            case 'archive':
                await sock.chatModify({ archive: !!value, lastMessages }, jid);
                break;
            case 'pin':
                await sock.chatModify({ pin: !!value }, jid);
                break;
            case 'mute':
                await sock.chatModify({
                    mute: value !== null ? Date.now() + (value as number) * 1000 : null
                }, jid);
                break;
            case 'markRead':
                await sock.chatModify({ markRead: !!value, lastMessages }, jid);
                break;
            default:
                throw new Error(`Operação desconhecida: ${operation}`);
        }
    }
}
