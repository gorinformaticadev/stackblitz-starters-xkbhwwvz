import { Injectable, Logger, OnModuleInit, Inject, forwardRef } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { GroupsService } from './groups/groups.service';
import { TemplatesRepository } from './templates/templates.repository';
import makeBaileysSocket, {
    DisconnectReason as BaileysDisconnectReason,
    useMultiFileAuthState as useBaileysMultiFileAuthState,
    makeCacheableSignalKeyStore,
    downloadMediaMessage,
    proto,
    aesDecryptGCM,
    hmacSign,
    jidNormalizedUser,
} from 'libzapitu-rf';
import makeWhaileysSocket, {
    DisconnectReason as WhaileysDisconnectReason,
    useMultiFileAuthState as useWhaileysMultiFileAuthState,
} from 'whaileys';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import pino from 'pino';
import * as os from 'os';
import axios from 'axios';
import { PrismaService } from '../../core/prisma/prisma.service';
import { MediaStorageService } from './media-storage.service';
import { WhatsappGateway } from './shared/gateways/whatsapp.gateway';
import { WhatsappTicketService } from './tickets/tickets.service';
import { ContactsService, normalizePhone, formatPhoneDisplay } from './contacts/contacts.service';
import { normalizeJid } from './shared/normalize.util';
import { IdentitySanitizer } from './shared/identity/identity-sanitizer';
import {
    assertIndividualConversationHasContactId,
    isLidTransportIdentity,
    isTransportIdentity,
    recordIdentityRuntimeWarning,
    recordIdentityShadowValidation,
    recordIdentityTraceEvent,
    toHumanDisplayPhone,
} from './shared/identity-governance.runtime';
import {
    IdentityResolutionService,
    ResolveOperationalIdentityResult,
} from './shared/identity/identity-resolution.service';
import { NotificationEventBus } from '../../notifications/event-bus';

const normalizeContactPhone = (jid: string): string => {
    if (!jid) return '';
    if (jid.includes('@lid')) return jid;
    const [id] = jid.split('@');
    return id;
}



/**
 * Returns true when the JID is a WhatsApp LID (new privacy-preserving identifier).
 * LIDs look like: "182364012345678@lid" and do NOT represent a real phone number.
 */
const isLidJid = (jid: string): boolean => {
    return typeof jid === 'string' && jid.endsWith('@lid');
}

/**
 * Parse a comma-separated altJid string into an array.
 */
const parseAltJids = (altJid: string | null | undefined): string[] => {
    if (!altJid) return [];
    return altJid.split(',').map(j => j.trim()).filter(Boolean);
}

/**
 * Append a new JID to the altJid list (no duplicates).
 */
const appendAltJid = (existing: string | null | undefined, newJid: string): string => {
    const list = parseAltJids(existing);
    if (!list.includes(newJid)) list.push(newJid);
    return list.join(',');
}

export interface SessionData {
    id: string;
    name: string;
    status: 'connected' | 'disconnected' | 'qr_ready' | 'connecting';
    qr_code?: string;
    phone_number?: string;
    business_name?: string;
    display_number?: number;
    color?: string;
    socket?: any;
    api_type?: 'baileys' | 'whaileys' | 'evolution';
    is_default?: boolean;
    api_url?: string;
    api_key?: string;
    allowed_queue_ids?: string[];
    default_queue_id?: string;
    tenantId?: string;
}

export type PublicSessionData = Omit<SessionData, 'socket'>;
type LocalProvider = 'baileys' | 'whaileys';

type Provider = LocalProvider | 'evolution';

class AvatarMetrics {
    queueDropped = 0;
    cacheHits = 0;
    cacheMisses = 0;
    lookupSuccess = 0;
    lookupTimeout = 0;
    lookupFailure = 0;
    batchEmitTotal = 0;

    incrementCacheHit() { this.cacheHits++; }
    incrementCacheMiss() { this.cacheMisses++; }
    incrementQueueDropped() { this.queueDropped++; }
    incrementLookupSuccess() { this.lookupSuccess++; }
    incrementLookupTimeout() { this.lookupTimeout++; }
    incrementLookupFailure() { this.lookupFailure++; }
    incrementBatchEmit() { this.batchEmitTotal++; }
}

class WhatsappMetrics {
    // Métricas de sessões
    sessionsConnected = 0;
    sessionsDisconnected = 0;
    sessionsConnecting = 0;
    sessionsQrReady = 0;

    // Métricas de reconexão
    reconnectAttempts = 0;
    disconnectReasons: Map<string, number> = new Map();

    // Métricas de QR
    qrGenerated = 0;

    // Métricas de mensagens
    messagesSent = 0;
    messagesReceived = 0;
    messagesFailed = 0;

    incrementSessionConnected() { this.sessionsConnected++; }
    incrementSessionDisconnected() { this.sessionsDisconnected++; }
    incrementSessionConnecting() { this.sessionsConnecting++; }
    incrementSessionQrReady() { this.sessionsQrReady++; }
    incrementReconnectAttempt() { this.reconnectAttempts++; }
    incrementQrGenerated() { this.qrGenerated++; }
    incrementMessagesSent() { this.messagesSent++; }
    incrementMessagesReceived() { this.messagesReceived++; }
    incrementMessagesFailed() { this.messagesFailed++; }

    recordDisconnectReason(reason: string) {
        const current = this.disconnectReasons.get(reason) || 0;
        this.disconnectReasons.set(reason, current + 1);
    }

    getSnapshot() {
        return {
            sessions: {
                connected: this.sessionsConnected,
                disconnected: this.sessionsDisconnected,
                connecting: this.sessionsConnecting,
                qrReady: this.sessionsQrReady
            },
            reconnect: {
                attempts: this.reconnectAttempts,
                reasons: Object.fromEntries(this.disconnectReasons.entries())
            },
            qr: {
                generated: this.qrGenerated
            },
            messages: {
                sent: this.messagesSent,
                received: this.messagesReceived,
                failed: this.messagesFailed
            }
        };
    }
}

type AvatarJob = { jid: string; sessionId: string; tenantId: string; contactId: number | null };

function buildQuotedMessageContent(dbMsg: any): any {
    const rawMsg = (dbMsg.locationData as any)?.rawMessageInfo;
    if (rawMsg?.message) {
        return rawMsg.message;
    }

    const type = String(dbMsg.type || dbMsg.messageType || 'conversation').toLowerCase();
    const content = dbMsg.content || '';

    if (type.includes('image') || type === 'image') {
        return { imageMessage: { caption: content } };
    }
    if (type.includes('video') || type === 'video') {
        return { videoMessage: { caption: content } };
    }
    if (type.includes('audio') || type === 'audio') {
        return { audioMessage: { mimetype: dbMsg.mediaMimeType || 'audio/ogg; codecs=opus' } };
    }
    if (type.includes('document') || type === 'document' || type === 'pdf') {
        return { documentMessage: { title: dbMsg.mediaFilename || 'Documento', fileName: dbMsg.mediaFilename || 'Documento' } };
    }
    if (type === 'sticker') {
        return { stickerMessage: {} };
    }
    if (type === 'contact') {
        return { contactMessage: { displayName: content } };
    }
    if (type === 'location') {
        return { locationMessage: { comment: content } };
    }

    return { conversation: content };
}

export function normalizeMessageType(type: string | null | undefined): string {
    if (!type) return 'text';
    const t = type.toLowerCase();
    if (t.includes('image') || t === 'image') return 'image';
    if (t.includes('video') || t === 'video') return 'video';
    if (t.includes('audio') || t === 'audio' || t === 'ptt') return 'audio';
    if (t.includes('document') || t === 'document' || t === 'pdf') return 'document';
    if (t === 'sticker' || t.includes('sticker')) return 'sticker';
    if (t === 'contact' || t.includes('contact') || t === 'vcard') return 'contact';
    if (t === 'location' || t.includes('location')) return 'location';
    return 'text';
}

@Injectable()
export class WhatsappService implements OnModuleInit {
    private readonly logger = new Logger(WhatsappService.name);
    private sessions: Map<string, SessionData> = new Map();
    /**
     * Per-session cache of @lid → @s.whatsapp.net JID mappings.
     * Populated by the Baileys `contacts.upsert` event.
     * Key: sessionId → Map<lidJid, phoneJid>
     */
    private lidPhoneMaps = new Map<string, Map<string, string>>();
    private messageSecretsCache = new Map<string, Buffer>();
    private messageQueue = new Map<string, any[]>();
    private mediaStorageService: MediaStorageService;

    // Rate Limiting para profile lookups
    private activeProfileLookups = 0;
    private profileLookupQueue: ((acquired: boolean) => void)[] = [];

    private async acquireProfileLookupSlot(): Promise<boolean> {
        if (this.activeProfileLookups < 2) {
            this.activeProfileLookups++;
            return Promise.resolve(true);
        }
        if (this.profileLookupQueue.length > 50) {
            this.logger.warn('[RateLimit] Profile lookup queue full. Dropping avatar fetch request to prevent starvation.');
            return Promise.resolve(false);
        }
        return new Promise(resolve => {
            this.profileLookupQueue.push(resolve);
        });
    }

    private releaseProfileLookupSlot() {
        if (this.profileLookupQueue.length > 0) {
            const next = this.profileLookupQueue.shift();
            if (next) next(true);
        } else {
            this.activeProfileLookups--;
        }
    }

    constructor(
        private readonly prisma: PrismaService,
        private readonly mediaStorage: MediaStorageService,
        public readonly whatsappGateway: WhatsappGateway,
        private readonly ticketService: WhatsappTicketService,
        private readonly contactsService: ContactsService,
        private readonly identityResolutionService: IdentityResolutionService,
        @Inject(forwardRef(() => GroupsService))
        private readonly groupsService: GroupsService,
        private readonly templatesRepository: TemplatesRepository,
        private readonly notificationEventBus: NotificationEventBus
    ) {
        this.mediaStorageService = new MediaStorageService();
    }

    private eventCoalescingMap = new Map<string, number>();

    // --- AVATAR LAZY ENRICHMENT ---
    private readonly MAX_CACHE_SIZE = 10000;
    private readonly MAX_INFLIGHT_SIZE = 1000;
    private readonly AVATAR_WORKER_CONCURRENCY = 3;

    private avatarMetrics = new AvatarMetrics();
    private whatsappMetrics = new WhatsappMetrics();
    
    private avatarCache = new Map<string, {
        url: string | null;
        expiresAt: number;
        lastAttemptAt: number;
        status: 'resolved' | 'unavailable' | 'temporary_failure' | 'unknown';
    }>();
    private avatarInflight = new Set<string>();
    
    private avatarHighPriorityQueue: AvatarJob[] = [];
    private avatarLowPriorityQueue: AvatarJob[] = [];
    private activeAvatarWorkers = 0;

    private avatarBatchedUpdates: { tenantId: string; contactId: number; avatarUrl: string | null }[] = [];
    private avatarBatchTimer: NodeJS.Timeout | null = null;

    private logMetricsIfNeeded() {
        const queueSize = this.avatarHighPriorityQueue.length + this.avatarLowPriorityQueue.length;
        const totalLookups = this.avatarMetrics.lookupSuccess + this.avatarMetrics.lookupTimeout + this.avatarMetrics.lookupFailure;
        const timeoutRate = totalLookups > 0 ? this.avatarMetrics.lookupTimeout / totalLookups : 0;
        
        if (queueSize > 500 || timeoutRate > 0.2) {
            this.logger.warn(`[AvatarMetrics] Queue: ${queueSize} (High: ${this.avatarHighPriorityQueue.length}, Low: ${this.avatarLowPriorityQueue.length}) | Dropped: ${this.avatarMetrics.queueDropped} | Inflight: ${this.avatarInflight.size} | Workers: ${this.activeAvatarWorkers}`);
            this.logger.warn(`[AvatarMetrics] Cache Hits: ${this.avatarMetrics.cacheHits} | Misses: ${this.avatarMetrics.cacheMisses} | Timeout Rate: ${(timeoutRate * 100).toFixed(1)}%`);
        }
    }

    private cleanAvatarCacheIfNeeded() {
        if (this.avatarCache.size > this.MAX_CACHE_SIZE) {
            const now = Date.now();
            let deleted = 0;
            // 1. Remove expirados primeiro
            for (const [key, val] of this.avatarCache.entries()) {
                if (val.expiresAt < now) {
                    this.avatarCache.delete(key);
                    deleted++;
                }
            }
            // 2. Se ainda estiver cheio, remove os mais antigos via LRU (ordem de inserção no Map)
            if (this.avatarCache.size > this.MAX_CACHE_SIZE) {
                const keysToDelete = Math.floor(this.MAX_CACHE_SIZE * 0.2);
                for (const key of this.avatarCache.keys()) {
                    this.avatarCache.delete(key);
                    deleted++;
                    if (deleted >= keysToDelete) break;
                }
            }
        }
    }

    public enqueueAvatarRefresh(jid: string, sessionId: string, tenantId: string, contactId: number | null, priority: 'high' | 'low' = 'high') {
        if (!jid) return;
        if (this.avatarInflight.has(jid)) return;
        
        const cached = this.avatarCache.get(jid);
        const now = Date.now();

        if (cached && cached.expiresAt > now) {
            if (cached.status === 'temporary_failure' && (now - cached.lastAttemptAt) < 15 * 60 * 1000) {
                this.avatarMetrics.incrementCacheHit();
                return;
            } else if (cached.status === 'resolved' || cached.status === 'unavailable') {
                this.avatarMetrics.incrementCacheHit();
                return;
            }
        }
        
        this.avatarMetrics.incrementCacheMiss();

        const queueSize = this.avatarHighPriorityQueue.length + this.avatarLowPriorityQueue.length;
        if (queueSize > this.MAX_INFLIGHT_SIZE * 2) {
            this.avatarMetrics.incrementQueueDropped();
            this.logMetricsIfNeeded();
            return;
        }

        const job: AvatarJob = { jid, sessionId, tenantId, contactId };
        
        if (priority === 'high') {
            if (!this.avatarHighPriorityQueue.some(item => item.jid === jid)) {
                this.avatarHighPriorityQueue.push(job);
            }
        } else {
            if (!this.avatarLowPriorityQueue.some(item => item.jid === jid)) {
                this.avatarLowPriorityQueue.push(job);
            }
        }

        this.processAvatarQueue();
    }

    private processAvatarQueue() {
        if (this.activeAvatarWorkers >= this.AVATAR_WORKER_CONCURRENCY) return;
        
        while ((this.avatarHighPriorityQueue.length > 0 || this.avatarLowPriorityQueue.length > 0) && this.activeAvatarWorkers < this.AVATAR_WORKER_CONCURRENCY) {
            // Drena high primeiro, depois low
            const job = this.avatarHighPriorityQueue.shift() || this.avatarLowPriorityQueue.shift();
            
            if (job) {
                this.activeAvatarWorkers++;
                this.resolveAvatar(job.jid, job.sessionId, job.tenantId, job.contactId).finally(() => {
                    this.activeAvatarWorkers--;
                    this.processAvatarQueue();
                });
            }
        }
    }

    private async resolveAvatar(jid: string, sessionId: string, tenantId: string, contactId: number | null) {
        if (this.avatarInflight.has(jid)) return;
        if (this.avatarInflight.size >= this.MAX_INFLIGHT_SIZE) {
            this.avatarMetrics.incrementQueueDropped();
            return;
        }

        this.avatarInflight.add(jid);
        this.cleanAvatarCacheIfNeeded();

        const now = Date.now();
        const isGroup = jid.endsWith('@g.us');
        // Jitter: random 0-5 mins for retries/temporary failures
        const jitter = Math.floor(Math.random() * 5 * 60 * 1000);
        // TTL: Groups = 7 days (evita requisições inúteis), Users = 12h
        const baseTTL = isGroup ? (7 * 24 * 60 * 60 * 1000) : (12 * 60 * 60 * 1000);
        
        try {
            const session = this.sessions.get(sessionId);
            if (!session?.socket) {
                return;
            }

            const fetchPromise = session.socket.profilePictureUrl(jid, 'preview');
            const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 4000));
            
            let url: string | null = null;
            try {
                url = await Promise.race([fetchPromise, timeoutPromise]) as string;
                this.avatarMetrics.incrementLookupSuccess();
            } catch (err: any) {
                if (err.message === 'TIMEOUT' || err.message?.includes('stream') || err.message?.includes('rate-overlimit')) {
                    this.avatarMetrics.incrementLookupTimeout();
                    this.avatarCache.set(jid, {
                        url: null,
                        expiresAt: now + jitter,
                        lastAttemptAt: now,
                        status: 'temporary_failure'
                    });
                    this.logMetricsIfNeeded();
                    return;
                } else if (err.output?.statusCode === 401 || err.output?.statusCode === 404 || err?.message?.includes('not-authorized')) {
                    this.avatarMetrics.incrementLookupSuccess(); // Não é falha da API, é indisponibilidade real
                    this.avatarCache.set(jid, {
                        url: null,
                        expiresAt: now + baseTTL + jitter,
                        lastAttemptAt: now,
                        status: 'unavailable'
                    });
                    url = null;
                } else {
                    this.avatarMetrics.incrementLookupFailure();
                    this.avatarCache.set(jid, {
                        url: null,
                        expiresAt: now + jitter,
                        lastAttemptAt: now,
                        status: 'unknown'
                    });
                    return;
                }
            }

            this.avatarCache.set(jid, {
                url,
                expiresAt: now + baseTTL + jitter,
                lastAttemptAt: now,
                status: 'resolved'
            });

            // Atualiza o DB apenas se mudou
            if (contactId && url !== undefined) {
                const existingContact = await (this.prisma as any).mod_pluggor_whatsapp_contacts.findUnique({
                    where: { id: contactId },
                    select: { profilePicture: true }
                });

                if (existingContact && existingContact.profilePicture !== url) {
                    await (this.prisma as any).mod_pluggor_whatsapp_contacts.update({
                        where: { id: contactId },
                        data: {
                            profilePicture: url,
                            profilePictureUpdatedAt: new Date(),
                            profilePictureSourceCapability: 'PROFILE_LOOKUP',
                        }
                    });

                    // Sincroniza foto do perfil nas conversas do contato
                    await (this.prisma as any).conversation.updateMany({
                        where: { contactId: contactId },
                        data: { contactPicture: url }
                    });

                    // Pega as conversas afetadas para atualizar no frontend
                    const updatedConversations = await (this.prisma as any).conversation.findMany({
                        where: { contactId: contactId, status: { not: 'closed' } }
                    });

                    for (const conv of updatedConversations) {
                        try {
                            const mappedConv = {
                                id: conv.id,
                                status: conv.status,
                                contactName: conv.contactName,
                                contactPhone: conv.contactPhone,
                                contactPicture: url,
                                profile_picture: url,
                                profilePicture: url,
                                isGroup: conv.isGroup,
                                lastMessage: conv.lastMessage,
                                lastMessageTime: conv.lastMessageTime,
                                unreadCount: conv.unreadCount,
                                queueId: conv.queueId,
                                userId: conv.userId
                            };
                            this.whatsappGateway.notifyConversationUpdate(tenantId, mappedConv);
                        } catch (err: any) {
                            this.logger.warn(`Failed to emit conversation avatar update: ${err.message}`);
                        }
                    }

                    this.avatarBatchedUpdates.push({ tenantId, contactId, avatarUrl: url });
                    this.scheduleAvatarWebsocketBatch();
                }
            }

            // Atualiza o DB do grupo se for grupo e mudou
            if (isGroup && url !== undefined) {
                const existingGroup = await (this.prisma as any).conversation.findFirst({
                    where: { tenantId, altJid: jid }
                });

                if (existingGroup && existingGroup.contactPicture !== url) {
                    await (this.prisma as any).conversation.update({
                        where: { id: existingGroup.id },
                        data: { contactPicture: url }
                    });

                    // Emite atualização para o frontend atualizar o avatar na sidebar
                    try {
                        const mappedConv = {
                            id: existingGroup.id,
                            status: existingGroup.status,
                            contactName: existingGroup.contactName,
                            contactPhone: existingGroup.contactPhone,
                            contactPicture: url,
                            profile_picture: url,
                            profilePicture: url,
                            isGroup: true,
                            lastMessage: existingGroup.contactPicture ? existingGroup.lastMessage : '[Foto de grupo atualizada]',
                            lastMessageTime: existingGroup.lastMessageTime,
                            unreadCount: existingGroup.unreadCount,
                            queueId: existingGroup.queueId,
                            userId: existingGroup.userId,
                            alt_jid: jid,
                            conversation_id: existingGroup.id // Garante compatibilidade
                        };
                        this.whatsappGateway.notifyConversationUpdate(tenantId, mappedConv);
                        this.logger.log(`[Avatar] Successfully updated and emitted group avatar for JID ${jid}`);
                    } catch (err: any) {
                        this.logger.warn(`Failed to emit group conversation avatar update: ${err.message}`);
                    }
                }
            }

        } catch (e: any) {
            this.avatarMetrics.incrementLookupFailure();
            this.logger.error(`[Avatar] Worker error resolving ${jid}: ${e.message}`);
        } finally {
            this.avatarInflight.delete(jid);
            this.logMetricsIfNeeded();
        }
    }

    private scheduleAvatarWebsocketBatch() {
        if (this.avatarBatchTimer) return;
        this.avatarBatchTimer = setTimeout(() => {
            this.flushAvatarWebsocketBatch();
        }, 1000);
    }

    private flushAvatarWebsocketBatch() {
        this.avatarBatchTimer = null;
        if (this.avatarBatchedUpdates.length === 0) return;

        const byTenant: Record<string, any[]> = {};
        for (const update of this.avatarBatchedUpdates) {
            if (!byTenant[update.tenantId]) byTenant[update.tenantId] = [];
            byTenant[update.tenantId].push({ contactId: update.contactId, avatarUrl: update.avatarUrl });
        }
        
        this.avatarBatchedUpdates = [];

        for (const tenantId in byTenant) {
            this.whatsappGateway.notifyContactAvatarUpdatedBatch(tenantId, byTenant[tenantId]);
            this.avatarMetrics.incrementBatchEmit();
        }
    }
    // --- FIM AVATAR LAZY ENRICHMENT ---

    private coalesceEvent(type: string, key: string, windowMs = 60000): boolean {
        const fullKey = `${type}:${key}`;
        const now = Date.now();
        const lastSeen = this.eventCoalescingMap.get(fullKey) || 0;
        if (now - lastSeen < windowMs) {
            return false;
        }
        this.eventCoalescingMap.set(fullKey, now);
        
        // Cleanup para evitar memory leak
        if (this.eventCoalescingMap.size > 10000 || Math.random() < 0.01) {
            for (const [k, v] of this.eventCoalescingMap.entries()) {
                if (now - v > 120000) this.eventCoalescingMap.delete(k);
            }
        }
        return true;
    }

    private sanitizePhoneForDto(phone: string | null | undefined): string | null {
        if (!phone) return null;
        if (phone.startsWith('opaque_identity:') || phone.startsWith('transport_identity:')) return null;
        if (phone.includes('@lid')) return null;
        return phone;
    }

    private toUint8Array(val: any): Uint8Array | null {
        if (!val) return null;
        if (val instanceof Uint8Array) return val;
        if (val.type === 'Buffer' && Array.isArray(val.data)) {
            return Buffer.from(val.data);
        }
        if (Array.isArray(val)) {
            return Uint8Array.from(val);
        }
        if (typeof val === 'string') {
            try {
                return Buffer.from(val, 'base64');
            } catch {
                return new TextEncoder().encode(val);
            }
        }
        return null;
    }

    private unwrapSecretKey(val: any): Buffer | null {
        const decoded = this.toUint8Array(val);
        if (!decoded) return null;
        const buf = Buffer.from(decoded);
        if (buf.length === 44) {
            const str = buf.toString('utf8');
            if (/^[A-Za-z0-9+/=]{44}$/.test(str)) {
                return Buffer.from(str, 'base64');
            }
        }
        return buf;
    }

    async getSession(id: string): Promise<SessionData | undefined> {
        let session = this.sessions.get(id);
        if (!session) {
            const dbSession = await (this.prisma as any).whatsAppSession.findUnique({ where: { id } });
            if (dbSession) {
                const identityMap = await this.getSessionIdentityMap();
                const identity = identityMap.get(dbSession.id) as any;
                session = {
                    id: dbSession.id,
                    name: dbSession.name,
                    status: dbSession.status as any || 'disconnected',
                    phone_number: dbSession.phoneNumber || undefined,
                    business_name: dbSession.businessName || undefined,
                    display_number: identity?.displayNumber,
                    color: this.normalizeColor(identity?.color),
                    api_type: this.normalizeProvider(dbSession.apiType),
                    is_default: dbSession.isDefault || false,
                    api_url: dbSession.apiUrl || undefined,
                    api_key: dbSession.apiKey || undefined,
                    allowed_queue_ids: dbSession.allowedQueueIds || [],
                    default_queue_id: dbSession.defaultQueueId || undefined,
                    tenantId: dbSession.tenantId || undefined
                };
                this.sessions.set(id, session);
            }
        }
        return session;
    }

    async getSocketBySessionId(id: string): Promise<any | null> {
        const session = await this.getSession(id);
        return session?.socket || null;
    }

    private toPublicSession(session: SessionData): PublicSessionData {
        const { socket, ...publicSession } = session;
        return publicSession;
    }

    private normalizeProvider(apiType?: string | null): Provider {
        if (apiType === 'baileys' || apiType === 'whaileys' || apiType === 'evolution') {
            return apiType;
        }

        return 'baileys';
    }

    private getSessionsDir() {
        // Suporta configuração via env var para facilitar deploy em Docker/produção.
        // Em Docker, WHATSAPP_SESSIONS_DIR deve apontar para um volume persistente.
        // Fallback: ~/.whatsapp_sessions_data (compatível com desenvolvimento local).
        return process.env.WHATSAPP_SESSIONS_DIR || path.join(os.homedir(), '.whatsapp_sessions_data');
    }

    private getAuthPath(provider: LocalProvider, id: string) {
        return path.join(this.getSessionsDir(), provider, id);
    }

    private getLocalEngineProvider(provider: LocalProvider): LocalProvider {
        return provider === 'whaileys' ? 'baileys' : provider;
    }

    private getLocalAuthPath(provider: LocalProvider, id: string) {
        if (provider === 'whaileys') {
            return path.join(this.getSessionsDir(), 'whaileys-compat-baileys', id);
        }

        return this.getAuthPath(provider, id);
    }

    private isLocalProvider(provider: Provider): provider is LocalProvider {
        return provider === 'baileys' || provider === 'whaileys';
    }

    private normalizeColor(color?: string | null) {
        const trimmed = (color || '').trim();
        return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : '#16a34a';
    }

    private async getNextDisplayNumber() {
        const result = await (this.prisma as any).$queryRawUnsafe(
            'SELECT COALESCE(MAX(display_number), 0)::int AS max FROM mod_whatsapp_sessions'
        ).catch(() => null);

        return Number(result?.[0]?.max || 0) + 1;
    }

    private async getSessionIdentityMap() {
        const rows = await (this.prisma as any).$queryRawUnsafe(
            'SELECT id, display_number AS "displayNumber", color FROM mod_whatsapp_sessions'
        ).catch(() => []);

        return new Map((rows || []).map((row: any) => [row.id, row]));
    }

    private async updateSessionIdentity(id: string, data: { displayNumber?: number; color?: string }) {
        const updates: string[] = [];
        const values: any[] = [];

        if (data.displayNumber !== undefined) {
            values.push(data.displayNumber);
            updates.push(`display_number = $${values.length}`);
        }

        if (data.color !== undefined) {
            values.push(data.color);
            updates.push(`color = $${values.length}`);
        }

        if (updates.length === 0) return;

        values.push(id);
        await (this.prisma as any).$executeRawUnsafe(
            `UPDATE mod_whatsapp_sessions SET ${updates.join(', ')} WHERE id = $${values.length}`,
            ...values
        ).catch(e => this.logger.warn(`Could not update WhatsApp session identity fields: ${e.message}`));
    }

    async onModuleInit() {
        this.logger.log('--- Whatsapp Service: Starting onModuleInit ---');

        const sessionsDir = this.getSessionsDir();
        if (!fs.existsSync(sessionsDir)) {
            this.logger.log(`Creating global sessions directory: ${sessionsDir}`);
            fs.mkdirSync(sessionsDir, { recursive: true });
        }

        try {
            this.logger.log('Fetching sessions from DB...');
            const savedSessions = await (this.prisma as any).whatsAppSession.findMany();
            const identityMap = await this.getSessionIdentityMap();
            this.logger.log(`Found ${savedSessions.length} sessions in database.`);

            for (const s of savedSessions) {
                const identity = identityMap.get(s.id) as any;
                this.logger.log(`Loading session ${s.id} (${s.name}) into memory.`);
                this.sessions.set(s.id, {
                    id: s.id,
                    name: s.name,
                    status: 'disconnected',
                    phone_number: s.phoneNumber,
                    business_name: s.businessName,
                    display_number: identity?.displayNumber,
                    color: this.normalizeColor(identity?.color),
                    api_type: this.normalizeProvider(s.apiType),
                    is_default: s.isDefault || false,
                    api_url: s.apiUrl,
                    api_key: s.apiKey,
                    allowed_queue_ids: s.allowedQueueIds || [],
                    default_queue_id: s.defaultQueueId || undefined,
                    tenantId: s.tenantId
                });
                const provider = this.normalizeProvider(s.apiType);
                if (this.isLocalProvider(provider) && s.status === 'connected') {
                    this.connectSession(s.id).catch(e => this.logger.error(`Error auto-connecting session ${s.id}: ${e.message}`));
                } else if (provider === 'evolution') {
                    const currentSession = this.sessions.get(s.id);
                    if (currentSession) {
                        currentSession.status = s.status || 'disconnected';
                    }
                }
            }
        } catch (error) {
            this.logger.error('CRITICAL: Failed to load sessions during onModuleInit', error);
        }
    }

    async listSessions(tenantId: string) {
        if (!tenantId) {
            throw new Error('TenantId is required to list sessions');
        }
        const sessions = Array.from(this.sessions.values());
        return sessions.filter(s => s.tenantId === tenantId).map(s => this.toPublicSession(s));
    }

    async createSession(
        tenantId: string,
        name: string,
        apiType: string = 'baileys',
        isDefault: boolean = false,
        apiUrl?: string,
        apiKey?: string,
        color?: string,
        allowedQueueIds: string[] = [],
        defaultQueueId?: string
    ) {
        const provider = this.normalizeProvider(apiType);
        const displayNumber = await this.getNextDisplayNumber();
        const connectionColor = this.normalizeColor(color);
        this.logger.log(`Creating new session: ${name} (${provider})`);
        
        if (isDefault) {
            try {
                await (this.prisma as any).whatsAppSession.updateMany({
                    where: { tenantId },
                    data: { isDefault: false }
                });
                for (const sess of this.sessions.values()) {
                    if (sess.tenantId === tenantId) {
                        sess.is_default = false;
                    }
                }
            } catch (e) {
                this.logger.warn(`Could not reset default sessions in DB: ${e.message}`);
            }
        }

        let sessionModel;
        try {
            sessionModel = await (this.prisma as any).whatsAppSession.create({
                data: {
                    name,
                    tenantId,
                    status: 'disconnected',
                    apiType: provider,
                    isDefault,
                    apiUrl,
                    apiKey,
                    allowedQueueIds,
                    defaultQueueId
                }
            });
        } catch (dbError) {
            this.logger.error(`[WhatsappService] Failed to create session in database: ${dbError.message}`, dbError.stack);
            throw dbError;
        }

        const newSession: SessionData = {
            id: sessionModel.id,
            name: sessionModel.name,
            status: 'disconnected',
            display_number: displayNumber,
            color: connectionColor,
            api_type: provider,
            is_default: isDefault,
            api_url: apiUrl,
            api_key: apiKey,
            allowed_queue_ids: allowedQueueIds,
            default_queue_id: defaultQueueId,
            tenantId
        };

        this.sessions.set(newSession.id, newSession);
        await this.updateSessionIdentity(newSession.id, { displayNumber, color: connectionColor });

        if (provider === 'baileys') {
            this.connectSession(newSession.id).catch(e => this.logger.error(`Error connecting new session ${newSession.id}: ${e.message}`));
        } else if (provider === 'evolution') {
            this.connectEvolutionSession(newSession.id).catch(e => this.logger.error(`Error connecting Evolution session ${newSession.id}: ${e.message}`));
        }

        return this.toPublicSession(newSession);
    }

    async deleteSession(id: string, tenantId?: string) {
        this.logger.log(`Deleting session: ${id}`);
        const session = this.sessions.get(id);
        if (!session) return { success: false, error: 'Session not found' };
        if (tenantId && session.tenantId !== tenantId) {
            throw new Error('Unauthorized');
        }
        if (session.socket) {
            try {
                session.socket.ev.removeAllListeners('connection.update');
                session.socket.end(undefined);
            } catch (e) { }
            session.socket = undefined;
        }

        this.sessions.delete(id);

        try {
            await (this.prisma as any).whatsAppSession.delete({ where: { id } });
            this.logger.log(`Session ${id} deleted from DB.`);
        } catch (e) {
            this.logger.warn(`Could not delete session ${id} from DB: ${e.message}`);
        }

        const sessionsDir = this.getSessionsDir();
        for (const providerFolder of ['baileys', 'whaileys', 'whaileys-compat-baileys'] as const) {
            const sessionPath = path.join(sessionsDir, providerFolder, id);
            if (fs.existsSync(sessionPath)) {
                this.logger.log(`Cleaning up auth files at ${sessionPath}`);
                fs.rmSync(sessionPath, { recursive: true, force: true });
            }
        }

        const legacySessionPath = path.join(sessionsDir, id);
        if (fs.existsSync(legacySessionPath)) {
            this.logger.log(`Cleaning up legacy auth files at ${legacySessionPath}`);
            fs.rmSync(legacySessionPath, { recursive: true, force: true });
        }

        return { success: true };
    }

    async disconnectSession(id: string, tenantId?: string) {
        this.logger.log(`Disconnecting session: ${id}`);
        const session = await this.getSession(id);
        if (!session) return { success: false, error: 'Session not found' };
        if (tenantId && session.tenantId !== tenantId) {
            throw new Error('Unauthorized');
        }

        if (session.socket) {
            try {
                session.socket.ev.removeAllListeners('connection.update');
                session.socket.end(undefined);
            } catch (e) { }
            session.socket = undefined;
        }

        session.status = 'disconnected';
        session.qr_code = undefined;

        try {
            await (this.prisma as any).whatsAppSession.update({
                where: { id },
                data: {
                    status: 'disconnected',
                    qrCode: null
                }
            });
            this.logger.log(`Session ${id} marked as disconnected in DB.`);
        } catch (e) {
            this.logger.warn(`Could not update session status in DB: ${e.message}`);
        }

        const provider = this.normalizeProvider(session.api_type);
        if (provider === 'evolution') {
            const baseUrl = this.normalizeEvolutionBaseUrl(session.api_url);
            if (baseUrl && session.api_key) {
                const headers = {
                    apikey: session.api_key
                };
                const instanceName = session.id;
                try {
                    await axios.delete(`${baseUrl}/instance/logout/${instanceName}`, { headers });
                    this.logger.log(`[Evolution - ${id}] Successfully logged out instance.`);
                } catch (e) {
                    this.logger.warn(`[Evolution - ${id}] Could not logout instance on disconnect: ${e.message}`);
                }
            }
        } else {
            const sessionsDir = this.getSessionsDir();
            for (const providerFolder of ['baileys', 'whaileys', 'whaileys-compat-baileys'] as const) {
                const sessionPath = path.join(sessionsDir, providerFolder, id);
                if (fs.existsSync(sessionPath)) {
                    this.logger.log(`Cleaning up auth files at ${sessionPath}`);
                    fs.rmSync(sessionPath, { recursive: true, force: true });
                }
            }

            const legacySessionPath = path.join(sessionsDir, id);
            if (fs.existsSync(legacySessionPath)) {
                this.logger.log(`Cleaning up legacy auth files at ${legacySessionPath}`);
                fs.rmSync(legacySessionPath, { recursive: true, force: true });
            }
        }

        this.whatsappGateway.notifyStatusUpdate(session.tenantId || 'default', {
            sessionId: id,
            status: 'disconnected'
        });

        return this.toPublicSession(session);
    }


    async updateSession(id: string, data: Partial<SessionData>, tenantId?: string) {
        const session = this.sessions.get(id);
        if (!session) throw new Error('Session not found');
        if (tenantId && session.tenantId !== tenantId) {
            throw new Error('Unauthorized');
        }

        const dbData: any = {};

        if (data.name !== undefined) {
            const name = String(data.name).trim();
            if (name) {
                session.name = name;
                dbData.name = name;
            }
        }

        if (data.color !== undefined) {
            const color = this.normalizeColor(data.color);
            session.color = color;
            await this.updateSessionIdentity(id, { color });
        }

        if (data.api_url !== undefined) {
            session.api_url = data.api_url;
            dbData.apiUrl = data.api_url;
        }

        if (data.api_key !== undefined) {
            session.api_key = data.api_key;
            dbData.apiKey = data.api_key;
        }

        if (data.is_default !== undefined) {
            const isDefault = Boolean(data.is_default);
            if (isDefault) {
                await (this.prisma as any).whatsAppSession.updateMany({
                    where: { tenantId: session.tenantId || 'default' },
                    data: { isDefault: false }
                });
                for (const sess of this.sessions.values()) {
                    if (sess.tenantId === session.tenantId) {
                        sess.is_default = false;
                    }
                }
            }

            session.is_default = isDefault;
            dbData.isDefault = isDefault;
        }

        if (data.allowed_queue_ids !== undefined) {
            session.allowed_queue_ids = data.allowed_queue_ids;
            dbData.allowedQueueIds = data.allowed_queue_ids;
        }

        if (data.default_queue_id !== undefined) {
            session.default_queue_id = data.default_queue_id || undefined;
            dbData.defaultQueueId = data.default_queue_id || null;
        }

        if (Object.keys(dbData).length > 0) {
            await (this.prisma as any).whatsAppSession.update({
                where: { id },
                data: dbData
            });
        }

        return this.toPublicSession(session);
    }

    async getSessionQR(id: string, tenantId?: string) {
        const session = this.sessions.get(id);
        if (!session) return undefined;
        
        if (tenantId && session.tenantId !== tenantId) {
            throw new Error('Unauthorized access to session QR');
        }
        
        return session.qr_code;
    }

    async connectSession(id: string, options: { forceNewQr?: boolean } = {}) {
        let session = this.sessions.get(id);

        if (!session) {
            this.logger.warn(`[${id}] Session not in memory. Syncing...`);
            const dbSession = await (this.prisma as any).whatsAppSession.findUnique({ where: { id } });
            if (!dbSession) {
                this.logger.error(`[${id}] Session not found in DB either.`);
                return;
            }
            session = {
                id: dbSession.id,
                name: dbSession.name,
                status: 'disconnected',
                api_type: this.normalizeProvider(dbSession.apiType),
                is_default: dbSession.isDefault || false,
                api_url: dbSession.apiUrl,
                api_key: dbSession.apiKey,
                tenantId: dbSession.tenantId
            };
            this.sessions.set(id, session);
        } else if (session.api_type === undefined) {
            const dbSession = await (this.prisma as any).whatsAppSession.findUnique({ where: { id } });
            if (dbSession) {
                session.api_type = this.normalizeProvider(dbSession.apiType);
                session.is_default = dbSession.isDefault || false;
                session.api_url = dbSession.apiUrl;
                session.api_key = dbSession.apiKey;
            } else {
                session.api_type = 'baileys';
                session.is_default = false;
            }
        }

        const provider = this.normalizeProvider(session.api_type);
        session.api_type = provider;

        if (provider === 'evolution') {
            await this.connectEvolutionSession(id);
            return this.toPublicSession(session);
        }

        this.logger.log(`[${id}] connectSession called. Status: ${session.status}`);

        if (session.status === 'connected' && !options.forceNewQr) return this.toPublicSession(session);

        if (session.status === 'connecting' && session.socket && !options.forceNewQr) {
            this.logger.log(`[${id}] Connection already in progress with active socket. Skipping.`);
            return this.toPublicSession(session);
        }

        session.status = 'connecting';
        session.qr_code = undefined;

        if (session.socket) {
            this.logger.log(`[${id}] Cleaning up old socket before new attempt...`);
            try {
                session.socket.ev.removeAllListeners('connection.update');
                session.socket.end(undefined);
            } catch (e) { }
            session.socket = undefined;
        }

        const engineProvider = this.getLocalEngineProvider(provider);
        const authPath = this.getLocalAuthPath(provider, id);
        this.logger.log(`[${id}] Using auth path: ${authPath}`);

        try {
            if (!fs.existsSync(authPath)) {
                fs.mkdirSync(authPath, { recursive: true });
            }

            if (options.forceNewQr && fs.existsSync(authPath)) {
                this.logger.log(`[${id}] Force QR requested. Cleaning auth files at ${authPath}`);
                fs.rmSync(authPath, { recursive: true, force: true });
                fs.mkdirSync(authPath, { recursive: true });
            }

            this.logger.log(`[${id}] Starting WASocket at ${authPath}`);
            const auth = engineProvider === 'baileys'
                ? await useBaileysMultiFileAuthState(authPath)
                : await useWhaileysMultiFileAuthState(authPath);
            const { state, saveCreds } = auth;

            this.logger.log(`[${id}] Creating ${provider} WASocket instance with ${engineProvider} engine...`);
            const socketOptions: any = {
                auth: {
                    creds: state.creds,
                    keys: makeCacheableSignalKeyStore(state.keys as any, pino({ level: 'silent' }) as any)
                },
                version: [2, 3000, 1040156871],
                browser: ['Pluggor', 'Desktop', '1.0.0'],
                printQRInTerminal: false,
                logger: pino({ level: 'error' }) as any,
                connectTimeoutMs: 60000,
                defaultQueryTimeoutMs: 60000,
                keepAliveIntervalMs: 30000,
                qrTimeout: 60000
            };
            const sock: any = engineProvider === 'baileys'
                ? makeBaileysSocket(socketOptions)
                : makeWhaileysSocket(socketOptions as any);

            session.socket = sock;

            sock.ev.on('creds.update', () => {
                this.logger.debug(`[${id}] Credentials updated`);
                saveCreds();
            });

            sock.ev.on('connection.update', async (update) => {
                const { connection, lastDisconnect, qr } = update;

                if (qr) {
                    this.logger.log(`[${id}] >> QR CODE RECEIVED <<`);
                    session.qr_code = qr;
                    session.status = 'qr_ready';
                    this.whatsappMetrics.incrementQrGenerated();
                    this.whatsappMetrics.incrementSessionQrReady();
                    this.whatsappGateway.notifyStatusUpdate(session.tenantId || 'default', {
                        sessionId: id,
                        status: 'qr_ready',
                        qrCode: qr
                    });
                }

                if (connection === 'close') {
                    const error = lastDisconnect?.error as any;
                    const statusCode = error?.output?.statusCode || error?.code || 'NONE';
                    this.logger.warn(`[${id}] Connection closed. Status: ${statusCode}`);

                    session.socket = undefined;
                    session.qr_code = undefined;
                    session.status = 'disconnected';
                    this.whatsappMetrics.incrementSessionDisconnected();
                    this.whatsappMetrics.recordDisconnectReason(String(statusCode));

                    this.whatsappGateway.notifyStatusUpdate(session.tenantId || 'default', {
                        sessionId: id,
                        status: 'disconnected'
                    });

                    const loggedOutCode = engineProvider === 'baileys' ? BaileysDisconnectReason.loggedOut : WhaileysDisconnectReason.loggedOut;
                    const forbiddenCode = engineProvider === 'baileys' ? BaileysDisconnectReason.forbidden : WhaileysDisconnectReason.forbidden;
                    const badSessionCode = engineProvider === 'baileys' ? BaileysDisconnectReason.badSession : WhaileysDisconnectReason.badSession;
                    const mustResetAuth = statusCode === loggedOutCode || statusCode === forbiddenCode || statusCode === badSessionCode || statusCode === 401 || statusCode === 403 || statusCode === 405;
                    const shouldReconnect = !mustResetAuth;

                    if (mustResetAuth) {
                        this.logger.warn(`[${id}] Session logged out, forbidden or rejected. Cleaning up auth files at ${authPath}`);
                        try {
                            if (fs.existsSync(authPath)) {
                                fs.rmSync(authPath, { recursive: true, force: true });
                            }
                        } catch (err) {
                            this.logger.error(`[${id}] Failed to clean up auth files: ${err.message}`);
                        }
                        await (this.prisma as any).whatsAppSession.update({
                            where: { id },
                            data: { status: 'disconnected', qrCode: null }
                        }).catch(e => this.logger.error(`[${id}] DB Update Error: ${e.message}`));
                    } else if (shouldReconnect) {
                        this.logger.log(`[${id}] Scheduling reconnect...`);
                        this.whatsappMetrics.incrementReconnectAttempt();
                        setTimeout(() => this.connectSession(id), 5000);
                    }
                } else if (connection === 'open') {
                    this.logger.log(`[${id}] >> CONNECTED <<`);
                    session.status = 'connected';
                    session.qr_code = undefined;
                    session.phone_number = sock.user?.id?.split(':')[0] || 'Unknown';
                    session.business_name = sock.user?.name || 'WhatsApp User';
                    this.whatsappMetrics.incrementSessionConnected();

                    await (this.prisma as any).whatsAppSession.update({
                        where: { id },
                        data: {
                            status: 'connected',
                            phoneNumber: session.phone_number,
                            businessName: session.business_name
                        }
                    }).catch(e => this.logger.error(`[${id}] DB Update Error: ${e.message}`));

                    this.whatsappGateway.notifyStatusUpdate(session.tenantId || 'default', {
                        sessionId: id,
                        status: 'connected',
                        phone_number: session.phone_number,
                        business_name: session.business_name
                    });

                    this.syncAllGroupNames(id).catch(err => {
                        this.logger.error(`[${id}] Failed to sync group names: ${err.message}`);
                    });
                }
            });

            sock.ev.on('contacts.upsert', async (contacts: any[]) => {
                if (contacts.length > 50) {
                    this.logger.warn(`[${id}] [MassiveSyncDetected] Received ${contacts.length} contacts in contacts.upsert. Suppressing mass operational sync.`);
                }
                
                if (!this.lidPhoneMaps.has(id)) {
                    this.lidPhoneMaps.set(id, new Map());
                }
                const lidMap = this.lidPhoneMaps.get(id)!;
                const session = this.sessions.get(id);
                
                for (const contact of contacts) {
                    if (!contact.id) continue;
                    if (!this.coalesceEvent(`contacts.upsert:${id}`, contact.id)) continue;

                    let lidJid: string | null = null;
                    let phoneJid: string | null = null;
                    
                    if (contact.lid && typeof contact.lid === 'string' && contact.id?.endsWith('@s.whatsapp.net')) {
                        lidJid = contact.lid;
                        phoneJid = contact.id;
                        lidMap.set(lidJid, phoneJid);
                        recordIdentityRuntimeWarning({
                            code: 'phone_keyed_identity_cache',
                            message: 'Runtime maintains a transport compatibility map that must remain outside domain ownership.',
                            scope: 'WhatsappService.contacts.upsert',
                            tenantId: session?.tenantId,
                            sessionId: id,
                            featureFlag: 'identity_governance_soft_enforcement',
                            metadata: { cache: 'lidPhoneMaps', keyShape: 'lidJid', valueShape: 'phoneJid' },
                        });
                        this.logger.debug(`[${id}] LID cache: ${lidJid} → ${phoneJid}`);
                    }
                    if (contact.id?.endsWith('@lid') && contact.lid?.endsWith('@s.whatsapp.net')) {
                        lidJid = contact.id;
                        phoneJid = contact.lid;
                        lidMap.set(lidJid, phoneJid);
                        recordIdentityRuntimeWarning({
                            code: 'phone_keyed_identity_cache',
                            message: 'Runtime maintains a transport compatibility map that must remain outside domain ownership.',
                            scope: 'WhatsappService.contacts.upsert',
                            tenantId: session?.tenantId,
                            sessionId: id,
                            featureFlag: 'identity_governance_soft_enforcement',
                            metadata: { cache: 'lidPhoneMaps', keyShape: 'lidJid', valueShape: 'phoneJid' },
                        });
                    }

                    // A gravação em lote de atualização LID->Phone e a reidratação/upsert 
                    // de contatos foi removida daqui por diretriz arquitetural (proibição de sync massivo).
                    // As atualizações operacionais devem ocorrer apenas sob demanda (handleIncomingMessage).
                }
            });

            sock.ev.on('contacts.update', async (updates: any[]) => {
                if (updates.length > 50) {
                    this.logger.warn(`[${id}] [MassiveSyncDetected] Received ${updates.length} contacts in contacts.update. Suppressing mass operational sync.`);
                }
                
                // A atualização em lote de avatar/perfil foi removida daqui por diretriz arquitetural 
                // (proibição de sync massivo autônomo).
                for (const update of updates) {
                    if (update.id) {
                        this.coalesceEvent(`contacts.update:${id}`, update.id);
                    }
                }
                // Identidades e contatos serão atualizados dinamicamente nos fluxos operacionais (ex: recebimento de msg).
            });

            sock.ev.on('groups.update', async (updates) => {
                const tenantId = session?.tenantId || 'default';
                for (const update of updates) {
                    if (update.id) {
                        this.groupsService.invalidateCache(tenantId, update.id);
                    }
                }
            });

            sock.ev.on('group-participants.update', async (update) => {
                const tenantId = session?.tenantId || 'default';
                if (update.id) {
                    this.groupsService.invalidateCache(tenantId, update.id);
                }
            });

            sock.ev.on('messages.upsert', async ({ messages, type }) => {
                // ── BAILEYS INSPECTOR (DEV) ────────────────────────────────────────
                // Ativado via: ENABLE_BAILEYS_INSPECTOR=true no .env do backend
                // Captura o payload cru ANTES de qualquer filtro ou transformação
                if (process.env.ENABLE_BAILEYS_INSPECTOR === 'true') {
                    const tenantId = this.sessions.get(id)?.tenantId || 'unknown';
                    for (const msg of messages) {
                        const topKeys = msg.message ? Object.keys(msg.message) : [];
                        this.logger.warn(`[BaileysInspector] messages.upsert | type=${type} | MsgId=${msg.key?.id} | fromMe=${msg.key?.fromMe} | jid=${msg.key?.remoteJid} | keys=[${topKeys.join(',')}]`);
                        this.whatsappGateway.notifyBaileysRawEvent(tenantId, 'messages.upsert', { type, msg });
                        // Dump para arquivo (rotacionado a cada 500 mensagens por sessão)
                        try {
                            const fs = require('fs');
                            const path = require('path');
                            const dumpDir = path.join(process.cwd(), 'baileys-inspector');
                            if (!fs.existsSync(dumpDir)) fs.mkdirSync(dumpDir, { recursive: true });
                            const dumpFile = path.join(dumpDir, `${id}_messages_upsert.jsonl`);
                            const entry = JSON.stringify({ ts: new Date().toISOString(), type, msg }) + '\n';
                            fs.appendFileSync(dumpFile, entry, 'utf8');
                            // Rotaciona se > 2MB
                            const stat = fs.statSync(dumpFile);
                            if (stat.size > 2 * 1024 * 1024) {
                                fs.renameSync(dumpFile, dumpFile.replace('.jsonl', `_${Date.now()}.jsonl`));
                            }
                        } catch { /* non-fatal */ }
                    }
                }
                // ── /BAILEYS INSPECTOR ─────────────────────────────────────────────

                if (type === 'notify' || type === 'append') {
                    for (const msg of messages) {
                        // Instrumentação de Auditoria de Status (Sprint 4 - Fase 1)
                        const isStatusPost = msg.key?.remoteJid === 'status@broadcast';
                        const realMsg = this.getRealMessage(msg.message) as any;
                        let contextInfo: any = null;
                        if (realMsg) {
                            const keys = Object.keys(realMsg);
                            const msgTypeKey = keys.find(k => k !== 'messageContextInfo' && k !== 'senderKeyDistributionMessage');
                            if (msgTypeKey) {
                                contextInfo = realMsg[msgTypeKey]?.contextInfo;
                            }
                        }
                        const isStatusReply = contextInfo?.remoteJid === 'status@broadcast';
                        const isReactionToStatus = realMsg?.reactionMessage?.key?.remoteJid === 'status@broadcast';
                        const isStatusRevoke = (
                            (msg.key?.remoteJid === 'status@broadcast' && realMsg?.protocolMessage &&
                             (realMsg.protocolMessage.type === 'REVOKE' || realMsg.protocolMessage.type === 0 || String(realMsg.protocolMessage.type).toLowerCase() === 'revoke'))
                            ||
                            (realMsg?.protocolMessage?.key?.remoteJid === 'status@broadcast' &&
                             (realMsg.protocolMessage.type === 'REVOKE' || realMsg.protocolMessage.type === 0 || String(realMsg.protocolMessage.type).toLowerCase() === 'revoke'))
                        );

                        if (isStatusPost || isStatusReply || isReactionToStatus || isStatusRevoke) {
                            const tenantId = this.sessions.get(id)?.tenantId || 'system';
                            const eventType = isStatusRevoke ? 'STATUS_REVOKE' : (isReactionToStatus ? 'STATUS_REACTION' : (isStatusPost ? 'STATUS_POST' : 'STATUS_REPLY'));
                            
                            // SE for um POST de status nosso (fromMe === true), e tiver mídia, baixar e salvar localmente
                            if (eventType === 'STATUS_POST' && msg.key?.fromMe === true && realMsg) {
                                const isMedia = realMsg.imageMessage || realMsg.videoMessage;
                                if (isMedia) {
                                    try {
                                        const mediaType = realMsg.imageMessage ? 'image' : 'video';
                                        const contentObj = realMsg.imageMessage || realMsg.videoMessage;
                                        const mimeType = contentObj.mimetype || (mediaType === 'image' ? 'image/jpeg' : 'video/mp4');
                                        
                                        const dummyMsg = {
                                            key: {
                                                id: msg.key.id,
                                                remoteJid: 'status@broadcast',
                                                fromMe: false
                                            },
                                            message: realMsg
                                        };

                                        const buffer = await downloadMediaMessage(
                                            dummyMsg as any,
                                            'buffer',
                                            {},
                                            {
                                                logger: this.logger as any,
                                                reuploadRequest: async (m) => m
                                            }
                                        );
                                        
                                        const ext = mimeType.split('/')[1] || (mediaType === 'image' ? 'jpeg' : 'mp4');
                                        const filename = `status_${msg.key.id}.${ext}`;
                                        
                                        const savedMedia = await this.mediaStorageService.saveMedia(
                                            tenantId,
                                            this.sessions.get(id)?.name || id,
                                            'status',
                                            buffer as Buffer,
                                            filename,
                                            mimeType
                                        );

                                        if (realMsg.imageMessage) {
                                            realMsg.imageMessage.url = savedMedia.url;
                                        } else if (realMsg.videoMessage) {
                                            realMsg.videoMessage.url = savedMedia.url;
                                        }
                                    } catch (err: any) {
                                        this.logger.error(`[StatusAudit] Erro ao baixar mídia do status próprio: ${err.message}`);
                                    }
                                }
                            }

                            const inferDeviceFromMsgId = (msgId: string): string => {
                                if (!msgId) return 'unknown';
                                if (msgId.startsWith('3A') && msgId.length === 20) return 'ios';
                                if (msgId.startsWith('3EB0')) return 'web';
                                if (msgId.length === 32) return 'android';
                                return 'multi-device';
                            };
                            
                            const device = inferDeviceFromMsgId(msg.key?.id || '');
                            try {
                                let alreadyExists = false;
                                if (eventType === 'STATUS_POST') {
                                    const lastHour = new Date(Date.now() - 60 * 60 * 1000);
                                    const recentPosts = await (this.prisma as any).whatsAppStatusAuditEvent.findMany({
                                        where: {
                                            tenantId,
                                            eventType: 'STATUS_POST',
                                            receivedAt: { gte: lastHour }
                                        }
                                    });
                                    alreadyExists = recentPosts.some((p: any) => p.payload?.key?.id === msg.key?.id);
                                }

                                if (!alreadyExists) {
                                    const createdEvent = await (this.prisma as any).whatsAppStatusAuditEvent.create({
                                        data: {
                                            tenantId,
                                            eventType,
                                            device,
                                            payload: JSON.parse(JSON.stringify(msg))
                                        }
                                    });
                                    this.logger.log(`[StatusAudit] Evento de ${eventType} registrado com sucesso (MsgId: ${msg.key?.id}, Device: ${device})`);
                                    
                                    // Notificar alteração de status via websocket para atualização em tempo real
                                    this.whatsappGateway.notifyWhatsappStatusUpdate(tenantId, {
                                        eventType,
                                        sessionId: id,
                                        statusId: msg.key?.id,
                                        event: createdEvent
                                    });
                                } else {
                                    this.logger.log(`[StatusAudit] Evento de ${eventType} já registrado anteriormente. Pulando. (MsgId: ${msg.key?.id})`);
                                }
                            } catch (auditErr: any) {
                                this.logger.error(`[StatusAudit] Erro ao gravar auditoria de status: ${auditErr.message}`);
                            }
                        }

                        if (msg.message || msg.viewOnce === true || msg.messageContextInfo?.viewOnce === true) {
                            this.whatsappMetrics.incrementMessagesReceived();
                            try {
                                await this.handleIncomingMessage(id, msg, type as 'notify' | 'append');
                            } catch (e) {
                                this.logger.error(`[${id}] Message Error: ${e.message}`);
                            }
                        }
                    }
                }
            });

            sock.ev.on('messages.update', async (updates) => {
                for (const update of updates) {
                    
                    const statusVal = update.update?.status;
                    if (statusVal !== undefined && statusVal !== null) {
                        let mappedStatus: 'pending' | 'sent' | 'delivered' | 'read' = 'pending';
                        if (statusVal === 0 || statusVal === 1) {
                            mappedStatus = 'pending';
                        } else if (statusVal === 2) {
                            mappedStatus = 'sent';
                        } else if (statusVal === 3) {
                            mappedStatus = 'delivered';
                        } else if (statusVal === 4 || statusVal === 5) {
                            mappedStatus = 'read';
                        }

                        const msgId = update.key.id;
                        const tenantId = session?.tenantId || 'default';
                        
                        if (msgId) {
                            try {
                                // Atualizar tabela Message
                                await (this.prisma as any).message.updateMany({
                                    where: { messageId: msgId, tenantId },
                                    data: { status: mappedStatus }
                                });

                                // Atualizar tabela WhatsAppTicketMessage e buscar o ticket para emitir via socket
                                await (this.prisma as any).whatsAppTicketMessage.updateMany({
                                    where: { externalMessageId: msgId, tenantId },
                                    data: { status: mappedStatus }
                                });

                                // Buscar o ticket/conversa associada para emitir o socket
                                const ticketMsg = await (this.prisma as any).whatsAppTicketMessage.findFirst({
                                    where: { externalMessageId: msgId, tenantId },
                                    select: { 
                                        id: true, 
                                        ticket: { select: { id: true, conversationId: true } }
                                    }
                                });
                                
                                // Buscar o isGroup da tabela mod_pluggor_whatsapp_conversations
                                const conv = await (this.prisma as any).mod_pluggor_whatsapp_conversations.findFirst({
                                    where: { id: ticketMsg?.ticket?.conversationId, tenantId },
                                    select: { isGroup: true }
                                });
                                const isGroup = conv?.isGroup || false;

                                if (ticketMsg?.ticket) {
                                    this.whatsappGateway.notifyMessageStatus(
                                        tenantId,
                                        ticketMsg.ticket.conversationId || '',
                                        ticketMsg.ticket.isGroup || false,
                                        {
                                            messageId: ticketMsg.id,
                                            externalMessageId: msgId,
                                            status: mappedStatus,
                                        }
                                    );
                                }
                                
                                this.logger.debug(`[WHATSAPP_STATUS] Updated message ${msgId} status to: ${mappedStatus}`);
                            } catch (e) {
                                this.logger.error(`Error updating message status in messages.update: ${e.message}`);
                            }
                        }
                    }

                    if (update.update?.message) {
                        const protocolMsgId = update.key.id;
                        if (!protocolMsgId) continue;
                        
                        const editedMsg = this.getRealMessage(update.update.message as any);
                        const messageContent = editedMsg?.conversation || editedMsg?.extendedTextMessage?.text;
                        if (!messageContent) continue;
                        
                        this.logger.debug(`[WHATSAPP_EDIT] Extracted from messages.update: ${messageContent} for ID: ${protocolMsgId}`);

                        const original = await (this.prisma as any).message.findFirst({
                            where: { messageId: protocolMsgId, tenantId: session.tenantId }
                        });
                        if (original) {
                            await (this.prisma as any).message.updateMany({
                                where: { messageId: protocolMsgId, tenantId: session.tenantId },
                                data: { content: messageContent }
                            });
                        }
                        
                        const originalTicketMsg = await (this.prisma as any).whatsAppTicketMessage.findFirst({
                            where: { externalMessageId: protocolMsgId, tenantId: session.tenantId }
                        });
                        if (originalTicketMsg) {
                            const ticketHistory = originalTicketMsg.editHistory ? (Array.isArray(originalTicketMsg.editHistory) ? originalTicketMsg.editHistory : []) : [];
                            ticketHistory.push({ content: originalTicketMsg.editedContent || originalTicketMsg.content, editedAt: new Date() });
                            await (this.prisma as any).whatsAppTicketMessage.updateMany({
                                where: { externalMessageId: protocolMsgId, tenantId: session.tenantId },
                                data: { editedContent: messageContent, editedAt: new Date(), editHistory: ticketHistory }
                            });
                            this.logger.debug(`[WHATSAPP_EDIT] Successfully updated history for ${protocolMsgId}`);
                        }
                    }
                }
            });

            // ── PRESENCE (Digitando / Gravando) ──────────────────────────────────
            // Quando um contato começa a digitar ou gravar áudio, o Baileys emite
            // presence.update. Buscamos o ticket aberto para aquele contato e
            // notificamos o frontend via socket com o evento 'presence_update'.
            sock.ev.on('presence.update', async ({ id: remoteJid, presences }) => {
                try {
                    const presenceValue: string = (presences[remoteJid] as any)?.lastKnownPresence;
                    if (!presenceValue) return; // ignora sem presença definida

                    const tenantId = session?.tenantId || 'default';

                    // O JID do Baileys pode ser "5511999@s.whatsapp.net" ou um @g.us para grupos.
                    // Na tabela Conversation, grupos usam altJid e individuais usam contactPhone
                    // (sem sufixo). Procuramos a conversa pelo altJid ou pelo número normalizado.
                    const normalizedPhone = remoteJid.split('@')[0];

                    const conversation = await this.prisma.conversation.findFirst({
                        where: {
                            tenantId,
                            OR: [
                                { altJid: remoteJid },
                                { contactPhone: normalizedPhone },
                            ],
                        },
                        select: { id: true },
                    });
                    if (!conversation) return;

                    // Busca ticket aberto para essa conversa
                    const ticket = await this.prisma.whatsAppTicket.findFirst({
                        where: {
                            conversationId: conversation.id,
                            tenantId,
                            status: { in: ['BOT', 'PENDENTE', 'EM_ATENDIMENTO', 'AGUARDANDO_CLIENTE', 'AGUARDANDO_SETOR'] },
                        },
                        select: { id: true },
                    });
                    if (!ticket) return;

                    this.whatsappGateway.notifyPresence(tenantId, String(ticket.id), presenceValue);
                    this.logger.debug(`[PRESENCE] tenant=${tenantId} ticket=${ticket.id} presence=${presenceValue}`);
                } catch (e) {
                    this.logger.debug(`[PRESENCE] Error processing presence.update: ${e.message}`);
                }
            });

            return this.toPublicSession(session);
        } catch (error) {
            this.logger.error(`[${id}] Connection Error: ${error.message}`);
            session.status = 'disconnected';
            session.socket = undefined;
        }

        return this.toPublicSession(session);
    }

    private normalizeEvolutionBaseUrl(apiUrl?: string) {
        return (apiUrl || '').trim().replace(/\/+$/, '');
    }

    /**
     * Recebe o evento interno 'whatsapp.agent_presence' publicado pelo gateway
     * quando o agente começa a digitar/gravar, e envia o presence update ao
     * contato via Baileys (wbot.sendPresenceUpdate).
     */
    @OnEvent('whatsapp.agent_presence', { async: true })
    async handleAgentPresenceEvent(payload: { tenantId: string; ticketId: string; presence: string }) {
        try {
            const { tenantId, ticketId, presence } = payload;

            const ticket = await this.prisma.whatsAppTicket.findFirst({
                where: { id: ticketId, tenantId },
                include: { conversation: true },
            });

            if (!ticket?.conversation?.sessionId) return;

            const sessionId = ticket.conversation.sessionId;
            const session = this.sessions.get(sessionId);
            if (!session?.socket) return;

            // Resolução do JID: grupos usam altJid, individuais usam contactPhone@s.whatsapp.net
            const conv = ticket.conversation as any;
            let jid: string = conv.altJid || '';
            if (!jid && conv.contactPhone) {
                const phone = String(conv.contactPhone).replace(/\D/g, '');
                jid = `${phone}@s.whatsapp.net`;
            }
            if (!jid) return;

            await session.socket.sendPresenceUpdate(presence as any, jid);
            this.logger.debug(`[AGENT_PRESENCE] Sent ${presence} to ${jid} via session ${sessionId}`);
        } catch (e) {
            this.logger.debug(`[AGENT_PRESENCE] Error: ${e.message}`);
        }
    }

    private extractEvolutionQr(payload: any): string | undefined {
        return payload?.qrcode?.base64
            || payload?.qrcode?.code
            || payload?.qrcode
            || payload?.base64
            || payload?.code
            || payload?.qr
            || payload?.qrCode
            || payload?.data?.qrcode?.base64
            || payload?.data?.qrcode?.code
            || payload?.data?.qrcode
            || payload?.data?.base64
            || payload?.data?.code
            || payload?.data?.qr
            || payload?.data?.qrCode;
    }

    private async connectEvolutionSession(id: string) {
        const session = this.sessions.get(id);
        if (!session) return undefined;

        session.status = 'connecting';
        session.qr_code = undefined;

        const baseUrl = this.normalizeEvolutionBaseUrl(session.api_url);
        if (!baseUrl || !session.api_key) {
            session.status = 'disconnected';
            throw new Error('Evolution API URL and API key are required');
        }

        const instanceName = session.id;
        const headers = {
            apikey: session.api_key,
            'Content-Type': 'application/json'
        };

        try {
            await axios.post(`${baseUrl}/instance/create`, {
                instanceName,
                qrcode: true,
                integration: 'WHATSAPP-BAILEYS'
            }, { headers }).catch((error) => {
                const status = error?.response?.status;
                if (status !== 400 && status !== 403 && status !== 409) {
                    throw error;
                }
                this.logger.warn(`[Evolution - ${id}] Instance create returned ${status}; continuing to connect.`);
            });

            const response = await axios.get(`${baseUrl}/instance/connect/${instanceName}`, { headers });
            const qr = this.extractEvolutionQr(response.data);
            const state = response.data?.instance?.state || response.data?.state || response.data?.data?.state;

            if (String(state || '').toLowerCase() === 'open') {
                session.status = 'connected';
                session.qr_code = undefined;
            } else if (qr) {
                session.status = 'qr_ready';
                session.qr_code = qr;
            } else {
                session.status = 'connecting';
            }

            await (this.prisma as any).whatsAppSession.update({
                where: { id },
                data: {
                    status: session.status,
                    qrCode: session.qr_code || null
                }
            }).catch(e => this.logger.error(`[Evolution DB Error]: ${e.message}`));

            return this.toPublicSession(session);
        } catch (error: any) {
            this.logger.error(`[Evolution - ${id}] Connection Error: ${error.message}`);
            session.status = 'disconnected';
            session.qr_code = undefined;
            await (this.prisma as any).whatsAppSession.update({
                where: { id },
                data: { status: 'disconnected', qrCode: null }
            }).catch(e => this.logger.error(`[Evolution DB Error]: ${e.message}`));
            throw error;
        }
    }

    private getRealMessage(m: proto.IMessage | null | undefined): proto.IMessage | null | undefined {
        if (!m) return m;
        if (m.ephemeralMessage) return this.getRealMessage(m.ephemeralMessage.message);
        if (m.viewOnceMessage) return this.getRealMessage(m.viewOnceMessage.message);
        if (m.viewOnceMessageV2) return this.getRealMessage(m.viewOnceMessageV2.message);
        if (m.documentWithCaptionMessage) return this.getRealMessage(m.documentWithCaptionMessage.message);
        if ((m as any).editedMessage) return this.getRealMessage((m as any).editedMessage.message);
        if ((m as any).deviceSentMessage) return this.getRealMessage((m as any).deviceSentMessage.message);
        return m;
    }

    private async updateContactName(sessionId: string, tenantId: string, contactId: string, pushName: string) {
        if (!contactId || !pushName) return;
        if (!contactId.endsWith('@s.whatsapp.net')) return;

        const phone = normalizeContactPhone(contactId);
        if (!phone || pushName === phone) return;

        try {
            const contact = await this.identityResolutionService.resolveContact({
                tenantId,
                identity: contactId,
                initialData: { name: pushName }
            });
            const conversation = await (this.prisma as any).conversation.findFirst({
                where: contact?.id
                    ? { tenantId, sessionId, contactId: contact.id }
                    : { tenantId, sessionId, contactPhone: phone }
            });

            if (conversation) {
                if (!conversation.contactName || conversation.contactName === phone || conversation.contactName !== pushName) {
                    await (this.prisma as any).conversation.update({
                        where: { id: conversation.id },
                        data: { contactName: pushName }
                    });

                    await (this.prisma as any).whatsAppTicket.updateMany({
                        where: { conversationId: conversation.id, status: { not: 'FINALIZADO' } },
                        data: { contactName: pushName }
                    });

                    this.logger.log(`[WhatsappService] Updated contact name for ${phone}: "${pushName}"`);
                }
            }
        } catch (err) {
            this.logger.error(`[WhatsappService] Error updating contact name for ${phone}: ${err.message}`);
        }
    }

    private async handleIncomingMessage(sessionId: string, rawMsg: any, upsertType: string = 'notify') {
        const isViewOnceWithoutMessage = !rawMsg.message && (rawMsg.viewOnce === true || rawMsg.messageContextInfo?.viewOnce === true);
        if (!rawMsg.message && !isViewOnceWithoutMessage) return;

        // Fase 1: Sanitização Recursiva de Identidade
        const { sanitizedMessage: msg, identityContext } = IdentitySanitizer.sanitizeIdentityEverywhere(rawMsg);

        let remoteJid = identityContext.transportJid;
        const isGroupMessageInit = remoteJid.endsWith('@g.us');
        
        // Se temos a identidade canônica (o PN real via libzapitu-rf) e NÃO é um grupo,
        // então a "conversa" e o "contato principal" devem ser o PN real!
        if (!isGroupMessageInit && identityContext.canonicalJid) {
            remoteJid = identityContext.canonicalJid;
        }

        if (!remoteJid || remoteJid === 'status@broadcast') return;

        const session = this.sessions.get(sessionId);
        const tenantId = session?.tenantId || 'default';
        const ownJidRaw = session?.socket?.user?.id;
        const ownJid = ownJidRaw ? normalizeJid(ownJidRaw) : null;
        const isFromMe = msg.key.fromMe || false;

        if (ownJid && normalizeJid(remoteJid) === ownJid) {
            // Se for o próprio número (Note to Self), só processa se foi enviado por nós (isFromMe)
            // e se tiver um payload de mensagem real (ignora syncs/system events de linked devices).
            if (!isFromMe) return;
            const realMsgCheck = this.getRealMessage(rawMsg.message);
            if (!realMsgCheck?.conversation && !realMsgCheck?.extendedTextMessage && 
                !realMsgCheck?.imageMessage && !realMsgCheck?.videoMessage && 
                !realMsgCheck?.audioMessage && !realMsgCheck?.documentMessage && 
                !realMsgCheck?.stickerMessage && !realMsgCheck?.locationMessage) {
                return;
            }
        }

        const pushName = msg.pushName;
        const messageTimestamp = typeof msg.messageTimestamp === 'number'
            ? new Date(msg.messageTimestamp * 1000)
            : new Date();

        const messageSecret = msg.messageContextInfo?.messageSecret || msg.message?.messageContextInfo?.messageSecret;
        if (messageSecret) {
            this.messageSecretsCache.set(`${sessionId}:${msg.key.id}`, Buffer.from(messageSecret));
            if (this.messageSecretsCache.size > 2000) {
                const keys = Array.from(this.messageSecretsCache.keys());
                for (let i = 0; i < 500; i++) {
                    this.messageSecretsCache.delete(keys[i]);
                }
            }
        }

        let realMessage = this.getRealMessage(msg.message);
        if (realMessage?.protocolMessage) {
            const pType: any = realMessage.protocolMessage.type;
            const isRevoke = pType === 0 || pType === 'REVOKE' || String(pType).toLowerCase() === 'revoke';
            const isEdit = pType === 14 || pType === 'MESSAGE_EDIT' || String(pType).toLowerCase() === 'message_edit';
            
            if (!isRevoke && !isEdit) {
                // Ignorar mensagens de protocolo de sincronização/controle interno do WhatsApp
                return;
            }
        }
        let messageType = realMessage ? (Object.keys(realMessage)[0] || 'unknown') : 'unknown';

        let messageContent = '';
        if (isViewOnceWithoutMessage) {
            messageType = 'text';
            messageContent = '📷 Foto/Vídeo de Visualização Única (Abra no celular)';
        }
        let mediaUrl: string | null = null;
        let mediaMimeType: string | null = null;
        let mediaFilename: string | null = null;
        let locationData: any = null;
        let isForwarded = false;

        let quotedMsgId: string | null = null;
        let quotedMsgContent: string | null = null;
        let quotedMsgType: string | null = null;
        let quotedMsgSender: string | null = null;
        let protocolMsg: any = null;

        const isReaction = realMessage?.reactionMessage || msg.message?.reactionMessage;
        if (isReaction) {
            const reactionMsg = isReaction;
            const reactedMessageId = reactionMsg.key?.id;
            const emoji = reactionMsg.text;
            const senderJid = msg.key.fromMe ? ownJid : (msg.key.participant || msg.key.remoteJid);
            const tenantId = session?.tenantId || 'default';

            this.logger.log(`[Reaction Diagnostics] Received reaction loopback: messageId=${reactedMessageId}, tenantId=${tenantId}, senderJid=${senderJid}, emoji=${emoji}`);

            if (reactedMessageId && senderJid) {
                const normalizedSenderJid = normalizeJid(senderJid);
                try {
                    let updated = false;
                    let oldReactions = '';
                    let newReactions = '';
                    await this.prisma.$transaction(async (tx) => {
                        const rows = await tx.$queryRaw<any[]>`
                            SELECT id, content, type, reactions FROM mod_whatsapp_messages
                            WHERE message_id = ${reactedMessageId} AND tenant_id = ${tenantId}
                            FOR UPDATE
                        `;
                        if (rows.length === 0) {
                            this.logger.warn(`[Reaction Diagnostics] Target message not found in mod_whatsapp_messages: messageId=${reactedMessageId}, tenantId=${tenantId}`);
                            return;
                        }
                        const targetMsg = rows[0];

                        let reactions: Record<string, string> = {};
                        if (targetMsg.reactions && typeof targetMsg.reactions === 'object') {
                            reactions = targetMsg.reactions as Record<string, string>;
                        }
                        oldReactions = JSON.stringify(reactions);

                        const isValidEmoji = emoji && emoji.trim().length > 0;
                        if (isValidEmoji) {
                            reactions[normalizedSenderJid] = emoji;
                        } else {
                            delete reactions[normalizedSenderJid];
                        }
                        newReactions = JSON.stringify(reactions);

                        await tx.$executeRaw`
                            UPDATE mod_whatsapp_messages
                            SET reactions = ${newReactions}::jsonb
                            WHERE id = ${targetMsg.id}
                        `;

                        quotedMsgId = reactedMessageId;
                        quotedMsgContent = targetMsg.content || `[${targetMsg.type || 'Mensagem'}]`;
                        updated = true;
                    });

                    if (updated) {
                        this.logger.log(`[Reaction Diagnostics] Successfully updated reaction in database for messageId=${reactedMessageId}. oldReactions=${oldReactions}, newReactions=${newReactions}`);
                    }

                    if (!quotedMsgId) {
                        quotedMsgId = reactedMessageId;
                        quotedMsgContent = '[Mensagem]';
                    }

                    const updatedMessage = await (this.prisma as any).message.findFirst({
                        where: { messageId: reactedMessageId, tenantId },
                        include: { conversation: true }
                    });

                    if (updatedMessage) {
                        const isGroup = remoteJid.endsWith('@g.us');
                        const socketPayload = {
                            id: updatedMessage.id,
                            messageId: updatedMessage.messageId,
                            externalMessageId: updatedMessage.messageId,
                            content: updatedMessage.content,
                            type: updatedMessage.type,
                            direction: updatedMessage.isFromMe ? 'out' : 'in',
                            isFromMe: updatedMessage.isFromMe,
                            timestamp: updatedMessage.timestamp,
                            createdAt: updatedMessage.timestamp,
                            mediaUrl: updatedMessage.mediaUrl,
                            mediaMimeType: updatedMessage.mediaMimeType,
                            mediaFilename: updatedMessage.mediaFilename,
                            status: updatedMessage.status,
                            ticketId: null,
                            conversationId: updatedMessage.conversationId,
                            is_group: isGroup,
                            isGroup: isGroup,
                            reactions: updatedMessage.reactions,
                            alt_jid: remoteJid,
                            senderParticipant: msg.key.participant || null,
                            updatedAt: new Date().toISOString(),
                        };
                        
                        const ticketMsg = await this.prisma.whatsAppTicketMessage.findFirst({
                            where: { externalMessageId: reactedMessageId, tenantId },
                            select: { id: true, ticketId: true }
                        });

                        if (ticketMsg) {
                            socketPayload.id = ticketMsg.id;
                            socketPayload.ticketId = ticketMsg.ticketId;
                        } else {
                            const ticket = await this.prisma.whatsAppTicket.findFirst({
                                where: {
                                    tenantId,
                                    conversationId: updatedMessage.conversationId,
                                    status: {
                                        in: ['BOT', 'PENDENTE', 'EM_ATENDIMENTO', 'AGUARDANDO_CLIENTE', 'AGUARDANDO_SETOR']
                                    }
                                },
                                select: { id: true }
                            });
                            if (ticket) {
                                socketPayload.ticketId = ticket.id;
                            }
                        }

                        this.whatsappGateway.notifyNewMessage(tenantId, socketPayload);
                        this.logger.log(`[RealtimeEmit] Emitted reaction update for message ${reactedMessageId}`);
                    }
                } catch (e) {
                    this.logger.error(`[${sessionId}] Error processing reaction for message ${reactedMessageId}: ${e.message}`);
                }
            }
            return;
        }

        if (realMessage && realMessage.secretEncryptedMessage) {
            const secMsg = realMessage.secretEncryptedMessage;
            const isEdit = (secMsg.secretEncType as any) === 'MESSAGE_EDIT' || (secMsg.secretEncType as any) === 2;
            if (isEdit && secMsg.targetMessageKey?.id) {
                const targetId = secMsg.targetMessageKey.id;
                const session = this.sessions.get(sessionId);
                const tenantId = session?.tenantId || 'default';
                
                let originalMsg: any = null;
                let messageSecretStr: string | null = null;
                const originalTicketMsg = await (this.prisma as any).whatsAppTicketMessage.findFirst({
                    where: { externalMessageId: targetId, tenantId }
                });
                
                if (originalTicketMsg?.locationData) {
                    try {
                        const parsed = typeof originalTicketMsg.locationData === 'string' 
                            ? JSON.parse(originalTicketMsg.locationData)
                            : originalTicketMsg.locationData;
                        if (parsed) {
                            if (parsed.rawMessageInfo) {
                                originalMsg = parsed.rawMessageInfo;
                            }
                            if (parsed.messageSecret) {
                                messageSecretStr = parsed.messageSecret;
                            }
                        }
                    } catch (err) {
                        this.logger.error(`[${sessionId}] Failed to parse original locationData for E2E: ${err.message}`);
                    }
                }
                
                let secretKey: Buffer | null = null;
                const inMem = this.messageSecretsCache.get(`${sessionId}:${targetId}`);
                if (inMem) {
                    secretKey = this.unwrapSecretKey(inMem);
                } else if (originalMsg) {
                    const secret = originalMsg.message?.messageContextInfo?.messageSecret || originalMsg.messageContextInfo?.messageSecret;
                    if (secret) {
                        secretKey = this.unwrapSecretKey(secret);
                    }
                }
                
                if (!secretKey && messageSecretStr) {
                    secretKey = this.unwrapSecretKey(messageSecretStr);
                }
                
                const encPayload = secMsg.encPayload ? this.toUint8Array(secMsg.encPayload) : null;
                const encIv = secMsg.encIv ? this.toUint8Array(secMsg.encIv) : null;
                
                if (secretKey && encPayload && encIv) {
                    let candidateJidsCount = 0;
                    try {
                        const stripDevice = (jid: string) => (jid || "").replace(/:\d+(?=@)/, "");
                        const origId = originalMsg?.key?.id || targetId;
                        
                        // Collect all possible candidate JIDs for the sender/participants to bypass LID/PN discrepancies
                        const candidateJids = new Set<string>();
                        const addJid = (j: string) => {
                            if (!j) return;
                            candidateJids.add(j);
                            candidateJids.add(stripDevice(j));
                        };
                        
                        // Dynamically scan the key object for any JID format strings (remoteJid, participant, sender_pn, participant_pn, etc.)
                        const addJidsFromKey = (keyObj: any) => {
                            if (!keyObj) return;
                            for (const k of Object.keys(keyObj)) {
                                const val = keyObj[k];
                                if (typeof val === 'string' && (val.includes('@s.whatsapp.net') || val.includes('@lid') || val.includes('@g.us'))) {
                                    addJid(val);
                                }
                            }
                        };
                        
                        addJidsFromKey(originalMsg?.key);
                        addJidsFromKey(msg.key);
                        
                        // Construct JIDs from database fields of the original ticket message
                        if (originalTicketMsg?.fromPhone) {
                            const p = originalTicketMsg.fromPhone;
                            addJid(p.includes('@') ? p : `${p}@s.whatsapp.net`);
                        }
                        if (originalTicketMsg?.toPhone) {
                            const p = originalTicketMsg.toPhone;
                            addJid(p.includes('@') ? p : `${p}@s.whatsapp.net`);
                        }
                        
                        if (session.socket?.user?.id) addJid(session.socket.user.id);
                        
                        const jids = Array.from(candidateJids).filter(Boolean);
                        candidateJidsCount = jids.length;
                        
                        let decrypted = false;
                        let realDecryptedMessage: any = null;
                        let lastErr: Error | null = null;
                        
                        // Loop through combinations of origJid (j1) and modJid (j2) to find the correct derived key
                        for (const j1 of jids) {
                            for (const j2 of jids) {
                                try {
                                    const info = Buffer.concat([
                                        Buffer.from(origId),
                                        Buffer.from(j1),
                                        Buffer.from(j2),
                                        Buffer.from("Message Edit")
                                    ]);
                                    
                                    // HKDF-SHA256
                                    const prk = crypto.createHmac("sha256", new Uint8Array(32)).update(secretKey).digest();
                                    const key = crypto.createHmac("sha256", prk)
                                        .update(info)
                                        .update(Buffer.from([1]))
                                        .digest();
                                    
                                    // AES-256-GCM
                                    const tag = encPayload.slice(-16);
                                    const data = encPayload.slice(0, -16);
                                    const decipher = crypto.createDecipheriv("aes-256-gcm", key, encIv);
                                    decipher.setAuthTag(tag);
                                    
                                    const chunk = Buffer.from(decipher.update(data));
                                    const finalChunk = Buffer.from(decipher.final());
                                    const plaintext = Buffer.concat([chunk, finalChunk]);
                                    
                                    const decoded = proto.Message.decode(plaintext);
                                    realDecryptedMessage = decoded.deviceSentMessage?.message || decoded;
                                    
                                    let editedMsg = realDecryptedMessage.protocolMessage?.editedMessage || realDecryptedMessage;
                                    editedMsg = this.getRealMessage(editedMsg);
                                    
                                    const decryptedContent = editedMsg?.conversation || 
                                                             editedMsg?.extendedTextMessage?.text ||
                                                             editedMsg?.imageMessage?.caption ||
                                                             editedMsg?.videoMessage?.caption ||
                                                             editedMsg?.documentMessage?.caption ||
                                                             editedMsg?.documentWithCaptionMessage?.message?.documentMessage?.caption;
                                                             
                                    if (decryptedContent) {
                                        this.logger.log(`[${sessionId}] Successfully decrypted secret MESSAGE_EDIT for ID ${targetId} using combination: origJid=${j1}, modJid=${j2}`);
                                        
                                        messageContent = decryptedContent;
                                        messageType = 'edit';
                                        protocolMsg = {
                                            key: { id: targetId },
                                            editedMessage: realDecryptedMessage,
                                            type: 14 // MESSAGE_EDIT
                                        };
                                        msg.message = realDecryptedMessage;
                                        realMessage = this.getRealMessage(msg.message);
                                        decrypted = true;
                                        break;
                                    }
                                } catch (e) {
                                    lastErr = e;
                                }
                            }
                            if (decrypted) break;
                        }
                        
                        if (!decrypted && lastErr) {
                            throw lastErr;
                        }
                    } catch (err) {
                        this.logger.error(`[${sessionId}] Failed to decrypt secret MESSAGE_EDIT for ID ${targetId}: ${err.message}`);
                        this.logger.warn({
                            event: 'message_edit_decryption_details',
                            targetId,
                            hasOriginalMsg: !!originalMsg,
                            hasSecretKey: !!secretKey,
                            secretKeyLength: secretKey?.length,
                            hasMessageSecretStr: !!messageSecretStr,
                            candidateJids: candidateJidsCount,
                            encPayloadLength: encPayload?.length,
                            encIvLength: encIv?.length
                        });
                    }
                } else {
                    this.logger.warn(`[${sessionId}] No messageSecret found for original message ID ${targetId}, cannot decrypt edit`);
                }

                if (messageType !== 'edit') {
                    this.logger.warn(`[${sessionId}] Decryption failed for edit message ID ${targetId}. Marking edit as failed without modifying content.`);
                    if (originalTicketMsg) {
                        const originalContent = originalTicketMsg.editedContent || originalTicketMsg.content || '';
                        
                        messageContent = originalContent;
                        messageType = 'edit';
                        protocolMsg = {
                            key: { id: targetId },
                            editedMessage: {},
                            type: 14, // MESSAGE_EDIT
                            decryptFailed: true
                        };
                    }
                }
            }
        }

        // Declarado fora do bloco realMessage para ficar no escopo do create
        let richPayload: Record<string, any> | null = null;

        if (realMessage) {
            if (realMessage.conversation) {
                messageContent = realMessage.conversation;
            } else if (realMessage.extendedTextMessage) {
                messageContent = realMessage.extendedTextMessage.text || '';
            } else if (realMessage.reactionMessage) {
                messageContent = realMessage.reactionMessage.text || '';
                messageType = 'reactionMessage';
            } else if (realMessage.imageMessage) {
                messageContent = realMessage.imageMessage.caption || '[Imagem]';
                mediaMimeType = realMessage.imageMessage.mimetype || 'image/jpeg';
                mediaFilename = 'image.jpg';
                mediaUrl = realMessage.imageMessage.url || null;
            } else if (realMessage.videoMessage) {
                messageContent = realMessage.videoMessage.caption || '[Vídeo]';
                mediaMimeType = realMessage.videoMessage.mimetype || 'video/mp4';
                mediaFilename = 'video.mp4';
                mediaUrl = realMessage.videoMessage.url || null;
            } else if (realMessage.audioMessage) {
                messageContent = '[Áudio]';
                mediaMimeType = realMessage.audioMessage.mimetype || 'audio/ogg';
                mediaFilename = 'audio.ogg';
                mediaUrl = realMessage.audioMessage.url || null;
            } else if (realMessage.documentMessage) {
                mediaMimeType = realMessage.documentMessage.mimetype || 'application/octet-stream';
                mediaFilename = realMessage.documentMessage.fileName || realMessage.documentMessage.title || 'document';
                messageContent = realMessage.documentMessage.caption || mediaFilename || '[Documento]';
                mediaUrl = realMessage.documentMessage.url || null;
            } else if (realMessage.stickerMessage) {
                messageContent = '[Sticker]';
                mediaMimeType = realMessage.stickerMessage.mimetype || 'image/webp';
                mediaFilename = 'sticker.webp';
                mediaUrl = realMessage.stickerMessage.url || null;
            } else if (realMessage.protocolMessage) {
                protocolMsg = realMessage.protocolMessage;
                if (protocolMsg.type === 0 || (protocolMsg.type as any) === 'REVOKE') {
                    messageContent = '[Mensagem apagada]';
                    messageType = 'revoke';
                } else if (protocolMsg.type === 14 || (protocolMsg.type as any) === 'MESSAGE_EDIT') {
                    const editedMsg = this.getRealMessage(protocolMsg.editedMessage as any);
                    messageContent = editedMsg?.conversation || editedMsg?.extendedTextMessage?.text || '[Mensagem editada]';
                    messageType = 'edit';
                }
            } else if (realMessage.locationMessage) {
                const loc = realMessage.locationMessage;
                messageContent = '[Localização]';
                locationData = {
                    latitude: loc.degreesLatitude,
                    longitude: loc.degreesLongitude,
                    name: loc.name || null,
                    address: loc.address || null
                };
            } else if (realMessage.buttonsMessage) {
                messageContent = realMessage.buttonsMessage.contentText || '[Botões]';
            } else if (realMessage.listMessage) {
                messageContent = realMessage.listMessage.description || '[Lista]';
            } else if (realMessage.templateMessage) {
                messageContent = realMessage.templateMessage.hydratedTemplate?.hydratedContentText || '[Template]';
            }

            // ── Rich Message Type Detection (Sprint 9) ─────────────────────────────
            // Campos auxiliares que NÃO representam tipos de mensagem:
            const AUXILIARY_KEYS = [
                'messageContextInfo', 'senderKeyDistributionMessage',
                'deviceListMetadata', 'messageSecret', 'limitSharingV2',
            ];
            // Tipos reconhecidos — usados para detectar unsupported com segurança:
            const KNOWN_MESSAGE_TYPES = [
                'conversation', 'extendedTextMessage', 'imageMessage', 'videoMessage',
                'audioMessage', 'documentMessage', 'stickerMessage', 'locationMessage',
                'contactMessage', 'pollCreationMessageV3', 'eventMessage',
                'interactiveMessage', 'buttonsResponseMessage', 'templateButtonReplyMessage',
                'listResponseMessage', 'nfmReply', 'interactiveResponseMessage',
                'protocolMessage', 'reactionMessage', 'ephemeralMessage',
                'viewOnceMessage', 'productMessage', 'orderMessage',
                'buttonsMessage', 'listMessage', 'templateMessage',
            ];

            let richPayload_inner: Record<string, any> | null = null;

            if ((realMessage as any)?.pollCreationMessageV3) {
                messageType = 'poll';
                messageContent = realMessage.pollCreationMessageV3.name || '[Enquete]';
                richPayload_inner = {
                    rawType: 'pollCreationMessageV3',
                    name: realMessage.pollCreationMessageV3.name,
                    options: (realMessage.pollCreationMessageV3.options || []).map((o: any) => o.optionName),
                    selectableOptionsCount: realMessage.pollCreationMessageV3.selectableOptionsCount ?? 1,
                };
            } else if ((realMessage as any)?.eventMessage) {
                messageType = 'event';
                messageContent = `Evento: ${realMessage.eventMessage.name || ''}`;
                const evMsg = realMessage.eventMessage as any;
                richPayload_inner = {
                    rawType: 'eventMessage',
                    name: evMsg.name,
                    startTime: evMsg.startTime,
                    isCanceled: evMsg.isCanceled ?? false,
                    hasReminder: evMsg.hasReminder ?? false,
                    reminderOffsetSec: evMsg.reminderOffsetSec ?? null,
                };
                richPayload = richPayload_inner;
            } else if (realMessage?.interactiveMessage) {
                const nfm = realMessage.interactiveMessage.nativeFlowMessage;
                const hasFlow = nfm?.buttons?.some((b: any) => b.name === 'galaxy_message');
                messageType = 'interactive';
                messageContent = realMessage.interactiveMessage.body?.text ?? '[Mensagem Interativa]';
                if (hasFlow) {
                    const flowBtn = nfm.buttons.find((b: any) => b.name === 'galaxy_message');
                    // JSON.parse protegido: buttonParamsJson pode vir malformado.
                    // Uma exceção aqui derrubaria o listener inteiro.
                    let flowParams: Record<string, any> = {};
                    try {
                        flowParams = JSON.parse(flowBtn?.buttonParamsJson || '{}');
                    } catch {
                        this.logger.warn('[Flow] buttonParamsJson inválido ou malformado', {
                            messageId: msg.key?.id,
                            raw: flowBtn?.buttonParamsJson,
                        });
                    }
                    richPayload = {
                        rawType: 'interactiveMessage',
                        interactiveType: 'flow',
                        flowId: flowParams.flow_id ?? null,
                        screen: flowParams.flow_action_payload?.screen ?? null,
                        cta: flowParams.flow_cta ?? null,
                    };
                } else {
                    richPayload = {
                        rawType: 'interactiveMessage',
                        interactiveType: 'template_buttons',
                        buttons: nfm?.buttons ?? [],
                        footer: realMessage.interactiveMessage.footer?.text ?? null,
                    };
                }
            } else if ((realMessage as any)?.buttonsResponseMessage || (realMessage as any)?.templateButtonReplyMessage) {
                const resp = ((realMessage as any).buttonsResponseMessage ?? (realMessage as any).templateButtonReplyMessage) as any;
                messageType = 'interactive_reply';
                messageContent = resp.selectedDisplayText ?? resp.selectedButtonId ?? resp.selectedId ?? '[Resposta]';
                richPayload = {
                    rawType: (realMessage as any).buttonsResponseMessage ? 'buttonsResponseMessage' : 'templateButtonReplyMessage',
                    selectedId: resp.selectedButtonId ?? resp.selectedId ?? null,
                    displayText: resp.selectedDisplayText ?? null,
                };
            } else if (realMessage?.listResponseMessage) {
                messageType = 'interactive_reply';
                messageContent = realMessage.listResponseMessage.title ?? '[Resposta de Lista]';
                richPayload = {
                    rawType: 'listResponseMessage',
                    selectedId: realMessage.listResponseMessage.singleSelectReply?.selectedRowId ?? null,
                    displayText: realMessage.listResponseMessage.title ?? null,
                };
            } else if ((realMessage as any)?.nfmReply || (realMessage as any)?.interactiveResponseMessage) {
                messageType = 'flow_reply';
                messageContent = '[Formulário respondido]';
                // responseJson persistido integralmente para auditoria.
                // Política: NÃO exibir na UI, NÃO indexar, NÃO usar em buscas.
                richPayload_inner = {
                    rawType: 'nfmReply',
                    responseJson: (realMessage as any)?.nfmReply?.responseJson ?? null,
                };
            } else if (realMessage && messageType === 'unknown') {
                // Fallback seguro: só classifica como unsupported se nenhum tipo
                // conhecido for detectado. Campos auxiliares são ignorados.
                const detectedRaw = Object.keys(realMessage)
                    .filter(k => !AUXILIARY_KEYS.includes(k))
                    .find(k => !KNOWN_MESSAGE_TYPES.includes(k)) ?? null;
                if (detectedRaw) {
                    messageType = 'unsupported';
                    messageContent = '';
                    richPayload_inner = { rawType: detectedRaw };
                    this.logger.warn('[messages.upsert] Tipo de mensagem não mapeado', {
                        rawType: detectedRaw,
                        messageId: msg.key?.id,
                    });
                }
            }

            // Consolidar richPayload (inner tem precedência pois é mais específico)
            richPayload = richPayload_inner ?? richPayload;
            // ── /Rich Message Type Detection ────────────────────────────────────────

            const contextInfo = (realMessage as any)[messageType]?.contextInfo;
            if (contextInfo?.isForwarded) isForwarded = true;
            if (contextInfo?.stanzaId) {
                quotedMsgId = contextInfo.stanzaId;
                const quotedParticipant = contextInfo.participant;
                quotedMsgSender = quotedParticipant || null;

                if (contextInfo.quotedMessage) {
                    const quotedReal = contextInfo.quotedMessage;
                    const keys = Object.keys(quotedReal);
                    const msgKey = keys.find(k => k !== 'messageContextInfo' && k !== 'senderKeyDistributionMessage');
                    if (msgKey) {
                        quotedMsgType = normalizeMessageType(msgKey);
                        const contentObj = quotedReal[msgKey];
                        let captionText = '';
                        if (typeof contentObj === 'string') {
                            captionText = contentObj;
                        } else if (contentObj) {
                            captionText = contentObj.text || contentObj.caption || contentObj.conversation || '';
                        }
                        
                        quotedMsgContent = captionText;

                        // Se for imagem ou vídeo/gif, vamos tentar baixar a mídia citada do status
                        if ((quotedMsgType === 'image' || quotedMsgType === 'video') && contentObj) {
                            try {
                                const dummyMsg = {
                                    key: {
                                        id: quotedMsgId,
                                        remoteJid: 'status@broadcast',
                                        fromMe: false
                                    },
                                    message: quotedReal
                                };
                                const mimeType = contentObj.mimetype || (quotedMsgType === 'image' ? 'image/jpeg' : 'video/mp4');
                                const isGif = !!contentObj.gifPlayback || contentObj.contextInfo?.statusSourceType === 'GIF';
                                
                                const buffer = await downloadMediaMessage(
                                    dummyMsg as any,
                                    'buffer',
                                    {},
                                    {
                                        logger: this.logger as any,
                                        reuploadRequest: async (m) => m
                                    }
                                );
                                
                                const ext = mimeType.split('/')[1] || (quotedMsgType === 'image' ? 'jpeg' : 'mp4');
                                const filename = `quoted_status_${quotedMsgId}.${ext}`;
                                
                                const savedMedia = await this.mediaStorageService.saveMedia(
                                    tenantId,
                                    session?.name || sessionId,
                                    remoteJid.split('@')[0],
                                    buffer as Buffer,
                                    filename,
                                    mimeType
                                );

                                // Armazenar metadados em formato JSON em quotedMsgContent
                                quotedMsgContent = JSON.stringify({
                                    text: captionText || (quotedMsgType === 'image' ? '[Foto]' : isGif ? '[GIF]' : '[Vídeo]'),
                                    mediaUrl: savedMedia.url,
                                    mediaType: isGif ? 'gif' : quotedMsgType,
                                    mediaMimeType: mimeType
                                });
                            } catch (downloadError) {
                                this.logger.error(`Failed to download quoted message media: ${downloadError.message}`);
                                // Mantém como texto se falhar
                                quotedMsgContent = captionText || (quotedMsgType === 'image' ? '[Foto]' : '[Vídeo]');
                            }
                        }
                    }
                }

                if (!quotedMsgContent) {
                    quotedMsgContent = '[Mensagem Citada]';
                }

                if (quotedMsgSender) {
                    const normSender = normalizeJid(quotedMsgSender);
                    if (normSender === ownJid) {
                        quotedMsgSender = 'Você';
                    } else {
                        try {
                            const identity = await this.prisma.mod_pluggor_whatsapp_contact_identities.findUnique({
                                where: { tenantId_jid: { tenantId, jid: normSender } },
                                include: { contact: true }
                            });
                            const name = identity?.contact?.nomeExibicao || identity?.contact?.nomeWhatsapp;
                            if (name) {
                                quotedMsgSender = name;
                            } else {
                                quotedMsgSender = toHumanDisplayPhone(normSender) || 'Contato';
                            }
                        } catch (err) {
                            quotedMsgSender = toHumanDisplayPhone(normSender) || 'Contato';
                        }
                    }
                } else {
                    quotedMsgSender = 'Contato';
                }
            }
        }


        if (pushName && !isFromMe && remoteJid && remoteJid.endsWith('@s.whatsapp.net')) {
            await this.updateContactName(sessionId, tenantId, remoteJid, pushName);
        }

        // Sempre emitir o raw_event para a sala do tenant, o front-end filtra a exibição.
        this.whatsappGateway.notifyRawEvent(tenantId, msg);

        if (messageType === 'revoke' && protocolMsg?.key?.id) {

            await (this.prisma as any).message.updateMany({
                where: { messageId: protocolMsg.key.id, tenantId },
                data: { content: '[Mensagem apagada]' }
            });
            await (this.prisma as any).whatsAppTicketMessage.updateMany({
                where: { externalMessageId: protocolMsg.key.id, tenantId },
                data: { deleted: true, deletedAt: new Date() }
            });

            try {
                // 1. Resolver conversationId pela mensagem original usando findUnique
                const originalTicketMsg = await (this.prisma as any).whatsAppTicketMessage.findUnique({
                    where: {
                        tenantId_externalMessageId: {
                            tenantId,
                            externalMessageId: protocolMsg.key.id
                        }
                    },
                    select: { conversationId: true }
                });

                const conversationId = originalTicketMsg?.conversationId ? String(originalTicketMsg.conversationId) : null;



                // 3. Registrar erro e abortar se não encontrar o conversationId
                if (!conversationId) {
                    this.logger.error(`[${sessionId}] Failed to emit message_deleted socket event: No conversationId resolved for externalMessageId ${protocolMsg.key.id}`);
                    return;
                }

                // 2. Emitir apenas para conversationId
                const isGroup = remoteJid.endsWith('@g.us');
                this.whatsappGateway.notifyMessageDeleted(tenantId, conversationId, isGroup, protocolMsg.key.id);
            } catch (err) {

                this.logger.error(`[${sessionId}] Failed to emit message_deleted socket event: ${err.message}`);
            }
            return;
        }

        if (messageType === 'edit' && protocolMsg?.key?.id) {
            const original = await (this.prisma as any).message.findFirst({
                where: { messageId: protocolMsg.key.id, tenantId }
            });
            if (original) {
                await (this.prisma as any).message.updateMany({
                    where: { messageId: protocolMsg.key.id, tenantId },
                    data: { content: messageContent }
                });
            }
            
            const originalTicketMsg = await (this.prisma as any).whatsAppTicketMessage.findFirst({
                where: { externalMessageId: protocolMsg.key.id, tenantId }
            });
            if (originalTicketMsg) {
                const ticketHistory = originalTicketMsg.editHistory ? (Array.isArray(originalTicketMsg.editHistory) ? originalTicketMsg.editHistory : []) : [];
                const isDecryptFailed = protocolMsg.decryptFailed === true;
                
                ticketHistory.push({ 
                    content: originalTicketMsg.editedContent || originalTicketMsg.content, 
                    editedAt: new Date(),
                    decryptFailed: isDecryptFailed
                });

                let newLocationData = originalTicketMsg.locationData || {};
                if (typeof newLocationData === 'string') {
                    try {
                        newLocationData = JSON.parse(newLocationData);
                    } catch {
                        newLocationData = {};
                    }
                }
                if (isDecryptFailed) {
                    (newLocationData as any).editDecryptFailed = true;
                }

                await (this.prisma as any).whatsAppTicketMessage.updateMany({
                    where: { externalMessageId: protocolMsg.key.id, tenantId },
                    data: { 
                        editedContent: messageContent, 
                        editedAt: new Date(), 
                        editHistory: ticketHistory,
                        locationData: newLocationData
                    }
                });

                const socketPayload = {
                    id: originalTicketMsg.id,
                    messageId: protocolMsg.key.id,
                    externalMessageId: protocolMsg.key.id,
                    content: originalTicketMsg.content,
                    editedContent: messageContent,
                    is_edited: true,
                    editHistory: ticketHistory,
                    locationData: newLocationData,
                    ticketId: originalTicketMsg.ticketId,
                    conversationId: originalTicketMsg.conversationId,
                    direction: originalTicketMsg.direction,
                    isFromMe: originalTicketMsg.direction === 'out',
                    timestamp: originalTicketMsg.timestamp,
                    createdAt: originalTicketMsg.timestamp,
                    mediaUrl: originalTicketMsg.mediaUrl,
                    mediaMimeType: originalTicketMsg.mediaMimeType,
                    mediaFilename: originalTicketMsg.mediaFilename,
                    status: originalTicketMsg.status,
                    type: originalTicketMsg.type,
                    deleted: originalTicketMsg.deleted,
                    deletedAt: originalTicketMsg.deletedAt,
                    is_group: remoteJid.endsWith('@g.us'),
                    isGroup: remoteJid.endsWith('@g.us'),
                    alt_jid: remoteJid,
                    senderParticipant: msg.key.participant || null,
                    updatedAt: new Date().toISOString(),
                };
                
                this.whatsappGateway.notifyNewMessage(tenantId, socketPayload);
                this.logger.log(`[RealtimeEmit] Emitted edited new_message for ${protocolMsg.key.id} in conversation ${socketPayload.conversationId}`);
            }
            return;
        }

        // Se a mídia não for um link externo normal (ou for um link do próprio WhatsApp CDN), faz o download e salva
        if (mediaMimeType && (!mediaUrl?.startsWith('http') || mediaUrl?.includes('whatsapp.net')) && msg.message) {
            try {
                const buffer = await downloadMediaMessage(
                    msg as any,
                    'buffer',
                    {},
                    { 
                        logger: this.logger as any,
                        reuploadRequest: async (m) => m
                    }
                );
                const savedMedia = await this.mediaStorageService.saveMedia(
                    tenantId,
                    session?.name || sessionId,
                    remoteJid.split('@')[0],
                    buffer as Buffer,
                    mediaFilename || 'media',
                    mediaMimeType
                );
                mediaUrl = savedMedia.url;
            } catch (error) {
                this.logger.error(`[${sessionId}] Failed to download media: ${error.message}`);
                mediaUrl = null;
            }
        }

        // Detecta se a mensagem é de um grupo WhatsApp
        const isGroupMessage = remoteJid.endsWith('@g.us');
        const identityTraceId = msg.key.id || `${sessionId}:${Date.now()}`;
        recordIdentityTraceEvent({
            event: 'incoming_event',
            scope: 'WhatsappService.handleIncomingMessage',
            tenantId,
            sessionId,
            correlationId: identityTraceId,
            metadata: {
                remoteJid,
                participant: msg.key.participant || null,
                isFromMe,
                isGroupMessage,
                messageType,
            },
        });

        const normalizedJid = normalizeJid(remoteJid);
        const isLid = isLidJid(normalizedJid);
        let altJid: string | null = null;
        if (isLid && this.lidPhoneMaps.get(sessionId)?.has(normalizedJid)) {
            altJid = this.lidPhoneMaps.get(sessionId)!.get(normalizedJid)!;
        } else if (!isLid) {
            const maps = this.lidPhoneMaps.get(sessionId);
            if (maps) {
                for (const [l, p] of maps.entries()) {
                    if (p === normalizedJid) {
                        altJid = l;
                        break;
                    }
                }
            }
        }
        // Para grupos, o altJid é o próprio remoteJid (@g.us)
        if (isGroupMessage) {
            altJid = remoteJid;
        }
        recordIdentityTraceEvent({
            event: 'observed_identities',
            scope: 'WhatsappService.handleIncomingMessage',
            tenantId,
            sessionId,
            correlationId: identityTraceId,
            metadata: {
                remoteJid,
                normalizedJid,
                isLid,
                altJid,
                participant: msg.key.participant || null,
            },
        });

        // 3. Para grupos, não upsert contato individual — usa o JID do grupo como identidade
        let contact: any = null;
        let normalizedPhone: string;

        if (isGroupMessage) {
            // Grupo: identidade é o JID do grupo
            normalizedPhone = remoteJid.split('@')[0];
            // Tenta obter nome do grupo via pushName ou mantém o JID
            contact = { id: null, nomeExibicao: pushName || normalizedPhone, profilePicture: null, phoneOriginal: normalizedPhone };
            
            if (!isFromMe && session?.socket) {
                // AGRESSIVO: Busca inline
                try {
                    const fetchPromise = session.socket.profilePictureUrl(remoteJid, 'preview');
                    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 2500));
                    const inlineUrl = await Promise.race([fetchPromise, timeoutPromise]) as string;
                    if (inlineUrl) {
                        contact.profilePicture = inlineUrl;
                        this.logger.log(`[${sessionId}] Agressively fetched group avatar inline for ${remoteJid}`);
                    }
                } catch (inlineErr: any) {
                    this.logger.warn(`[${sessionId}] Inline group avatar fetch failed/timed out: ${inlineErr.message}`);
                }
                
                // Enfileira longo prazo
                this.enqueueAvatarRefresh(remoteJid, sessionId, tenantId, null, 'low');
            }
        } else {
            // Fase 1: Observability. O upsert ainda utiliza normalizedJid para não quebrar compatibilidade
            // de uma vez, mas já ignora o pushName em outbound e loga a governança.
            contact = await this.contactsService.upsertContact(tenantId, normalizedJid, {
                nomeWhatsapp: isFromMe ? undefined : (pushName || null),
                lastInteraction: messageTimestamp,
                remoteJidAlt: altJid || identityContext.canonicalJid
            });

            if (identityContext.status !== 'trusted' && !isFromMe) {
                this.logger.warn(`[Identity Governance] Observability Phase 1: Inconsistent identity. Normalized: ${normalizedJid}, Transport: ${identityContext.transportJid}, Canonical: ${identityContext.canonicalJid}, Confidence: ${identityContext.confidence}`);
            }

            if (!contact) {
                this.logger.error(`[${sessionId}] Failed to resolve contact identity for ${normalizedJid}`);
                return;
            }
            if (session?.socket) {
                try {
                    const profileIdentity = await this.identityResolutionService.resolveIdentityForCapability({
                        tenantId,
                        contactId: contact.id,
                        capability: 'PROFILE_LOOKUP',
                        scope: 'WhatsappService.handleIncomingMessage'
                    });
                    
                    if (profileIdentity.jid && !isFromMe) {
                        // AGRESSIVO: Busca síncrona inline com timeout de 2.5s antes de salvar a conversa
                        if (!contact.profilePicture) {
                            try {
                                const fetchPromise = session.socket.profilePictureUrl(profileIdentity.jid, 'preview');
                                const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 2500));
                                const inlineUrl = await Promise.race([fetchPromise, timeoutPromise]) as string;
                                if (inlineUrl) {
                                    contact.profilePicture = inlineUrl;
                                    await (this.prisma as any).mod_pluggor_whatsapp_contacts.update({
                                        where: { id: contact.id },
                                        data: {
                                            profilePicture: inlineUrl,
                                            profilePictureUpdatedAt: new Date(),
                                            profilePictureSourceCapability: 'PROFILE_LOOKUP',
                                        }
                                    });
                                    this.logger.log(`[${sessionId}] Agressively fetched avatar inline for ${contact.id}`);
                                }
                            } catch (inlineErr: any) {
                                this.logger.warn(`[${sessionId}] Inline avatar fetch failed/timed out, falling back to background: ${inlineErr.message}`);
                            }
                        }

                        // Enfileira a busca sem bloquear o hot path
                        this.enqueueAvatarRefresh(profileIdentity.jid, sessionId, tenantId, contact.id, 'high');
                    }
                } catch (e) {
                    this.logger.error(`[${sessionId}] Avatar lookup prep failed for ${contact.id}: ${e.message}`);
                }
            }
            normalizedPhone = contact.phoneOriginal || normalizedJid.split('@')[0];
        }
        recordIdentityTraceEvent({
            event: 'resolved_contact',
            scope: 'WhatsappService.handleIncomingMessage',
            tenantId,
            sessionId,
            correlationId: identityTraceId,
            metadata: {
                contactId: contact?.id || null,
                normalizedPhone,
                phoneOriginal: contact?.phoneOriginal || null,
                phoneNormalized: contact?.phoneNormalized || null,
                isGroupMessage,
            },
        });

        // 4. Resolve Conversation
        let conversation: any;
        if (isGroupMessage) {
            // Para grupos: busca pela altJid (JID do grupo)
            conversation = await (this.prisma as any).conversation.findFirst({
                where: { tenantId, sessionId, altJid: remoteJid }
            });
        } else {
            conversation = await (this.prisma as any).conversation.findFirst({
                where: { tenantId, sessionId, contactId: contact.id }
            });
        }

        if (!conversation && upsertType !== 'append') {
            const groupName = isGroupMessage
                ? (await this.fetchGroupName(sessionId, remoteJid) || `Grupo ${normalizedPhone}`)
                : null;
            conversation = await (this.prisma as any).conversation.create({
                data: {
                    tenantId,
                    sessionId,
                    contactId: isGroupMessage ? null : contact.id,
                    contactPhone: normalizedPhone,
                    contactName: isGroupMessage
                        ? (groupName || `Grupo ${normalizedPhone}`)
                        : (contact.nomeExibicao || pushName || normalizedPhone),
                    contactPicture: isGroupMessage ? null : contact.profilePicture,
                    altJid: isGroupMessage ? remoteJid : (altJid || null),
                    unreadCount: 0,
                    status: 'open'
                }
            });
            recordIdentityTraceEvent({
                event: 'persistence_target',
                scope: 'WhatsappService.handleIncomingMessage.conversation.create',
                tenantId,
                sessionId,
                correlationId: identityTraceId,
                metadata: {
                    conversationId: conversation.id,
                    contactId: conversation.contactId,
                    contactPhone: conversation.contactPhone,
                    altJid: conversation.altJid,
                    isGroupMessage,
                },
            });
            if (!isGroupMessage && isLidTransportIdentity(conversation.contactPhone)) {
                recordIdentityRuntimeWarning({
                    code: 'lid_persisted_in_phone_semantic_field',
                    message: 'Conversation contactPhone is receiving a LID transport identity.',
                    scope: 'WhatsappService.handleIncomingMessage.conversation.create',
                    tenantId,
                    sessionId,
                    featureFlag: 'identity_governance_soft_enforcement',
                    metadata: {
                        conversationId: conversation.id,
                        contactPhone: conversation.contactPhone,
                    },
                });
                recordIdentityShadowValidation({
                    code: 'future_conversation_contact_phone_must_not_contain_lid',
                    message: 'Future identity constraints would reject @lid values in conversation contactPhone.',
                    scope: 'WhatsappService.handleIncomingMessage.conversation.create',
                    tenantId,
                    sessionId,
                    featureFlag: 'identity_constraint_readiness',
                    metadata: { conversationId: conversation.id },
                });
            }
            assertIndividualConversationHasContactId({
                isGroup: isGroupMessage,
                contactId: conversation.contactId,
                tenantId,
                sessionId,
                scope: 'WhatsappService.handleIncomingMessage'
            });
        } else if (conversation && isGroupMessage && !conversation.altJid) {
            // Atualiza altJid se ainda não estava salvo
            await (this.prisma as any).conversation.update({
                where: { id: conversation.id },
                data: { altJid: remoteJid }
            });
            conversation.altJid = remoteJid;
        }

        // Se for grupo, e o nome estiver genérico ou coincidir com o pushName de um membro, tenta atualizar dinamicamente em background
        if (isGroupMessage && conversation) {
            const isNameGeneric = !conversation.contactName || 
                                  conversation.contactName === normalizedPhone || 
                                  conversation.contactName.startsWith('Grupo ') ||
                                  conversation.contactName === pushName;
            
            if (isNameGeneric) {
                this.fetchGroupName(sessionId, remoteJid).then(async (realGroupName) => {
                    if (realGroupName && realGroupName !== conversation.contactName) {
                        try {
                            await (this.prisma as any).conversation.update({
                                where: { id: conversation.id },
                                data: { contactName: realGroupName }
                            });
                            await (this.prisma as any).whatsAppTicket.updateMany({
                                where: { conversationId: conversation.id },
                                data: { contactName: realGroupName }
                            });
                            conversation.contactName = realGroupName;
                            this.logger.log(`[WhatsappService] Dynamic rename group to "${realGroupName}"`);
                        } catch (err) {
                            this.logger.error(`[WhatsappService] Failed to dynamically rename group: ${err.message}`);
                        }
                    }
                }).catch(() => null);
            }
        }
        
        if (!conversation) return;

        let participantContact: any = null;
        let participantJid = msg.key.participant ? normalizeJid(msg.key.participant) : null;
        if (isGroupMessage && !isFromMe && participantJid) {
            try {
                // Tenta mapear o LID do participante para um PN JID usando a tabela em memória lidPhoneMaps
                if (isLidJid(participantJid) && this.lidPhoneMaps.get(sessionId)?.has(participantJid)) {
                    const mappedPn = this.lidPhoneMaps.get(sessionId)!.get(participantJid)!;
                    this.logger.log(`[LID Mapping] Mapping group participant LID ${participantJid} to PN ${mappedPn}`);
                    participantJid = mappedPn;
                }

                participantContact = await this.contactsService.upsertContact(tenantId, participantJid, {
                    nomeWhatsapp: pushName || null,
                    lastInteraction: messageTimestamp
                });
                if (participantContact) {
                    if (!participantContact.profilePicture && session?.socket) {
                        const participantAvatar = await this.fetchAndPersistProfilePictureForContact(
                            tenantId,
                            participantContact,
                            session.socket,
                            'WhatsappService.handleIncomingMessage.participant'
                        ).catch(() => null);
                        if (participantAvatar) {
                            participantContact.profilePicture = participantAvatar;
                        }
                    }
                    
                    // Se a busca síncrona inline agressiva falhar, enfileira o refresh em background
                    if (!participantContact.profilePicture) {
                        this.enqueueAvatarRefresh(participantJid, sessionId, tenantId, participantContact.id, 'low');
                        this.logger.log(`[${sessionId}] Enqueued background avatar refresh for group participant ${participantJid}`);
                    }
                }
            } catch (participantErr: any) {
                this.logger.warn(`[${sessionId}] Failed to resolve group participant ${participantJid}: ${participantErr.message}`);
            }
        }

        let locationDataValue: any = null;
        if (locationData || msg) {
            const secret = msg.messageContextInfo?.messageSecret || msg.message?.messageContextInfo?.messageSecret;
            locationDataValue = {
                ...(locationData || {}),
                rawMessageInfo: msg,
                messageSecret: secret ? Buffer.from(secret).toString('base64') : null
            };
        }

        const msgData = {
            tenantId,
            sessionId,
            conversationId: conversation.id,
            messageId: msg.key.id,
            fromPhone: isFromMe ? (session?.phone_number || '') : (participantJid || normalizedPhone),
            toPhone: isFromMe ? (isGroupMessage ? remoteJid : normalizedPhone) : (session?.phone_number || ''),
            content: messageContent,
            type: messageType,
            isFromMe: isFromMe,
            status: 'delivered',
            timestamp: messageTimestamp,
            mediaUrl,
            mediaMimeType,
            mediaFilename,
            quotedMessageId: quotedMsgId,
            quotedContent: quotedMsgContent,
            quotedType: quotedMsgType,
            quotedSender: quotedMsgSender,
            
            // JID metadata columns
            originalJid: remoteJid,
            normalizedJid: normalizedJid,
            senderJid: msg.key.participant || (isFromMe ? (session?.socket?.user?.id || '') : remoteJid),
            participant: msg.key.participant || null,
            deviceMetadata: msg.key.id ? { id: msg.key.id, fromMe: isFromMe } : null,
            resolvedContactId: participantContact?.id || contact.id
        };

        try {
            await (this.prisma as any).message.create({ data: msgData });
            recordIdentityTraceEvent({
                event: 'persistence_target',
                scope: 'WhatsappService.handleIncomingMessage.message.create',
                tenantId,
                sessionId,
                correlationId: identityTraceId,
                metadata: {
                    conversationId: conversation.id,
                    messageId: msg.key.id,
                    fromPhone: msgData.fromPhone,
                    toPhone: msgData.toPhone,
                    originalJid: msgData.originalJid,
                    normalizedJid: msgData.normalizedJid,
                    resolvedContactId: msgData.resolvedContactId,
                },
            });
        } catch (e) {
            this.logger.warn(`[${sessionId}] Message ${msg.key.id} already exists.`);
            this.logger.warn(`[MessageReplayDetected] Message ${msg.key.id} was already persisted in Message table. Realtime emit will still proceed.`);
        }

        // 2.5 Resolve and Save Ticket Message
        let resolvedTicket: any = null;
        let createdTicketMsg: any = null;
        const ticketContactPhone = isGroupMessage ? remoteJid : normalizedPhone;
        if (!isGroupMessage && isTransportIdentity(ticketContactPhone)) {
            recordIdentityRuntimeWarning({
                code: 'lid_persisted_in_phone_semantic_field',
                message: 'Ticket contactPhone candidate contains a transport identity.',
                scope: 'WhatsappService.handleIncomingMessage.ticket',
                tenantId,
                sessionId,
                featureFlag: 'identity_governance_soft_enforcement',
                metadata: {
                    ticketContactPhone,
                    conversationId: conversation.id,
                },
            });
        }
        const ticketContactName = isGroupMessage
            ? (conversation.contactName || `Grupo ${normalizedPhone}`)
            : (contact.nomeExibicao || pushName || normalizedPhone);
        try {
            const ticket = await this.ticketService.resolveTicketForIncomingMessage(
                tenantId,
                conversation.id,
                ticketContactPhone,
                ticketContactName,
                msg.key.id
            );
            resolvedTicket = ticket;

            createdTicketMsg = await (this.prisma as any).whatsAppTicketMessage.create({
                data: {
                    tenantId,
                    ticketId: ticket.id,
                    conversationId: conversation.id,
                    sessionId,
                    externalMessageId: msg.key.id,
                    direction: isFromMe ? 'out' : 'in',
                    senderType: isFromMe ? 'user' : 'contact',
                    fromPhone: isFromMe ? (session?.phone_number || '') : (participantJid || ticketContactPhone),
                    toPhone: isFromMe ? ticketContactPhone : remoteJid,
                    type: messageType,
                    content: messageContent,
                    mediaUrl,
                    mediaMimeType,
                    mediaFilename,
                    timestamp: messageTimestamp,
                    isForwarded: isForwarded,
                    locationData: locationDataValue || null,
                    payload: richPayload ?? null,
                    quotedMessageId: quotedMsgId,
                    quotedContent: quotedMsgContent,
                    quotedType: quotedMsgType,
                    quotedSender: quotedMsgSender
                }
            });

            // Conecta ao domínio de notificações
            if (!isFromMe) {
                // #region debug-point A:whatsapp-publish-message-received
                fetch("http://127.0.0.1:7777/event",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sessionId:"whatsapp-notification-silence",runId:"pre-fix",hypothesisId:"A",location:"whatsapp.service.ts:3069",msg:"[DEBUG] publishing message.received.v1 from whatsapp",data:{tenantId,conversationId:conversation.id,ticketId:ticket.id,messageId:msg.key.id,payloadKeys:["conversationId","ticketId","messageId","from","content","type","timestamp","source"],hasEventType:false,hasType:true},ts:Date.now()})}).catch(()=>{});
                // #endregion
                this.notificationEventBus.publish({
                    tenantId,
                    type: 'message.received.v1',
                    payload: {
                        conversationId: conversation.id,
                        ticketId: ticket.id,
                        assignedUserId: ticket.assignedUserId || null,
                        messageId: msg.key.id,
                        contactName: ticketContactName,
                        contactPhone: ticketContactPhone,
                        profilePicture: conversation.contactPicture || contact.profilePicture || null,
                        isGroup: isGroupMessage,
                        conversationUnreadCount: Math.max(0, Number(ticket.unreadCount || 0)) + 1,
                        from: participantJid || ticketContactPhone,
                        content: messageContent,
                        type: messageType,
                        timestamp: messageTimestamp.toISOString(),
                        source: 'whatsapp'
                    }
                }).catch(err => {
                    // #region debug-point A:whatsapp-publish-error
                    fetch("http://127.0.0.1:7777/event",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sessionId:"whatsapp-notification-silence",runId:"pre-fix",hypothesisId:"A",location:"whatsapp.service.ts:3082",msg:"[DEBUG] failed to publish message.received.v1",data:{tenantId,conversationId:conversation.id,ticketId:ticket.id,messageId:msg.key.id,error:err?.message||String(err)},ts:Date.now()})}).catch(()=>{});
                    // #endregion
                    this.logger.error(`[NotificationDomain] Failed to publish message.received.v1: ${err.message}`);
                });
            }

            // Update ticket unread count if not from me
            if (!isFromMe && upsertType !== 'append') {
                await (this.prisma as any).whatsAppTicket.update({
                    where: { id: ticket.id },
                    data: {
                        unreadCount: { increment: 1 },
                        lastMessagePreview: messageContent.substring(0, 50),
                        lastInteractionAt: messageTimestamp,
                        ...(ticket.status === 'AGUARDANDO_CLIENTE' ? { status: 'EM_ATENDIMENTO' } : {})
                    }
                });
            }
        } catch (ticketErr: any) {
            this.logger.error(`[${sessionId}] Error processing ticket for message: ${ticketErr.message}`);
            try {
                createdTicketMsg = await this.prisma.whatsAppTicketMessage.findFirst({
                    where: { externalMessageId: msg.key.id, tenantId }
                });
            } catch (findErr: any) {
                this.logger.error(`Failed to find existing ticket message: ${findErr.message}`);
            }
            if (locationDataValue) {
                await (this.prisma as any).whatsAppTicketMessage.updateMany({
                    where: { externalMessageId: msg.key.id, tenantId },
                    data: { locationData: locationDataValue || null }
                }).catch((err: any) => {
                    this.logger.error(`Failed to update existing ticket message with E2E locationData: ${err.message}`);
                });
            }
        }

        // 3. Update Conversation Last Message
        const shouldReopenConversation =
            !isFromMe &&
            upsertType !== 'append' &&
            ['closed', 'resolved'].includes(String(conversation.status || '').toLowerCase());
        const nextConversationStatus = shouldReopenConversation ? 'open' : conversation.status;

        try {
            await (this.prisma as any).conversation.update({
                where: { id: conversation.id },
                data: {
                    lastMessage: messageContent,
                    lastMessageTime: messageTimestamp,
                    unreadCount: (isFromMe || upsertType === 'append')
                        ? conversation.unreadCount
                        : conversation.unreadCount + 1,
                    ...(shouldReopenConversation ? { status: 'open' } : {})
                }
            });
        } catch (updateErr: any) {
            this.logger.error(`[${sessionId}] Error updating conversation last message: ${updateErr.message}`);
        }

        const mappedMsg = {
            ...msgData,
            id: createdTicketMsg?.id || msgData.messageId || msg.key.id,
            createdAt: messageTimestamp,
            isSystem: false,
            isRead: isFromMe,
            isAiResponse: false,
            ticketId: resolvedTicket?.id || null,
            conversationId: conversation.id,
            isForwarded: isForwarded,
            locationData: locationDataValue ? JSON.stringify(locationDataValue) : null,
            // Metadados de grupo para roteamento correto no WebSocket
            is_group: isGroupMessage,
            isGroup: isGroupMessage,
            alt_jid: isGroupMessage ? remoteJid : (altJid || null),
            groupJid: isGroupMessage ? remoteJid : null,
            senderParticipant: msg.key.participant || null,
            participant_jid: isGroupMessage && !isFromMe ? participantJid : null,
            participant_name: isGroupMessage && !isFromMe
                ? (participantContact?.nomeExibicao || pushName || null)
                : null,
            participant_phone: participantContact?.phoneOriginal ? this.sanitizePhoneForDto(participantContact.phoneOriginal) : null,
            participant_profile_picture: participantContact?.profilePicture || null,
            participant_contact: participantContact
                ? {
                    id: participantContact.id,
                    nome_exibicao: participantContact.nomeExibicao,
                    phone: this.sanitizePhoneForDto(participantContact.phoneOriginal),
                    phone_normalized: this.sanitizePhoneForDto(participantContact.phoneNormalized),
                    phone_formatted: this.sanitizePhoneForDto(participantContact.phoneFormatted),
                    profile_picture: participantContact.profilePicture
                }
                : null
        };
        recordIdentityTraceEvent({
            event: 'dto_serialization',
            scope: 'WhatsappService.handleIncomingMessage.mappedMsg',
            tenantId,
            sessionId,
            correlationId: identityTraceId,
            metadata: {
                conversationId: mappedMsg.conversationId,
                ticketId: mappedMsg.ticketId,
                isGroup: mappedMsg.isGroup,
                participantJid: mappedMsg.participant_jid,
                participantContactId: mappedMsg.participant_contact?.id || null,
                exposesTransportIdentityAsPhone: false // Limpo pelo sanitizePhoneForDto na Fase 1
            },
        });

        this.whatsappGateway.notifyNewMessage(tenantId, mappedMsg);
        this.logger.log(`[RealtimeEmit] Emitted new_message to frontend. conversationId: ${mappedMsg.conversationId}, ticketId: ${mappedMsg.ticketId}, messageId: ${msg.key.id}, isGroup: ${mappedMsg.isGroup}`);
        this.logger.log(`Saved message from ${remoteJid} in session ${sessionId}`);

        try {
            if (resolvedTicket) {
                const updatedTicket = await (this.prisma as any).whatsAppTicket.findUnique({
                    where: { id: resolvedTicket.id }
                });
                await this.ticketService.notifyTicketUpdate(tenantId, updatedTicket || resolvedTicket);
            } else {
                const sanitizedContactPhone = this.sanitizePhoneForDto(normalizedPhone);
                const mappedConv = {
                    id: conversation.id,
                    tenant_id: tenantId,
                    instance_id: sessionId,
                    session_id: sessionId,
                    remote_jid: isGroupMessage ? remoteJid : sanitizedContactPhone,
                    contact_name: isGroupMessage ? conversation.contactName : (pushName || sanitizedContactPhone || 'Contato sem número'),
                    contact_phone: sanitizedContactPhone,
                    alt_jid: isGroupMessage ? remoteJid : (altJid || null),
                    is_group: isGroupMessage,
                    last_message: messageContent,
                    last_message_time: messageTimestamp,
                    unread_count: isFromMe ? conversation.unreadCount : conversation.unreadCount + 1,
                    status: 'open',
                    bot_paused: conversation.botPaused ?? false,
                    profile_picture: conversation.contactPicture || null
                };
                recordIdentityTraceEvent({
                    event: 'dto_serialization',
                    scope: 'WhatsappService.handleIncomingMessage.mappedConversation',
                    tenantId,
                    sessionId,
                    correlationId: identityTraceId,
                    metadata: {
                        conversationId: mappedConv.id,
                        remoteJid: mappedConv.remote_jid,
                        contactPhone: mappedConv.contact_phone,
                        isGroup: mappedConv.is_group,
                        exposesTransportIdentityAsPhone: false // Limpo na Fase 1
                    },
                });
                this.whatsappGateway.notifyConversationUpdate(tenantId, mappedConv);
            }
        } catch (wsErr: any) {
            this.logger.error(`[${sessionId}] WebSocket notification error: ${wsErr.message}`);
        }

        // 4. Chatbot Flow Integration (DESATIVADO - feature removida temporariamente)
        // if (!isFromMe) {
        //     this.processChatbot(sessionId, conversation.id, messageContent).catch(e => {
        //         this.logger.error(`[Chatbot] Erro ao processar fluxo do bot: ${e.message}`);
        //     });
        // }
    }

    private async syncAllGroupNames(sessionId: string) {
        const session = this.sessions.get(sessionId);
        if (!session || !session.socket) return;
        const tenantId = session.tenantId || 'default';

        try {
            const conversations = await (this.prisma as any).conversation.findMany({
                where: {
                    sessionId,
                    tenantId,
                    OR: [
                        { altJid: { contains: '@g.us' } },
                        { contactPhone: { contains: '@g.us' } }
                    ]
                }
            });

            this.logger.log(`[WhatsappService] Starting sync for ${conversations.length} groups in session ${sessionId}...`);

            for (const c of conversations) {
                const groupJid = c.altJid || c.contactPhone;
                if (!groupJid || !groupJid.endsWith('@g.us')) continue;

                // Espera um pouco entre as consultas para evitar rate limiting
                await new Promise(resolve => setTimeout(resolve, 1500));

                try {
                    const metadata = await session.socket.groupMetadata(groupJid).catch(() => null);
                    const realGroupName = metadata?.subject;
                    if (realGroupName && realGroupName !== c.contactName) {
                        await (this.prisma as any).conversation.update({
                            where: { id: c.id },
                            data: { contactName: realGroupName }
                        });
                        await (this.prisma as any).whatsAppTicket.updateMany({
                            where: { conversationId: c.id },
                            data: { contactName: realGroupName }
                        });
                        this.logger.log(`[WhatsappService] Synced group "${groupJid}" name to: "${realGroupName}"`);
                    }
                } catch (err: any) {
                    this.logger.warn(`Failed to sync group metadata for JID ${groupJid}: ${err.message}`);
                }
            }
        } catch (error: any) {
            this.logger.error(`Error syncing all group names: ${error.message}`);
        }
    }

    private async fetchGroupName(sessionId: string, groupJid: string): Promise<string | null> {
        try {
            const session = this.sessions.get(sessionId);
            if (!session?.socket) return null;
            const metadata = await session.socket.groupMetadata(groupJid).catch(() => null);
            return metadata?.subject || null;
        } catch (e) {
            return null;
        }
    }

    async getProfilePicture(tenantId: string, phone: string): Promise<string | null> {
        const session = Array.from(this.sessions.values()).find(s => s.tenantId === tenantId);
        if (!session || !session.socket) return null;
        
        try {
            const contact = await this.identityResolutionService.resolveContact({
                tenantId,
                identity: phone,
            });
            if (!contact?.id) return null;

            const { jid } = await this.identityResolutionService.resolveIdentityForCapability({
                tenantId,
                contactId: contact.id,
                capability: 'PROFILE_LOOKUP',
                scope: 'WhatsappService.getProfilePicture'
            });
            if (!jid) return contact.profilePicture || null;
            recordIdentityTraceEvent({
                event: 'avatar_lookup_identity',
                scope: 'WhatsappService.getProfilePicture',
                tenantId,
                metadata: {
                    contactId: contact.id,
                    requestedPhone: phone,
                    avatarLookupIdentity: jid,
                },
            });

            const url = await session.socket.profilePictureUrl(jid, 'image').catch(() => null);
            if (url) {
                await (this.prisma as any).mod_pluggor_whatsapp_contacts.update({
                    where: { id: contact.id },
                    data: {
                        profilePicture: url,
                        profilePictureSourceIdentity: jid,
                        profilePictureSourceCapability: 'PROFILE_LOOKUP',
                        profilePictureUpdatedAt: new Date()
                    }
                });
                return url;
            }

            return contact.profilePicture || null;
        } catch (e) {
            this.logger.error(`Error fetching profile picture for ${phone}: ${e.message}`);
        }
        return null;
    }

    private async fetchAndPersistProfilePictureForContact(
        tenantId: string,
        contact: any,
        socket: any,
        scope: string,
        kind: 'preview' | 'image' = 'preview'
    ): Promise<string | null> {
        if (!contact?.id || !socket) return contact?.profilePicture || null;

        const acquired = await this.acquireProfileLookupSlot();
        if (!acquired) {
            return contact.profilePicture || null;
        }

        try {
            const profileIdentity = await this.identityResolutionService.resolveIdentityForCapability({
                tenantId,
                contactId: contact.id,
                capability: 'PROFILE_LOOKUP',
                scope
            });

            if (!profileIdentity.jid) return contact.profilePicture || null;
            recordIdentityTraceEvent({
                event: 'avatar_lookup_identity',
                scope,
                tenantId,
                metadata: {
                    contactId: contact.id,
                    avatarLookupIdentity: profileIdentity.jid,
                    source: profileIdentity.source,
                    capability: profileIdentity.capability,
                },
            });

            const profilePicture = await socket.profilePictureUrl(profileIdentity.jid, kind).catch(() => null);
            if (!profilePicture) {
                this.logger.log(`[AvatarLookupNull] Capability ${profileIdentity.capability} returned null for JID ${profileIdentity.jid}`);
                return contact.profilePicture || null;
            }
            this.logger.log(`[AvatarLookupSuccess] Found avatar for JID ${profileIdentity.jid} via capability ${profileIdentity.capability}`);

            if (profilePicture !== contact.profilePicture) {
                await (this.prisma as any).mod_pluggor_whatsapp_contacts.update({
                    where: { id: contact.id },
                    data: {
                        profilePicture,
                        profilePictureSourceIdentity: profileIdentity.jid,
                        profilePictureSourceCapability: 'PROFILE_LOOKUP',
                        profilePictureUpdatedAt: new Date()
                    }
                });
                this.logger.log(`[AvatarPersisted] Updated avatar for contact ${contact.id}`);
            }

            return profilePicture;
        } finally {
            this.releaseProfileLookupSlot();
        }
    }

    private async resolveOperationalJid(tenantId: string, to: string): Promise<ResolveOperationalIdentityResult> {
        return this.identityResolutionService.resolveOperationalIdentity({
            tenantId,
            scope: 'WhatsappService.resolveOperationalJid',
            target: to
        });
    }

    private async recordOperationalSendResult(
        tenantId: string,
        operationalIdentity: ResolveOperationalIdentityResult,
        success: boolean,
        scope: string
    ) {
        await this.identityResolutionService.recordOperationalSendResult({
            tenantId,
            jid: operationalIdentity.jid,
            success,
            scope
        });
    }

    async sendMessage(sessionId: string, to: string, text: string, options?: any) {
        const session = await this.getSession(sessionId);
        if (!session) {
            throw new Error('Sessão não encontrada');
        }

        const tenantId = session.tenantId || 'default';
        const operationalIdentity = await this.resolveOperationalJid(tenantId, to);
        const jid = operationalIdentity.jid;
        const cleanPhone = jid.split('@')[0];

        if (session.api_type === 'evolution') {
            const baseUrl = this.normalizeEvolutionBaseUrl(session.api_url);
            const url = `${baseUrl}/message/sendText/${session.id}`;
            try {
                // Para simplificar, evolution suportaria options.quoted (options de forward não são triviais via API REST comum sem endpoints próprios)
                const payload = options?.quoted ? { number: cleanPhone, text, quoted: options.quoted } : { number: cleanPhone, text };
                const response = await axios.post(
                    url,
                    payload,
                    {
                        headers: {
                            'Content-Type': 'application/json',
                            apikey: session.api_key
                        }
                    }
                );
                this.whatsappMetrics.incrementMessagesSent();
                await this.recordOperationalSendResult(tenantId, operationalIdentity, true, 'WhatsappService.sendMessage');
                return { success: true, messageId: response.data?.key?.id || `sent_${Date.now()}` };
            } catch (err: any) {
                this.whatsappMetrics.incrementMessagesFailed();
                await this.recordOperationalSendResult(tenantId, operationalIdentity, false, 'WhatsappService.sendMessage');
                this.logger.error(`[Evolution - ${sessionId}] Error sending message: ${err.message}`);
                throw err;
            }
        } else {
            // Local Baileys connection
            if (!session.socket) {
                this.whatsappMetrics.incrementMessagesFailed();
                throw new Error('Sessão desconectada');
            }
            try {
                // Reconstruct Baileys WAMessage for replies (quoted messages)
                if (options?.quoted) {
                    const quotedId = options.quoted.id;
                    const conversationId = options.conversationId;

                    let quotedDbMsg = options.quotedDbMsg;

                    if (!quotedDbMsg) {
                        quotedDbMsg = await this.prisma.whatsAppTicketMessage.findFirst({
                            where: {
                                tenantId,
                                ...(conversationId ? { conversationId } : {}),
                                OR: [
                                    { id: quotedId },
                                    { externalMessageId: quotedId },
                                    { externalMessageId: options.quoted.externalMessageId || options.quoted.id }
                                ]
                            }
                        });
                    }

                    const isGroup = jid.endsWith('@g.us');
                    const remoteJidVal = jid;

                    if (quotedDbMsg) {
                        if (!quotedDbMsg.externalMessageId) {
                            this.logger.warn(`[${sessionId}] Quoted message ${quotedId} does not have a valid externalMessageId. Skipping quote.`);
                            options.quoted = undefined;
                        } else {
                            const fromMe = quotedDbMsg.direction === 'out';
                            let participant: string | undefined = undefined;
                            if (isGroup) {
                                participant = quotedDbMsg.fromPhone || undefined;
                                if (!participant && !fromMe) {
                                    participant = to;
                                }
                            }

                            options.quoted = {
                                key: {
                                    remoteJid: remoteJidVal,
                                    fromMe,
                                    id: quotedDbMsg.externalMessageId,
                                    ...(participant ? { participant } : {})
                                },
                                message: buildQuotedMessageContent(quotedDbMsg)
                            };
                        }
                    } else {
                        this.logger.warn(`[${sessionId}] Quoted message ${quotedId} not found in DB. Falling back to frontend-provided payload.`);
                        const fromMe = options.quoted.is_from_me || options.quoted.direction === 'out';
                        let participant: string | undefined = undefined;
                        if (isGroup) {
                            participant = options.quoted.participant_jid || undefined;
                        }

                        options.quoted = {
                            key: {
                                remoteJid: remoteJidVal,
                                fromMe,
                                id: options.quoted.externalMessageId || options.quoted.id,
                                ...(participant ? { participant } : {})
                            },
                            message: {
                                conversation: options.quoted.content || ''
                            }
                        };
                    }
                }

                let sendPayload: any = { text };
                
                // Suporte a forward nativo do Baileys
                if (options?.forward) {
                    sendPayload = { forward: options.forward };
                } else if (options?.react) {
                    sendPayload = { react: options.react };
                } else if (options?.templateId) {
                    const template = await this.templatesRepository.findById(options.templateId, tenantId);

                    if (!template) {
                        this.whatsappMetrics.incrementMessagesFailed();
                        throw new Error('Template não encontrado');
                    }

                    const buttonsType = template.buttonsType;
                    const buttonsData = template.buttonsData;

                    if (buttonsType === 'interactive') {
                        if (!buttonsData || buttonsData.length === 0) {
                            this.logger.error(
                                `Template ${template.id} marcado como interactive sem buttonsData`
                            );
                        }
                        const buttons = (buttonsData || []).map((btn: any) => {
                            if (btn.type === 'reply') {
                                return { name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: btn.text, id: btn.id }) };
                            } else if (btn.type === 'url') {
                                return { name: 'cta_url', buttonParamsJson: JSON.stringify({ display_text: btn.text, url: btn.url }) };
                            } else if (btn.type === 'call') {
                                return { name: 'cta_call', buttonParamsJson: JSON.stringify({ display_text: btn.text, phone_number: btn.phone }) };
                            } else if (btn.type === 'copy') {
                                return { name: 'cta_copy', buttonParamsJson: JSON.stringify({ display_text: btn.text, id: btn.id, copy_code: btn.copyCode }) };
                            } else if (btn.type === 'pix') {
                                const valueOffset = Math.round(parseFloat(btn.amount || '0') * 100);
                                return {
                                    name: "payment_info",
                                    buttonParamsJson: JSON.stringify({
                                        currency: "BRL",
                                        total_amount: { value: valueOffset, offset: 100 },
                                        reference_id: `pix_${Date.now()}`,
                                        type: "physical-goods",
                                        order: {
                                            status: "pending",
                                            subtotal: { value: valueOffset, offset: 100 },
                                            order_type: "ORDER",
                                            items: [{ name: "Cobrança", amount: { value: valueOffset, offset: 100 }, quantity: 1, sale_amount: { value: valueOffset, offset: 100 } }]
                                        },
                                        payment_settings: [{
                                            type: "pix_static_code",
                                            pix_static_code: { merchant_name: btn.merchantName, key: btn.pixKey, key_type: btn.keyType }
                                        }]
                                    })
                                };
                            } else {
                                // Tipo de botão desconhecido — logado explicitamente para tornar
                                // regressões visíveis imediatamente, sem silêncio.
                                // O botão é descartado pelo .filter(Boolean) abaixo.
                                this.logger.warn(
                                    `[Template ${template.id}] Tipo de botão desconhecido ignorado: "${btn.type}". ` +
                                    `Tipos suportados: reply, url, call, copy, pix.`
                                );
                                return undefined;
                            }
                        }).filter(Boolean);

                        const interactiveMsg: any = {
                            body: { text: template.bodyContent || text },
                            nativeFlowMessage: { buttons: buttons }
                        };

                        if (template.footerContent) {
                            interactiveMsg.footer = { text: template.footerContent };
                        }

                        // Se a estrutura do DB tivesse headerContent, colocaríamos aqui.
                        // Usar template.name quebra a renderização pois o cliente espera um formato estrito.

                        const msgContent = {
                            interactiveMessage: interactiveMsg
                        };

                        // Snapshot do payload para rastreabilidade retroativa em chamados.
                        // Permite responder "o payload enviado foi exatamente este" sem reproduzir o cenário.
                        this.logger.debug(
                            `[Template] Enviando interactiveMessage — templateId=${template.id} jid=${jid} buttonsCount=${buttons.length}`,
                            { templateId: template.id, jid, buttons, interactiveMessage: msgContent }
                        );

                        const { generateWAMessageFromContent } = require('whaileys');
                        const generated = generateWAMessageFromContent(jid, msgContent, { userJid: session.socket.user.id });
                        await session.socket.relayMessage(jid, generated.message, { messageId: generated.key.id });
                        this.whatsappMetrics.incrementMessagesSent();
                        await this.recordOperationalSendResult(tenantId, operationalIdentity, true, 'WhatsappService.sendMessage');
                        return {
                            success: true,
                            messageId: generated.key.id,
                            templateSnapshot: {
                                rawType: 'interactiveMessage',
                                interactiveType: 'template_buttons',
                                buttons: buttons,
                                bodyContent: template.bodyContent ?? null,
                                footerContent: template.footerContent ?? null,
                            }
                        };
                    } else {
                        // Texto normal
                        sendPayload = { text: template.bodyContent || text };
                    }
                } else if (options?.pixPayment) {
                    const { pixKey, keyType, merchantName, amount } = options.pixPayment;
                    const valueOffset = Math.round(amount * 100);
                    
                    const msgContent = {
                        interactiveMessage: {
                            body: { text: text },
                            footer: { text: "Pluggor Pagamentos" },
                            header: {
                                title: "Pagamento via Pix",
                                subtitle: "",
                                hasMediaAttachment: false
                            },
                            nativeFlowMessage: {
                                buttons: [
                                    {
                                        name: "payment_info",
                                        buttonParamsJson: JSON.stringify({
                                            currency: "BRL",
                                            total_amount: { value: valueOffset, offset: 100 },
                                            reference_id: `pix_${Date.now()}`,
                                            type: "physical-goods",
                                            order: {
                                                status: "pending",
                                                subtotal: { value: valueOffset, offset: 100 },
                                                order_type: "ORDER",
                                                items: [{
                                                    name: "Cobrança",
                                                    amount: { value: valueOffset, offset: 100 },
                                                    quantity: 1,
                                                    sale_amount: { value: valueOffset, offset: 100 }
                                                }]
                                            },
                                            payment_settings: [{
                                                type: "pix_static_code",
                                                pix_static_code: {
                                                    merchant_name: merchantName,
                                                    key: pixKey,
                                                    key_type: keyType
                                                }
                                            }]
                                        })
                                    }
                                ]
                            }
                        }
                    };

                    const { generateWAMessageFromContent } = require('whaileys');
                    const generated = generateWAMessageFromContent(jid, msgContent, { userJid: session.socket.user.id });
                    await session.socket.relayMessage(jid, generated.message, { messageId: generated.key.id });
                    this.whatsappMetrics.incrementMessagesSent();
                    await this.recordOperationalSendResult(tenantId, operationalIdentity, true, 'WhatsappService.sendMessage');
                    return { success: true, messageId: generated.key.id };
                }
                
                const sentMsg = await session.socket.sendMessage(jid, sendPayload, options);
                this.whatsappMetrics.incrementMessagesSent();
                await this.recordOperationalSendResult(tenantId, operationalIdentity, true, 'WhatsappService.sendMessage');
                return { success: true, messageId: sentMsg?.key?.id || `sent_${Date.now()}` };
            } catch (err) {
                this.whatsappMetrics.incrementMessagesFailed();
                await this.recordOperationalSendResult(tenantId, operationalIdentity, false, 'WhatsappService.sendMessage');
                throw err;
            }
        }
    }

    getWhatsappMetrics() {
        const snapshot = this.whatsappMetrics.getSnapshot();
        const totalSessions = this.sessions.size;
        const connectedSessions = Array.from(this.sessions.values()).filter(s => s.status === 'connected').length;
        const qrReadySessions = Array.from(this.sessions.values()).filter(s => s.status === 'qr_ready').length;
        const disconnectedSessions = Array.from(this.sessions.values()).filter(s => s.status === 'disconnected').length;
        const connectingSessions = Array.from(this.sessions.values()).filter(s => s.status === 'connecting').length;
        
        return {
            ...snapshot,
            sessions: {
                total: totalSessions,
                connected: connectedSessions,
                disconnected: disconnectedSessions,
                connecting: connectingSessions,
                qrReady: qrReadySessions
            },
            sent: snapshot.messages.sent,
            received: snapshot.messages.received,
            activeCampaigns: 0, // Placeholder for now
            contacts: 0 // Placeholder for now
        };
    }

    async editMessage(sessionId: string, to: string, messageId: string, newText: string) {
        const session = await this.getSession(sessionId);
        if (!session) {
            throw new Error('Sessão não encontrada');
        }

        const tenantId = session.tenantId || 'default';
        const operationalIdentity = await this.resolveOperationalJid(tenantId, to);
        const jid = operationalIdentity.jid;

        if (session.api_type === 'evolution') {
            const baseUrl = this.normalizeEvolutionBaseUrl(session.api_url);
            const url = `${baseUrl}/chat/updateMessage/${session.id}`;
            try {
                await axios.post(
                    url,
                    {
                        remoteJid: jid,
                        fromMe: true,
                        id: messageId,
                        text: newText
                    },
                    {
                        headers: {
                            'Content-Type': 'application/json',
                            apikey: session.api_key
                        }
                    }
                );
                await this.recordOperationalSendResult(tenantId, operationalIdentity, true, 'WhatsappService.editMessage');
                return { success: true };
            } catch (err: any) {
                await this.recordOperationalSendResult(tenantId, operationalIdentity, false, 'WhatsappService.editMessage');
                this.logger.error(`[Evolution - ${sessionId}] Error editing message ${messageId}: ${err.message}`);
                throw err;
            }
        } else {
            // Local Baileys connection
            if (!session.socket) {
                throw new Error('Sessão desconectada');
            }
            try {
                await session.socket.sendMessage(jid, {
                    text: newText,
                    edit: {
                        id: messageId,
                        remoteJid: jid,
                        fromMe: true
                    }
                });
                await this.recordOperationalSendResult(tenantId, operationalIdentity, true, 'WhatsappService.editMessage');
                return { success: true };
            } catch (err) {
                await this.recordOperationalSendResult(tenantId, operationalIdentity, false, 'WhatsappService.editMessage');
                throw err;
            }
        }
    }

    async deleteMessage(sessionId: string, to: string, messageId: string) {
        const session = await this.getSession(sessionId);
        if (!session) {
            throw new Error('Sessão não encontrada');
        }

        const tenantId = session.tenantId || 'default';
        const operationalIdentity = await this.resolveOperationalJid(tenantId, to);
        const jid = operationalIdentity.jid;

        if (session.api_type === 'evolution') {
            const baseUrl = this.normalizeEvolutionBaseUrl(session.api_url);
            const url = `${baseUrl}/chat/deleteMessageForEveryone/${session.id}`;
            try {
                await axios.delete(
                    url,
                    {
                        data: {
                            remoteJid: jid,
                            fromMe: true,
                            id: messageId
                        },
                        headers: {
                            'Content-Type': 'application/json',
                            apikey: session.api_key
                        }
                    }
                );
                await this.recordOperationalSendResult(tenantId, operationalIdentity, true, 'WhatsappService.deleteMessage');
                return { success: true };
            } catch (err: any) {
                await this.recordOperationalSendResult(tenantId, operationalIdentity, false, 'WhatsappService.deleteMessage');
                this.logger.error(`[Evolution - ${sessionId}] Error deleting message ${messageId}: ${err.message}`);
                throw err;
            }
        } else {
            // Local Baileys connection
            if (!session.socket) {
                throw new Error('Sessão desconectada');
            }
            try {
                await session.socket.sendMessage(jid, {
                    delete: {
                        id: messageId,
                        remoteJid: jid,
                        fromMe: true
                    }
                });
                await this.recordOperationalSendResult(tenantId, operationalIdentity, true, 'WhatsappService.deleteMessage');
                return { success: true };
            } catch (err) {
                await this.recordOperationalSendResult(tenantId, operationalIdentity, false, 'WhatsappService.deleteMessage');
                throw err;
            }
        }
    }

    async sendMedia(
        sessionId: string,
        to: string,
        mediaUrl: string,
        type: string,
        caption?: string,
        filename?: string,
        mimeType?: string
    ) {
        const session = await this.getSession(sessionId);
        if (!session) {
            throw new Error('Sessão não encontrada');
        }

        const tenantId = session.tenantId || 'default';
        const operationalIdentity = await this.resolveOperationalJid(tenantId, to);
        const jid = operationalIdentity.jid;
        const cleanPhone = jid.split('@')[0];

        if (session.api_type === 'evolution') {
            const baseUrl = this.normalizeEvolutionBaseUrl(session.api_url);
            const url = `${baseUrl}/message/sendMedia/${session.id}`;
            try {
                const response = await axios.post(
                    url,
                    {
                        number: cleanPhone,
                        media: mediaUrl,
                        mediatype: type,
                        caption: caption
                    },
                    {
                        headers: {
                            'Content-Type': 'application/json',
                            apikey: session.api_key
                        }
                    }
                );
                await this.recordOperationalSendResult(tenantId, operationalIdentity, true, 'WhatsappService.sendMedia');
                return { success: true, messageId: response.data?.key?.id || `sent_${Date.now()}` };
            } catch (err: any) {
                await this.recordOperationalSendResult(tenantId, operationalIdentity, false, 'WhatsappService.sendMedia');
                this.logger.error(`[Evolution - ${sessionId}] Error sending media: ${err.message}`);
                throw err;
            }
        } else {
            // Local Baileys connection
            if (!session.socket) {
                throw new Error('Sessão desconectada');
            }

            // Map type to Baileys format
            const payload: any = {};
            if (type === 'image') {
                payload.image = { url: mediaUrl };
                if (caption) payload.caption = caption;
            } else if (type === 'video') {
                payload.video = { url: mediaUrl };
                if (caption) payload.caption = caption;
            } else if (type === 'audio') {
                payload.audio = { url: mediaUrl };
                payload.mimetype = mimeType || 'audio/mp4';
                payload.ptt = true;
            } else {
                payload.document = { url: mediaUrl };
                if (filename) payload.fileName = filename;
                if (caption) payload.caption = caption;
                if (mimeType) payload.mimetype = mimeType;
            }

            try {
                const sentMsg = await session.socket.sendMessage(jid, payload);
                await this.recordOperationalSendResult(tenantId, operationalIdentity, true, 'WhatsappService.sendMedia');
                return { success: true, messageId: sentMsg?.key?.id || `sent_${Date.now()}` };
            } catch (err) {
                await this.recordOperationalSendResult(tenantId, operationalIdentity, false, 'WhatsappService.sendMedia');
                throw err;
            }
        }
    }

    async uploadAndSaveMedia(
        sessionId: string,
        phone: string,
        fileBuffer: Buffer,
        originalFilename: string,
        mimeType: string
    ) {
        const session = this.sessions.get(sessionId);
        if (!session) {
            throw new Error('Sessão não encontrada');
        }

        const saved = await this.mediaStorage.saveMedia(
            session.tenantId || 'default',
            session.name,
            phone,
            fileBuffer,
            originalFilename,
            mimeType
        );

        return {
            url: saved.url,
            filename: saved.filename,
            mimeType,
        };
    }

    async sendMessageToConversation(conversationId: string, content: string) {
        const conversation = await (this.prisma as any).conversation.findUnique({
            where: { id: conversationId },
            include: { session: true }
        });
        if (!conversation || !conversation.sessionId) {
            throw new Error('Conversation not found');
        }
        return this.sendMessage(conversation.sessionId, conversation.altJid || conversation.contactPhone, content);
    }

    // Implement QuickReplies
    get quickReplies() {
        return {
            list: async (sessionId?: string) => {
                const replies = await (this.prisma as any).quickReply.findMany({
                    where: sessionId ? { sessionId } : {},
                });
                return replies.map((r: any) => ({
                    id: r.id,
                    session_id: r.sessionId,
                    shortcut: r.shortcut,
                    title: r.title,
                    content: r.content,
                    media_url: r.mediaUrl
                }));
            },
            create: async (data: any) => {
                const { session_id, ...rest } = data;
                return (this.prisma as any).quickReply.create({
                    data: {
                        ...rest,
                        sessionId: session_id,
                        tenantId: 'default'
                    }
                });
            },
            delete: async (id: string) => {
                return (this.prisma as any).quickReply.delete({ where: { id } });
            }
        };
    }

    // Implement Tags
    get tags() {
        return {
            list: async (sessionId?: string) => {
                const tags = await (this.prisma as any).tag.findMany({
                    where: sessionId ? { sessionId } : {},
                });
                return tags.map((t: any) => ({
                    id: t.id,
                    session_id: t.sessionId,
                    name: t.name,
                    color: t.color
                }));
            },
            create: async (data: any) => {
                const { session_id, ...rest } = data;
                return (this.prisma as any).tag.create({
                    data: {
                        ...rest,
                        sessionId: session_id,
                        tenantId: 'default'
                    }
                });
            },
            delete: async (id: string) => {
                return (this.prisma as any).tag.delete({ where: { id } });
            }
        };
    }

    // --- Activity Logs ---
    async logActivity(level: 'INFO' | 'WARN' | 'ERROR', message: string, userName?: string) {
        try {
            await (this.prisma as any).whatsAppLog.create({
                data: {
                    tenantId: 'default',
                    level,
                    message,
                    userName: userName || 'Sistema'
                }
            });
        } catch (e: any) {
            this.logger.error(`Erro ao gravar log de atividade: ${e.message}`);
        }
    }

    async listLogs() {
        return (this.prisma as any).whatsAppLog.findMany({
            orderBy: { timestamp: 'desc' },
            take: 100
        });
    }

    // --- Statistics ---
    async getStats(tenantId: string) {
        const tenantSessions = Array.from(this.sessions.values()).filter(s => s.tenantId === tenantId);
        const totalSessions = tenantSessions.length;
        const connectedSessions = tenantSessions.filter(s => s.status === 'connected').length;
        
        const totalMessages = await (this.prisma as any).message.count({ where: { tenantId } });
        const sentMessages = await (this.prisma as any).message.count({ where: { tenantId, isFromMe: true } });
        const receivedMessages = await (this.prisma as any).message.count({ where: { tenantId, isFromMe: false } });
        
        const totalContacts = await (this.prisma as any).contact.count({ where: { tenantId } });
        
        const totalCampaigns = await (this.prisma as any).whatsAppCampaign.count({ where: { tenantId } });
        const activeCampaigns = await (this.prisma as any).whatsAppCampaign.count({ where: { tenantId, status: 'sending' } });

        return {
            totalSessions,
            connectedSessions,
            totalMessages,
            sentMessages,
            receivedMessages,
            totalContacts,
            totalCampaigns,
            activeCampaigns
        };
    }

    // --- Templates ---
    // --- Chatbots ---
    // --- Campaigns ---

    async getCampaignStats() {
        const campaigns = await (this.prisma as any).whatsAppCampaign.findMany();
        const total = campaigns.length;
        const processing = campaigns.filter((c: any) => c.status === 'sending').length;
        const completed = campaigns.filter((c: any) => c.status === 'completed').length;
        
        let sent = 0;
        let delivered = 0;
        let read = 0;
        let failed = 0;

        for (const c of campaigns) {
            sent += c.sentCount;
            delivered += c.deliveredCount;
            read += c.readCount;
            failed += c.failedCount;
        }

        return {
            total,
            processing,
            completed,
            sent,
            delivered,
            read,
            failed
        };
    }

    private async dispatchCampaign(campaignId: string) {
        const campaign = await (this.prisma as any).whatsAppCampaign.findUnique({
            where: { id: campaignId },
            include: {
                recipients: {
                    where: { status: 'pending' }
                },
                template: true
            }
        });

        if (!campaign || campaign.isPaused || !campaign.sessionId) return;

        this.logger.log(`[Campanha] Iniciando envio da campanha: ${campaign.name}`);

        const session = this.sessions.get(campaign.sessionId);
        if (!session || session.status !== 'connected') {
            this.logger.warn(`[Campanha] Sessão ${campaign.sessionId} não está conectada. Abortando campanha.`);
            await (this.prisma as any).whatsAppCampaign.update({
                where: { id: campaignId },
                data: { status: 'failed' }
            });
            await this.logActivity('WARN', `Envio da campanha ${campaign.name} falhou: Conexão offline.`);
            return;
        }

        for (const recipient of campaign.recipients) {
            // Verificar a cada loop se foi pausado em paralelo
            const currentCampaign = await (this.prisma as any).whatsAppCampaign.findUnique({ where: { id: campaignId } });
            if (!currentCampaign || currentCampaign.isPaused) {
                this.logger.log(`[Campanha] Campanha ${campaign.name} foi pausada ou removida.`);
                return;
            }

            try {
                let messageContent = '';
                if (campaign.template) {
                    // Substitui a variável básica {{1}} pelo nome do destinatário se existir
                    messageContent = campaign.template.content.replace('{{1}}', recipient.name || 'Cliente');
                } else {
                    messageContent = `Olá! Mensagem informativa da campanha.`;
                }

                // Envia a mensagem usando o serviço principal
                await this.sendMessage(campaign.sessionId, recipient.phone, messageContent);

                // Atualiza o destinatário
                await (this.prisma as any).whatsAppCampaignRecipient.update({
                    where: { id: recipient.id },
                    data: {
                        status: 'sent',
                        sentAt: new Date()
                    }
                });

                // Atualiza contadores na campanha
                await (this.prisma as any).whatsAppCampaign.update({
                    where: { id: campaignId },
                    data: {
                        sentCount: { increment: 1 }
                    }
                });

            } catch (err: any) {
                this.logger.error(`[Campanha] Falha ao enviar para ${recipient.phone}: ${err.message}`);
                await (this.prisma as any).whatsAppCampaignRecipient.update({
                    where: { id: recipient.id },
                    data: {
                        status: 'failed',
                        errorMessage: err.message
                    }
                });

                await (this.prisma as any).whatsAppCampaign.update({
                    where: { id: campaignId },
                    data: {
                        failedCount: { increment: 1 }
                    }
                });
            }

            // Pequeno delay entre disparos para respeitar limites do WhatsApp (evitar banimento)
            await new Promise(resolve => setTimeout(resolve, 2000));
        }

        // Finaliza status da campanha
        await (this.prisma as any).whatsAppCampaign.update({
            where: { id: campaignId },
            data: { status: 'completed' }
        });
        await this.logActivity('INFO', `Campanha ${campaign.name} finalizada com sucesso.`);
    }

    // --- Chatbot Processing Engine ---
    private async processChatbot(sessionId: string, conversationId: string, text: string) {
        const cleanText = text.trim().toLowerCase();

        // 1. Procurar por uma sessão ativa de bot para esta conversa
        let botSession = await (this.prisma as any).whatsAppBotSession.findFirst({
            where: {
                conversationId,
                status: 'active'
            },
            include: {
                flow: true,
                currentNode: true
            }
        });

        // 2. Se não houver sessão ativa, procurar por um gatilho correspondente
        if (!botSession) {
            const flows = await (this.prisma as any).whatsAppBotFlow.findMany({
                where: {
                    status: 'active',
                    tenantId: 'default'
                },
                include: {
                    nodes: true
                }
            });

            const matchingFlow = flows.find((f: any) => 
                f.triggers.some((t: string) => cleanText.includes(t.toLowerCase()))
            );

            if (!matchingFlow) return; // Nenhum gatilho ativado

            // Achar o nó do tipo 'start' ou o primeiro nó do fluxo
            const startNode = matchingFlow.nodes.find((n: any) => n.nodeType === 'start') || matchingFlow.nodes[0];
            if (!startNode) return;

            // Criar sessão de bot ativa
            botSession = await (this.prisma as any).whatsAppBotSession.create({
                data: {
                    tenantId: 'default',
                    conversationId,
                    flowId: matchingFlow.id,
                    currentNodeId: startNode.id,
                    status: 'active'
                },
                include: {
                    flow: true,
                    currentNode: true
                }
            });

            // Registrar execução
            await (this.prisma as any).whatsAppBotFlow.update({
                where: { id: matchingFlow.id },
                data: {
                    executionsCount: { increment: 1 },
                    lastActive: new Date()
                }
            });

            await this.logActivity('INFO', `Chatbot ${matchingFlow.name} iniciado para conversa ${conversationId}`);

            // Executar o nó atual
            await this.executeBotNode(sessionId, botSession, startNode);
        } else {
            // Existe uma sessão ativa, avaliar entrada baseado nas arestas (edges) conectadas ao nó atual
            const currentNodeId = botSession.currentNodeId;
            const edges = await (this.prisma as any).whatsAppBotEdge.findMany({
                where: {
                    flowId: botSession.flowId,
                    sourceNodeId: currentNodeId
                }
            });

            // Encontrar aresta correspondente
            const matchingEdge = edges.find((e: any) => {
                if (e.conditionType === 'option' || e.conditionType === 'equals') {
                    return cleanText === String(e.conditionValue || '').trim().toLowerCase();
                }
                if (e.conditionType === 'contains') {
                    return cleanText.includes(String(e.conditionValue || '').trim().toLowerCase());
                }
                return false;
            }) || edges.find((e: any) => !e.conditionType || e.conditionType === 'default');

            if (matchingEdge) {
                // Mover para o próximo nó
                const nextNode = await (this.prisma as any).whatsAppBotNode.findUnique({
                    where: { id: matchingEdge.targetNodeId }
                });

                if (nextNode) {
                    const updatedSession = await (this.prisma as any).whatsAppBotSession.update({
                        where: { id: botSession.id },
                        data: {
                            currentNodeId: nextNode.id,
                            lastActivity: new Date()
                        },
                        include: {
                            flow: true,
                            currentNode: true
                        }
                    });

                    await this.executeBotNode(sessionId, updatedSession, nextNode);
                } else {
                    await this.closeBotSession(botSession.id, 'completed');
                }
            } else {
                if (botSession.currentNode.nodeType === 'menu') {
                    await this.sendMessage(sessionId, botSession.conversationId, 'Opção inválida. Por favor, tente novamente.');
                }
            }
        }
    }

    private async executeBotNode(sessionId: string, botSession: any, node: any) {
        // Enviar mensagem ou executar ação baseada no tipo de nó
        if (node.content) {
            await this.sendMessage(sessionId, botSession.conversationId, node.content);
        }

        if (node.nodeType === 'close' || node.nodeType === 'end') {
            await this.closeBotSession(botSession.id, 'completed');
            return;
        }

        if (node.nodeType === 'transfer') {
            await this.closeBotSession(botSession.id, 'transferred');
            await (this.prisma as any).conversation.update({
                where: { id: botSession.conversationId },
                data: { status: 'open' }
            }).catch(() => {});
            return;
        }

        const edges = await (this.prisma as any).whatsAppBotEdge.findMany({
            where: {
                flowId: botSession.flowId,
                sourceNodeId: node.id
            }
        });

        if (edges.length === 1 && (!edges[0].conditionType || edges[0].conditionType === 'default')) {
            const nextNode = await (this.prisma as any).whatsAppBotNode.findUnique({
                where: { id: edges[0].targetNodeId }
            });

            if (nextNode) {
                await new Promise(resolve => setTimeout(resolve, 1500));
                
                const updatedSession = await (this.prisma as any).whatsAppBotSession.update({
                    where: { id: botSession.id },
                    data: {
                        currentNodeId: nextNode.id,
                        lastActivity: new Date()
                    },
                    include: {
                        flow: true,
                        currentNode: true
                    }
                });

                await this.executeBotNode(sessionId, updatedSession, nextNode);
            }
        }
    }

    private async closeBotSession(botSessionId: string, status: 'completed' | 'expired' | 'transferred') {
        await (this.prisma as any).whatsAppBotSession.update({
            where: { id: botSessionId },
            data: {
                status,
                expiresAt: new Date()
            }
        }).catch(() => {});
    }

    // ─── Settings ────────────────────────────────────────────────────────────
    // Alias para compatibilidade com o controller de settings
    async getSessionQr(id: string) {
        return this.getSessionQR(id);
    }

    // ─── Status ──────────────────────────────────────────────────────────────
    async sendStatusPost(
        tenantId: string,
        sessionId: string,
        options: { text?: string; bgColor?: string; isGif?: boolean; file?: any; caption?: string }
    ) {
        const session = await this.getSession(sessionId);
        if (!session) {
            throw new Error('Sessão não encontrada');
        }

        if (session.api_type === 'evolution') {
            throw new Error('Publicação de status não suportada na Evolution API no momento.');
        }

        if (!session.socket) {
            throw new Error('Sessão desconectada');
        }

        // Fetch contact JIDs for the tenant to build statusJidList
        const identities = await (this.prisma as any).mod_pluggor_whatsapp_contact_identities.findMany({
            where: {
                tenantId,
                status: 'active',
                jid: {
                    endsWith: '@s.whatsapp.net'
                }
            },
            select: {
                jid: true
            }
        });

        const contacts = await (this.prisma as any).mod_pluggor_whatsapp_contacts.findMany({
            where: {
                tenantId,
                deletedAt: null
            },
            select: {
                phoneOriginal: true
            }
        });

        const jidsFromIdentities = identities.map((i: any) => i.jid);
        const jidsFromContacts = contacts
            .map((c: any) => c.phoneOriginal)
            .filter((p: string) => p && /^\d+$/.test(p))
            .map((p: string) => `${p}@s.whatsapp.net`);

        const statusJidList = Array.from(new Set([...jidsFromIdentities, ...jidsFromContacts])) as string[];

        let sentMsg: any;
        let saved: any;
        let fileType: string = '';

        if (options.file) {
            // Save file using mediaStorage
            saved = await this.mediaStorage.saveMedia(
                tenantId,
                session.name,
                'status',
                options.file.buffer,
                options.file.originalname,
                options.file.mimetype
            );

            fileType = options.file.mimetype.split('/')[0];
            const payload: any = {};
            if (fileType === 'image') {
                payload.image = options.file.buffer; // Pass buffer directly for Baileys
                if (options.caption) payload.caption = options.caption;
            } else if (fileType === 'video') {
                payload.video = options.file.buffer; // Pass buffer directly for Baileys
                if (options.caption) payload.caption = options.caption;
                if (options.isGif) {
                    payload.gifPlayback = true;
                }
            } else {
                throw new Error('Formato de mídia não suportado para status. Use imagem ou vídeo.');
            }

            sentMsg = await session.socket.sendMessage(
                'status@broadcast',
                payload,
                { statusJidList }
            );
        } else if (options.text) {
            const hexColor = (options.bgColor || '#075E54').replace('#', '');
            const backgroundArgb = parseInt('FF' + hexColor, 16);

            sentMsg = await session.socket.sendMessage(
                'status@broadcast',
                {
                    text: options.text,
                    backgroundArgb,
                    font: 1
                },
                { statusJidList }
            );
        } else {
            throw new Error('O status deve conter texto ou uma mídia.');
        }

        // Insert audit event directly for status posted via Pluggor
        try {
            const mediaType = options.file ? fileType : 'text';
            const msgPayload: any = {
                key: {
                    remoteJid: 'status@broadcast',
                    fromMe: true,
                    id: sentMsg?.key?.id || `sent_${Date.now()}`
                },
                messageTimestamp: Math.floor(Date.now() / 1000)
            };

            if (mediaType === 'text') {
                msgPayload.message = {
                    extendedTextMessage: {
                        text: options.text,
                        backgroundColor: options.bgColor || '#075E54'
                    }
                };
            } else {
                const messageKey = mediaType === 'image' ? 'imageMessage' : 'videoMessage';
                msgPayload.message = {
                    [messageKey]: {
                        caption: options.caption || '',
                        mimetype: options.file.mimetype,
                        url: saved.url // The relative public URL!
                    }
                };
            }

            await (this.prisma as any).whatsAppStatusAuditEvent.create({
                data: {
                    tenantId,
                    eventType: 'STATUS_POST',
                    device: 'web',
                    payload: msgPayload
                }
            });
            this.logger.log(`[StatusAudit] Status próprio enviado via Pluggor registrado com sucesso. ID: ${msgPayload.key.id}`);
        } catch (dbErr: any) {
            this.logger.error(`[StatusAudit] Erro ao gravar auditoria de status próprio no envio: ${dbErr.message}`);
        }

        return { success: true, messageId: sentMsg?.key?.id || `sent_${Date.now()}` };
    }

    async deleteStatusPost(tenantId: string, sessionId: string, statusId: string) {
        const session = await this.getSession(sessionId);
        if (!session) {
            throw new Error('Sessão não encontrada');
        }

        if (session.api_type === 'evolution') {
            throw new Error('Exclusão de status não suportada na Evolution API no momento.');
        }

        if (!session.socket) {
            throw new Error('Sessão desconectada');
        }

        // Baileys standard delete pattern (same as deleteMessage for regular chats)
        // For status@broadcast the delete key must use fromMe: true and participant: ownJid
        let revokeResult: any;
        const ownJid = session.socket.user?.id ? normalizeJid(session.socket.user.id) : undefined;
        try {
            revokeResult = await session.socket.sendMessage('status@broadcast', {
                delete: {
                    id: statusId,
                    remoteJid: 'status@broadcast',
                    fromMe: true,
                    participant: ownJid
                }
            });
        } catch (err: any) {
            this.logger.error(`[StatusDelete] Erro ao revogar status ${statusId}: ${err.message}`);
            throw new Error(`Falha ao revogar status no WhatsApp: ${err.message}`);
        }

        // Persist STATUS_REVOKE in DB so getMyStatusPosts immediately excludes it on next call
        try {
            const revokePayload = {
                key: {
                    remoteJid: 'status@broadcast',
                    fromMe: true,
                    id: revokeResult?.key?.id || `revoke_${Date.now()}`
                },
                sessionId,
                messageTimestamp: Math.floor(Date.now() / 1000),
                message: {
                    protocolMessage: {
                        key: {
                            remoteJid: 'status@broadcast',
                            fromMe: true,
                            id: statusId
                        },
                        type: 'REVOKE'
                    }
                }
            };
            const createdRevoke = await (this.prisma as any).whatsAppStatusAuditEvent.create({
                data: {
                    tenantId,
                    eventType: 'STATUS_REVOKE',
                    device: 'web',
                    payload: revokePayload
                }
            });
            this.logger.log(`[StatusAudit] STATUS_REVOKE registrado no banco para ID: ${statusId}`);

            // Notificar alteração de status via websocket para atualização em tempo real
            this.whatsappGateway.notifyWhatsappStatusUpdate(tenantId, {
                eventType: 'STATUS_REVOKE',
                sessionId,
                statusId,
                event: createdRevoke
            });
        } catch (dbErr: any) {
            // Non-fatal: Baileys revoke was sent, just log DB failure
            this.logger.error(`[StatusAudit] Erro ao registrar STATUS_REVOKE no banco: ${dbErr.message}`);
        }

        return { success: true };
    }

    async getMyStatusPosts(tenantId: string, sessionId: string) {
        const session = await this.getSession(sessionId);
        if (!session) {
            throw new Error('Sessão não encontrada');
        }

        const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

        // Fetch STATUS_POST events — filter by sessionId embedded in payload OR by device 'web' sent via Pluggor
        // We also accept posts where payload.sessionId matches (set on Pluggor-sent statuses)
        const posts = await (this.prisma as any).whatsAppStatusAuditEvent.findMany({
            where: {
                tenantId,
                eventType: 'STATUS_POST',
                receivedAt: { gte: last24h }
            },
            orderBy: { receivedAt: 'desc' }
        });

        // Fetch STATUS_REVOKE events for the same period — no sessionId filter needed,
        // revokes are matched by the target statusId which is globally unique
        const revokes = await (this.prisma as any).whatsAppStatusAuditEvent.findMany({
            where: {
                tenantId,
                eventType: 'STATUS_REVOKE'
                // NOTE: no time limit — a revoke can come after the 24h window of the original post
            }
        });

        // Build set of revoked IDs
        const revokedIds = new Set<string>();
        for (const r of revokes) {
            const targetId = (r.payload as any)?.message?.protocolMessage?.key?.id;
            if (targetId) revokedIds.add(targetId);
        }

        // Seen IDs dedup (Baileys may emit the same post multiple times on multi-device)
        const seenIds = new Set<string>();
        const activePosts: any[] = [];

        for (const post of posts) {
            const payload = post.payload as any;
            const msgId = payload?.key?.id;
            const fromMe = payload?.key?.fromMe;

            // Only our own posts
            if (!fromMe) continue;
            // Skip revoked
            if (msgId && revokedIds.has(msgId)) continue;
            // Skip duplicates
            if (msgId && seenIds.has(msgId)) continue;
            if (msgId) seenIds.add(msgId);

            const realMsg = payload?.message;
            let text = '';
            let mediaUrl = '';
            let mimeType = '';
            let bgColor = '';

            if (realMsg) {
                if (realMsg.extendedTextMessage) {
                    text = realMsg.extendedTextMessage.text || '';
                    // backgroundColor may be stored as hex string (Pluggor-sent) or as ARGB int (Baileys-received)
                    const bg = realMsg.extendedTextMessage.backgroundColor
                        || realMsg.extendedTextMessage.backgroundArgb;
                    if (bg) bgColor = String(bg);
                } else if (realMsg.imageMessage) {
                    text = realMsg.imageMessage.caption || '';
                    mimeType = realMsg.imageMessage.mimetype || 'image/jpeg';
                    // Prefer local URL (starts with /uploads/) over expiring CDN URL
                    const rawUrl = realMsg.imageMessage.url || '';
                    mediaUrl = rawUrl.startsWith('/uploads/') || rawUrl.startsWith('http://localhost') || rawUrl.startsWith('/media')
                        ? rawUrl
                        : rawUrl; // CDN URL — still return it; frontend can attempt to load
                } else if (realMsg.videoMessage) {
                    text = realMsg.videoMessage.caption || '';
                    mimeType = realMsg.videoMessage.mimetype || 'video/mp4';
                    const rawUrl = realMsg.videoMessage.url || '';
                    mediaUrl = rawUrl;
                }
            }

            activePosts.push({
                id: msgId,
                receivedAt: post.receivedAt,
                device: post.device,
                text,
                mediaUrl,
                mimeType,
                bgColor
            });
        }

        return activePosts;
    }
}
