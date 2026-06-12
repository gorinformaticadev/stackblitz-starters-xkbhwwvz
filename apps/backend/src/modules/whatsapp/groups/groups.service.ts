import { Injectable, Inject, forwardRef, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '@core/prisma/prisma.service';
import { WhatsappService } from '../whatsapp.service';
import { normalizeJid } from '../shared/normalize.util';

@Injectable()
export class GroupsService {
    // Cache de metadados dos grupos: key = "tenantId:groupJid"
    private metadataCache = new Map<string, { data: any; expiresAt: number }>();

    // Single-flight (Promise Deduplication): key = "tenantId:groupJid"
    private activeMetadataPromises = new Map<string, Promise<any>>();

    constructor(
        private readonly prisma: PrismaService,
        @Inject(forwardRef(() => WhatsappService))
        private readonly whatsappService: WhatsappService
    ) {}

    /**
     * Resolve um ID (que pode ser UUID da conversa ou JID do grupo)
     * retornando o sessionId e o groupJid correspondente.
     */
    private async resolveGroup(tenantId: string, id: string): Promise<{ sessionId: string; groupJid: string }> {
        let groupJid = id;
        let conversation;

        if (id.endsWith('@g.us')) {
            conversation = await this.prisma.conversation.findFirst({
                where: {
                    tenantId,
                    OR: [
                        { altJid: id },
                        { contactPhone: id }
                    ]
                }
            });
        } else {
            conversation = await this.prisma.conversation.findFirst({
                where: { id, tenantId }
            });
            if (conversation) {
                groupJid = conversation.altJid || conversation.contactPhone;
            }
        }

        if (!conversation || !groupJid || !groupJid.endsWith('@g.us')) {
            throw new NotFoundException('Grupo não encontrado ou conversa não associada a um grupo do WhatsApp');
        }

        return {
            sessionId: conversation.sessionId,
            groupJid
        };
    }

    /**
     * Invalida ativamente o cache de metadados de um grupo.
     */
    invalidateCache(tenantId: string, groupJid: string) {
        const cacheKey = `${tenantId}:${groupJid}`;
        this.metadataCache.delete(cacheKey);
    }

    /**
     * Retorna os metadados do grupo com cache de 5 minutos e Promise Deduplication (Single-Flight).
     */
    async getGroupMetadata(tenantId: string, id: string): Promise<any> {
        const { sessionId, groupJid } = await this.resolveGroup(tenantId, id);
        const cacheKey = `${tenantId}:${groupJid}`;

        // 1. Verificar Cache
        const cached = this.metadataCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
            return cached.data;
        }

        // 2. Aplicar Single-Flight (Promise Deduplication)
        let promise = this.activeMetadataPromises.get(cacheKey);
        if (!promise) {
            promise = (async () => {
                try {
                    const session = await this.whatsappService.getSession(sessionId);
                    if (!session || !session.socket) {
                        throw new BadRequestException('Sessão WhatsApp desconectada ou não ativa');
                    }

                    const metadata = await session.socket.groupMetadata(groupJid).catch((err: any) => {
                        throw new BadRequestException(`Erro ao obter metadados do WhatsApp: ${err.message}`);
                    });

                    if (!metadata) {
                        throw new NotFoundException('Metadados não retornados pelo WhatsApp');
                    }

                    // Gravar no Cache (5 minutos)
                    this.metadataCache.set(cacheKey, {
                        data: metadata,
                        expiresAt: Date.now() + 5 * 60 * 1000
                    });

                    return metadata;
                } finally {
                    // Liberação defensiva do single-flight
                    this.activeMetadataPromises.delete(cacheKey);
                }
            })();

            this.activeMetadataPromises.set(cacheKey, promise);
        }

        return promise;
    }

    /**
     * Atualiza os participantes de um grupo (Adicionar, Remover, Promover, Rebaixar)
     */
    async groupParticipantsUpdate(
        tenantId: string,
        id: string,
        action: 'add' | 'remove' | 'promote' | 'demote',
        participants: string[]
    ): Promise<any> {
        const { sessionId, groupJid } = await this.resolveGroup(tenantId, id);
        const session = await this.whatsappService.getSession(sessionId);
        if (!session || !session.socket) {
            throw new BadRequestException('Sessão WhatsApp desconectada ou não ativa');
        }

        const formattedParticipants = participants.map(p => p.includes('@') ? p : `${p}@s.whatsapp.net`);

        try {
            const result = await session.socket.groupParticipantsUpdate(
                groupJid,
                formattedParticipants,
                action
            );

            // Invalidação ativa pós-operação interna
            this.invalidateCache(tenantId, groupJid);

            return result;
        } catch (err: any) {
            throw new BadRequestException(`Falha ao alterar participantes do grupo: ${err.message}`);
        }
    }

    /**
     * Atualiza configurações do grupo (Assunto, Descrição, Permissões de envio/edição, Sair do grupo)
     */
    async groupSettingUpdate(
        tenantId: string,
        id: string,
        setting: 'subject' | 'description' | 'announce' | 'restrict' | 'leave',
        value: any
    ): Promise<any> {
        const { sessionId, groupJid } = await this.resolveGroup(tenantId, id);
        const session = await this.whatsappService.getSession(sessionId);
        if (!session || !session.socket) {
            throw new BadRequestException('Sessão WhatsApp desconectada ou não ativa');
        }

        try {
            let result;
            if (setting === 'subject') {
                if (!value || typeof value !== 'string') {
                    throw new BadRequestException('Nome do grupo (subject) inválido');
                }
                result = await session.socket.groupUpdateSubject(groupJid, value);
            } else if (setting === 'description') {
                result = await session.socket.groupUpdateDescription(groupJid, value || '');
            } else if (setting === 'announce') {
                // value: true (somente admins enviam mensagens) | false (todos os membros enviam)
                result = await session.socket.groupSettingUpdate(
                    groupJid,
                    value ? 'announcement' : 'not_announcement'
                );
            } else if (setting === 'restrict') {
                // value: true (somente admins alteram configurações) | false (todos os membros alteram)
                result = await session.socket.groupSettingUpdate(
                    groupJid,
                    value ? 'locked' : 'unlocked'
                );
            } else if (setting === 'leave') {
                result = await session.socket.groupLeave(groupJid);
            } else {
                throw new BadRequestException(`Configuração desconhecida: ${setting}`);
            }

            // Invalidação ativa pós-operação interna
            this.invalidateCache(tenantId, groupJid);

            return { success: true, result };
        } catch (err: any) {
            throw new BadRequestException(`Falha ao atualizar configuração do grupo: ${err.message}`);
        }
    }

    /**
     * Cria um novo grupo e insere o registro da conversa no banco
     */
    async groupCreate(
        tenantId: string,
        sessionId: string,
        subject: string,
        participants: string[]
    ): Promise<any> {
        const session = await this.whatsappService.getSession(sessionId);
        if (!session || !session.socket) {
            throw new BadRequestException('Sessão WhatsApp desconectada ou não ativa');
        }

        const formattedParticipants = participants.map(p => p.includes('@') ? p : `${p}@s.whatsapp.net`);

        try {
            const result = await session.socket.groupCreate(subject, formattedParticipants);

            if (result && result.id) {
                // Grava conversa local para visualização instantânea
                const existing = await this.prisma.conversation.findFirst({
                    where: {
                        tenantId,
                        sessionId,
                        OR: [
                            { altJid: result.id },
                            { contactPhone: result.id }
                        ]
                    }
                });

                if (existing) {
                    await this.prisma.conversation.update({
                        where: { id: existing.id },
                        data: {
                            contactName: subject,
                            altJid: result.id
                        }
                    });
                } else {
                    await this.prisma.conversation.create({
                        data: {
                            tenantId,
                            sessionId,
                            contactPhone: result.id,
                            contactName: subject,
                            status: 'open',
                            lastMessage: 'Grupo criado',
                            lastMessageTime: new Date(),
                            unreadCount: 0,
                            altJid: result.id
                        }
                    });
                }
            }

            return result;
        } catch (err: any) {
            throw new BadRequestException(`Falha ao criar o grupo no WhatsApp: ${err.message}`);
        }
    }
}
