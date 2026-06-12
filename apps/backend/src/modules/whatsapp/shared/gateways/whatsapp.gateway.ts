import {
    WebSocketGateway,
    WebSocketServer,
    SubscribeMessage,
    MessageBody,
    ConnectedSocket,
    OnGatewayConnection,
    OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AuthValidationService, AuthenticatedSessionActor } from '../../../../auth/auth-validation.service';
import { ACCESS_TOKEN_COOKIE_NAME } from '../../../../auth/auth-cookie.constants';



interface AuthenticatedSocket extends Socket {
    user?: AuthenticatedSessionActor;
    accessToken?: string;
}

@Injectable()
@WebSocketGateway({
  cors: {
    origin: process.env.FRONTEND_URL,
    credentials: true
  },
  namespace: '/whatsapp',
})
export class WhatsappGateway implements OnGatewayConnection, OnGatewayDisconnect {
    private readonly logger = new Logger(WhatsappGateway.name);
    private emitSequenceId = 0;
    @WebSocketServer()
    server: Server;

    constructor(
        private readonly configService: ConfigService,
        private readonly authValidationService: AuthValidationService,
        private readonly eventEmitter: EventEmitter2,
    ) {
        this.logger.log(`[WS_GATEWAY_INIT] Instantiating WhatsappGateway | Process PID: ${process.pid}`);
    }

    async handleConnection(client: AuthenticatedSocket) {
        let tenantId: string | undefined;

        try {
            const token = this.extractTokenFromHandshake(client);
            
            if (token) {
                // VERIFICAÇÃO REAL DA ASSINATURA USANDO O AUTH VALIDATION SERVICE DO SISTEMA
                const user = await this.authValidationService.validateAccessToken(token, {
                    ipAddress: client.handshake?.address,
                    userAgent: this.resolveClientUserAgent(client),
                    source: 'websocket'
                });

                if (user) {
                    tenantId = user.tenantId || undefined;
                    client.user = user;
                    client.accessToken = token;
                    client.data = client.data || {};
                    client.data.user = user;
                    client.data.tenantId = tenantId;
                    client.data.role = user.role;
                }
            }
        } catch (err) {
            this.logger.error(`Failed to verify WebSocket JWT client=${client.id}: ${err.message}`);
            client.disconnect();
            return;
        }

        // Se for SuperAdmin ou tiver TenantId, permite a conexão
        const isSuperAdmin = client.data?.role === 'SUPER_ADMIN';

        if (tenantId || isSuperAdmin) {
            if (tenantId) {
                client.join(`tenant_${tenantId}`);
                this.logger.log(`Client ${client.id} (Tenant: ${tenantId}, Role: ${client.data?.role}) joined room: tenant_${tenantId}`);
            }
            
            if (isSuperAdmin) {
                client.join('superadmin_events');
                this.logger.log(`Client ${client.id} joined superadmin_events room`);
            }


        } else {
            this.logger.warn(`Client connection rejected: No valid token or tenantId found. Client ID: ${client.id}`);
            client.disconnect();
        }
    }

    handleDisconnect(client: Socket) {
        this.logger.log(`Client disconnected: ${client.id}`);
    }

    private extractTokenFromHandshake(client: Socket): string | null {
        return (
            (client.handshake?.auth?.token as string) ||
            (client.handshake?.query?.token as string) ||
            this.extractAccessTokenFromAuthorizationHeader(client.handshake?.headers?.authorization) ||
            this.extractAccessTokenFromCookieHeader(client.handshake?.headers?.cookie) ||
            null
        );
    }

    private extractAccessTokenFromAuthorizationHeader(
        authorizationHeader?: string | string[],
    ): string | null {
        const rawHeader = Array.isArray(authorizationHeader)
            ? authorizationHeader[0]
            : authorizationHeader;

        if (typeof rawHeader !== 'string' || !rawHeader.toLowerCase().startsWith('bearer ')) {
            return null;
        }

        const token = rawHeader.slice(7).trim();
        return token.length > 0 ? token : null;
    }

    private extractAccessTokenFromCookieHeader(cookieHeader?: string | string[]): string | null {
        const rawHeader = Array.isArray(cookieHeader) ? cookieHeader[0] : cookieHeader;
        if (typeof rawHeader !== 'string' || rawHeader.trim().length === 0) {
            return null;
        }

        const cookies = rawHeader.split(';');
        for (const cookie of cookies) {
            const [name, ...valueParts] = cookie.trim().split('=');
            if (name === ACCESS_TOKEN_COOKIE_NAME) {
                const value = valueParts.join('=').trim();
                return value.length > 0 ? decodeURIComponent(value) : null;
            }
        }

        return null;
    }

    private resolveClientUserAgent(client: Socket): string | undefined {
        const header = client.handshake?.headers?.['user-agent'];
        const userAgent = Array.isArray(header) ? header[0] : header;
        return typeof userAgent === 'string' && userAgent.trim().length > 0
            ? userAgent.trim()
            : undefined;
    }

    /**
     * Emite nova mensagem para as salas apropriadas.
     * 1. Sempre para a sala do tenant (para atualizar sidebar/listas globais)
     * 2. Para a sala específica da conversa (individual ou grupo) para atualizar a timeline aberta
     */
    notifyNewMessage(tenantId: string, message: any) {
        if (!this.server) return;

        const isGroup = message?.isGroup ?? message?.is_group ?? false;
        const conversationId = message?.conversationId || message?.conversation_id;
        const eventId = message?.id || message?.messageId || message?.externalMessageId || `new_msg_${Date.now()}`;
        const timestamp = Date.now();
        const payloadHash = message ? JSON.stringify(message).length : 0;
        this.emitSequenceId++;
        const emitId = `${process.pid}:${eventId}:${timestamp}:${this.emitSequenceId}`;
        const sourceChain = 'gateway_notifyNewMessage';

        const trackingPayload = {
            ...message,
            _emitId: emitId,
            _payloadHash: payloadHash,
            _emitSequenceId: this.emitSequenceId,
            _sourceChainId: sourceChain,
        };

        this.logger.log(`[WS_EMIT_TRACE] notifyNewMessage | eventId: ${eventId} | emitId: ${emitId} | seq: ${this.emitSequenceId} | sourceChain: ${sourceChain} | channels: sidebar,timeline | pid: ${process.pid}`);

        // 1. Sala geral do tenant (Sidebar)
        this.server.to(`tenant_${tenantId}`).emit('new_message', {
            ...trackingPayload,
            _deliveryChannel: 'sidebar'
        });

        // 2. Sala específica da conversa (Timeline)
        if (conversationId) {
            const roomPrefix = isGroup ? 'group' : 'conversation';
            const specificRoom = `tenant_${tenantId}:${roomPrefix}:${conversationId}`;
            this.server.to(specificRoom).emit('new_message', {
                ...trackingPayload,
                _deliveryChannel: 'timeline'
            });
        }
    }

    /**
     * Emite atualização de conversa.
     * - Sempre para a sala do tenant (sidebar)
     * - Se houver conversa aberta, para a sala da conversa
     */
    notifyConversationUpdate(tenantId: string, conversation: any) {
        if (!this.server) return;

        const isGroup = conversation?.is_group ?? false;
        const conversationId = conversation?.conversation_id || conversation?.id;
        const eventId = conversationId || `conv_${Date.now()}`;
        const timestamp = Date.now();
        const payloadHash = conversation ? JSON.stringify(conversation).length : 0;
        this.emitSequenceId++;
        const emitId = `${process.pid}:${eventId}:${timestamp}:${this.emitSequenceId}`;
        const sourceChain = 'gateway_notifyConversationUpdate';

        const trackingPayload = {
            ...conversation,
            _emitId: emitId,
            _payloadHash: payloadHash,
            _emitSequenceId: this.emitSequenceId,
            _sourceChainId: sourceChain,
        };

        this.logger.log(`[WS_EMIT_TRACE] notifyConversationUpdate | eventId: ${eventId} | emitId: ${emitId} | seq: ${this.emitSequenceId} | sourceChain: ${sourceChain} | channels: sidebar,timeline | pid: ${process.pid}`);

        // Sempre para a sidebar
        this.server.to(`tenant_${tenantId}`).emit('conversation_update', {
            ...trackingPayload,
            _deliveryChannel: 'sidebar'
        });

        if (conversationId) {
            const roomPrefix = isGroup ? 'group' : 'conversation';
            this.server.to(`tenant_${tenantId}:${roomPrefix}:${conversationId}`).emit('conversation_update', {
                ...trackingPayload,
                _deliveryChannel: 'timeline'
            });
        }
    }

    notifyStatusUpdate(tenantId: string, status: any) {
        if (!this.server) return;

        const eventId = status?.id || status?.statusId || `status_${Date.now()}`;
        const timestamp = Date.now();
        const payloadHash = status ? JSON.stringify(status).length : 0;
        this.emitSequenceId++;
        const emitId = `${process.pid}:${eventId}:${timestamp}:${this.emitSequenceId}`;
        const sourceChain = 'gateway_notifyStatusUpdate';

        const trackingPayload = {
            ...status,
            _emitId: emitId,
            _payloadHash: payloadHash,
            _emitSequenceId: this.emitSequenceId,
            _sourceChainId: sourceChain,
            _deliveryChannel: 'sidebar'
        };

        this.logger.log(`[WS_EMIT_TRACE] notifyStatusUpdate | eventId: ${eventId} | emitId: ${emitId} | seq: ${this.emitSequenceId} | sourceChain: ${sourceChain} | channels: sidebar | pid: ${process.pid}`);

        this.server.to(`tenant_${tenantId}`).emit('status_update', trackingPayload);
    }

    notifyWhatsappStatusUpdate(tenantId: string, payload: any) {
        if (!this.server) return;
        this.server.to(`tenant_${tenantId}`).emit('whatsapp_status_update', payload);
        this.logger.log(`[WS_EMIT] whatsapp_status_update | tenant: ${tenantId} | payloadId: ${payload?.statusId || 'unknown'}`);
    }

    notifyRawEvent(tenantId: string, event: any) {
        if (!this.server) return;

        const eventId = event?.key?.id || event?.id || `raw_${Date.now()}`;
        const timestamp = Date.now();
        const payloadHash = event ? JSON.stringify(event).length : 0;
        this.emitSequenceId++;
        const emitId = `${process.pid}:${eventId}:${timestamp}:${this.emitSequenceId}`;
        const sourceChain = 'gateway_notifyRawEvent';

        const trackingPayload = {
            ...event,
            _emitId: emitId,
            _payloadHash: payloadHash,
            _emitSequenceId: this.emitSequenceId,
            _sourceChainId: sourceChain,
        };

        this.logger.log(`[WS_EMIT_TRACE] notifyRawEvent | eventId: ${eventId} | emitId: ${emitId} | seq: ${this.emitSequenceId} | sourceChain: ${sourceChain} | channels: tenant_raw,admin_terminal | pid: ${process.pid}`);

        // 1. Envia para o tenant específico
        this.server.to(`tenant_${tenantId}`).emit('raw_event', {
            ...trackingPayload,
            _deliveryChannel: 'tenant_raw'
        });

        // 2. Envia para a sala de superadmins (para o terminal global)
        this.server.to('superadmin_events').emit('raw_event', {
            ...trackingPayload,
            _deliveryChannel: 'admin_terminal'
        });
    }

    /**
     * Emite evento Baileys bruto para o Payload Inspector (DEV).
     * Inclui TODOS os eventos do Baileys: messages.upsert, messages.update, etc.
     * Ativado apenas quando ENABLE_BAILEYS_INSPECTOR=true no ambiente.
     */
    notifyBaileysRawEvent(tenantId: string, eventName: string, payload: any) {
        if (!this.server) return;
        if (process.env.ENABLE_BAILEYS_INSPECTOR !== 'true') return;

        const safePayload = (() => {
            try { return JSON.parse(JSON.stringify(payload)); } catch { return { error: 'non-serializable' }; }
        })();

        const envelope = {
            _baileys_event: eventName,
            _captured_at: new Date().toISOString(),
            _pid: process.pid,
            payload: safePayload,
        };

        // Envia para sala do tenant via evento dedicado
        this.server.to(`tenant_${tenantId}`).emit('baileys_raw_event', envelope);
        // Envia também para superadmins
        this.server.to('superadmin_events').emit('baileys_raw_event', envelope);
    }

    notifyContactAvatarUpdatedBatch(tenantId: string, updates: { contactId: number, avatarUrl: string | null }[]) {
        if (!this.server) return;
        this.server.to(`tenant_${tenantId}`).emit('contact_avatar_updated_batch', updates);
    }

    /**
     * Emite atualização de status de mensagem (ACK) em tempo real.
     * Disparado pelo messages.update do Baileys após salvar no banco.
     * Envia tanto para a sala do tenant (sidebar) quanto para a sala da conversa (timeline).
     */
    notifyMessageStatus(tenantId: string, conversationId: string, isGroup: boolean, payload: {
        messageId: string;
        externalMessageId: string;
        status: string;
    }) {
        if (!this.server) return;

        this.logger.debug(`[WS_EMIT] message_status | tenant: ${tenantId} | msgId: ${payload.messageId} | extId: ${payload.externalMessageId} | status: ${payload.status}`);

        // Para a sala geral do tenant (permite sidebar e qualquer listener global)
        this.server.to(`tenant_${tenantId}`).emit('message_status', payload);

        // Para a sala específica da conversa (timeline aberta)
        if (conversationId) {
            const roomPrefix = isGroup ? 'group' : 'conversation';
            this.server.to(`tenant_${tenantId}:${roomPrefix}:${conversationId}`).emit('message_status', payload);
        }
    }

    /**
     * Emite presença do contato (digitando / gravando) para o frontend.
     * Disparado pelo presence.update do Baileys.
     * Envia para a sala do ticket correspondente.
     */
    notifyPresence(tenantId: string, ticketId: string, presence: string) {
        if (!this.server) return;
        this.logger.debug(`[WS_EMIT] presence | tenant: ${tenantId} | ticket: ${ticketId} | presence: ${presence}`);
        this.server.to(`tenant_${tenantId}`).emit('presence_update', { ticketId, presence });
    }

    notifyMessageDeleted(tenantId: string, conversationId: string, isGroup: boolean, messageId: string) {
        if (!this.server) return;

        const payload = { messageId, conversationId };
        const eventId = messageId || `del_${Date.now()}`;
        const timestamp = Date.now();
        const payloadHash = JSON.stringify(payload).length;
        this.emitSequenceId++;
        const emitId = `${process.pid}:${eventId}:${timestamp}:${this.emitSequenceId}`;
        const sourceChain = 'gateway_notifyMessageDeleted';

        const trackingPayload = {
            ...payload,
            _emitId: emitId,
            _payloadHash: payloadHash,
            _emitSequenceId: this.emitSequenceId,
            _sourceChainId: sourceChain,
        };

        this.logger.log(`[WS_EMIT_TRACE] notifyMessageDeleted | eventId: ${eventId} | emitId: ${emitId} | seq: ${this.emitSequenceId} | sourceChain: ${sourceChain} | channels: sidebar,timeline | pid: ${process.pid}`);

        // 1. Envia para a sala geral do tenant (sidebar)
        this.server.to(`tenant_${tenantId}`).emit('message_deleted', {
            ...trackingPayload,
            _deliveryChannel: 'sidebar'
        });

        // 2. Envia para a sala específica da conversa (timeline)
        const roomPrefix = isGroup ? 'group' : 'conversation';
        const specificRoom = `tenant_${tenantId}:${roomPrefix}:${conversationId}`;

        this.server.to(specificRoom).emit('message_deleted', {
            ...trackingPayload,
            _deliveryChannel: 'timeline'
        });
        
        this.logger.log(`[WS-BACKEND-DEBUG] Message deletion event emitted to room: ${specificRoom} | Msg ID: ${messageId}`);
    }

    /**
     * Faz o cliente entrar na sala de um grupo específico.
     * Chamado pelo frontend ao abrir uma conversa de grupo.
     */
    joinGroupRoom(client: Socket, tenantId: string, conversationId: string) {
        client.join(`tenant_${tenantId}:group:${conversationId}`);
    }

    leaveGroupRoom(client: Socket, tenantId: string, conversationId: string) {
        client.leave(`tenant_${tenantId}:group:${conversationId}`);
    }

    @SubscribeMessage('join_conversation')
    handleJoinConversation(
        @ConnectedSocket() client: Socket,
        @MessageBody() payload: { conversationId: string, isGroup?: boolean }
    ) {
        const tenantId = client.data?.tenantId;
        if (tenantId && payload?.conversationId) {
            const roomPrefix = payload.isGroup ? 'group' : 'conversation';
            const room = `tenant_${tenantId}:${roomPrefix}:${payload.conversationId}`;
            client.join(room);
            this.logger.log(`[WS-BACKEND-DEBUG] Client ${client.id} joined conversation room: ${room}`);


        }
    }

    @SubscribeMessage('leave_conversation')
    handleLeaveConversation(
        @ConnectedSocket() client: Socket,
        @MessageBody() payload: { conversationId: string, isGroup?: boolean }
    ) {
        const tenantId = client.data?.tenantId;
        if (tenantId && payload?.conversationId) {
            const roomPrefix = payload.isGroup ? 'group' : 'conversation';
            const room = `tenant_${tenantId}:${roomPrefix}:${payload.conversationId}`;
            client.leave(room);
            this.logger.log(`[WS-BACKEND-DEBUG] Client ${client.id} left conversation room: ${room}`);
        }
    }

    @SubscribeMessage('join_group_room')
    handleJoinGroupRoom(
        @ConnectedSocket() client: Socket,
        @MessageBody() payload: { conversationId: string }
    ) {
        const tenantId = client.data?.tenantId;
        if (tenantId && payload?.conversationId) {
            const room = `tenant_${tenantId}:group:${payload.conversationId}`;
            client.join(room);
            this.logger.log(`Client ${client.id} joined group room (legacy): ${room}`);
        }
    }

    @SubscribeMessage('leave_group_room')
    handleLeaveGroupRoom(
        @ConnectedSocket() client: Socket,
        @MessageBody() payload: { conversationId: string }
    ) {
        const tenantId = client.data?.tenantId;
        if (tenantId && payload?.conversationId) {
            const room = `tenant_${tenantId}:group:${payload.conversationId}`;
            client.leave(room);
            this.logger.log(`Client ${client.id} left group room (legacy): ${room}`);
        }
    }

    /**
     * Recebe do frontend o status de digitação do agente (composing/recording/paused)
     * e repassa para o WhatsApp via wbot.sendPresenceUpdate.
     * O frontend emite 'agent_presence' com { ticketId, presence }.
     * O backend usa o WhatsappService para enviar ao contato via Baileys.
     */
    @SubscribeMessage('agent_presence')
    async handleAgentPresence(
        @ConnectedSocket() client: AuthenticatedSocket,
        @MessageBody() payload: { ticketId: string; presence: string }
    ) {
        const tenantId = client.data?.tenantId;
        if (!tenantId || !payload?.ticketId || !payload?.presence) return;
        // Publica evento interno para o WhatsappService processar e enviar via Baileys
        this.eventEmitter.emit('whatsapp.agent_presence', {
            tenantId,
            ticketId: payload.ticketId,
            presence: payload.presence,
        });
        this.logger.debug(`[AGENT_PRESENCE] tenant=${tenantId} ticket=${payload.ticketId} presence=${payload.presence}`);
    }

    /**
     * Emite patch incremental de ticket para o tenant.
     * Chamado após confirmação de mutação via TicketMutationLedger.
     */
    notifyChatUpdated(tenantId: string, payload: {
        ticketId: string;
        logicalTime: number;
        updatedAt: string;
        lastSyncSource: 'LOCAL_ACTION' | 'WHATSAPP_EVENT';
        changes: {
            isArchived?: boolean;
            isPinned?: boolean;
            mutedUntil?: number | null;
            unreadCount?: number;
            status?: string;
        };
    }) {
        if (!this.server) return;
        this.server.to(`tenant_${tenantId}`).emit('CHAT_UPDATED', payload);
        this.logger.log(`[WS_EMIT] CHAT_UPDATED | tenant: ${tenantId} | ticket: ${payload.ticketId} | logicalTime: ${payload.logicalTime}`);
    }

    /**
     * Emite snapshot paginado de tickets para reconexão.
     * Chamado quando afterSequence expirou ou frontend não tem sequência.
     */
    notifyChatSnapshot(tenantId: string, socketId: string, payload: {
        ticketId: string;
        logicalTime: number;
        updatedAt: string;
        state: {
            isArchived: boolean;
            isPinned: boolean;
            mutedUntil: number | null;
            unreadCount: number;
        };
        chunkIndex: number;
        totalChunks: number;
        hasMore: boolean;
    }) {
        if (!this.server) return;
        // Snapshot vai apenas para o socket que solicitou (não broadcast)
        this.server.to(socketId).emit('CHAT_SNAPSHOT', payload);
        this.logger.log(`[WS_EMIT] CHAT_SNAPSHOT | tenant: ${tenantId} | socket: ${socketId} | ticket: ${payload.ticketId} | chunk: ${payload.chunkIndex}/${payload.totalChunks}`);
    }
}
