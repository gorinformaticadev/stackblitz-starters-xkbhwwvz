'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    Search,
    Send,
    Paperclip,
    User,
    CheckCheck,
    MessageSquare,
    X,
    Loader2,
    Bot,
    Check,
    UserCheck,
    Users,
    Smile,
    MoreVertical,
    Phone,
    ArrowLeft,
    Sparkles,
    Trash2,
    Calendar,
    ChevronRight,
    MapPin,
    MessageCircle,
    ExternalLink,
    Download,
    FileText,
    Forward,
    Ban,
    Terminal,
    Clock,
    AlertCircle,
    Eye,
    Pencil,
    ChevronDown,
    MoreHorizontal,
    Copy,
    Reply,
    CheckSquare,
    Radio,
    Wand2,
    ImageIcon
} from 'lucide-react';

const getQuotedDescription = (type: string, content: string) => {
    if (content && content.startsWith('{') && content.endsWith('}')) {
        return content;
    }
    const t = String(type || 'text').toLowerCase();
    if (t.includes('image') || t === 'image') return `📷 Foto${content ? `: ${content}` : ''}`;
    if (t.includes('video') || t === 'video') return `🎥 Vídeo${content ? `: ${content}` : ''}`;
    if (t.includes('audio') || t === 'audio') return `🎤 Áudio`;
    if (t.includes('document') || t === 'document' || t === 'pdf') return `📄 Documento${content ? `: ${content}` : ''}`;
    if (t === 'sticker') return `💟 Figurinha`;
    if (t === 'location') return `📍 Localização`;
    if (t === 'contact') return `👤 Contato`;
    return content;
};

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import api from '@/lib/api';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/use-toast';

// Telemetria Forense SRE
const instanceId = typeof window !== 'undefined' 
    ? (window as any).__wsInstanceId || ((window as any).__wsInstanceId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`)
    : 'SSR';
let globalMountCount = 0;
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { WhatsappDevTerminal } from '../../components/WhatsappDevTerminal';
import { io, Socket } from 'socket.io-client';
import { useAuth } from '@/contexts/AuthContext';
import { EmojiPickerPopover } from '../../components/EmojiPickerPopover';
import { QuickMessagesTrigger } from '../../components/QuickMessagesTrigger';
import { useMessageStore } from './stores/message.store';
import { messageService } from './services/message.service';
import { useConversationStore } from './stores/conversation.store';
import { useUiStore } from './stores/ui.store';
import { usePresenceStore } from './stores/presence.store';
import { useSidebarLogic } from './hooks/useSidebarLogic';
import { ChatSidebar } from './components/ChatSidebar';
import { ChatHeader } from './components/ChatHeader';
import { ChatMessagesArea } from './components/ChatMessagesArea';
import { ChatInputArea } from './components/ChatInputArea';
import { ImageEditorModal } from './components/ImageEditorModal';

import { ForwardMessageModal } from './components/ForwardMessageModal';
import { TransferTicketModal } from './components/TransferTicketModal';
import { TagModal } from './components/TagModal';
import { PixPaymentModal } from './components/PixPaymentModal';
import { TemplateSelectionModal } from './components/TemplateSelectionModal';
import { GroupSettingsDrawer } from './components/GroupSettingsDrawer';
import { mergeNormalizedTicketFields } from './utils/ticketNormalizer';
import { getTicketCounts, getVisibleTabs, getNextVisibleTab } from './utils/ticketTabs';
import { useTicketSync } from '@/hooks/useTicketSync';
import { useNotificationContext } from '@/providers/NotificationProvider';
import {
    DOMAIN_NOTIFICATION_NAVIGATION_EVENT,
    clearPendingChatSelection,
    findConversationForPendingSelection,
    hasPendingChatSelection,
    persistDomainNotificationNavigation,
    readPendingChatSelection,
    readPendingChatSelectionFromSearch,
} from '@/lib/notifications/domain-notification-navigation';

// Chave de criptografia derivada do fingerprint do navegador
const getEncryptionKey = async (): Promise<string> => {
    if (typeof window === 'undefined') return 'fallback-key-32-chars-long-12345';

    try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return 'fallback-key-32-chars-long-12345';

        ctx.textBaseline = 'top';
        ctx.font = '14px Arial';
        ctx.fillText('Browser fingerprint', 2, 2);

        const fingerprint = canvas.toDataURL();
        const encoder = new TextEncoder();
        const data = encoder.encode(fingerprint);
        const hashBuffer = await crypto.subtle.digest('SHA-256', data);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('')
            .substring(0, 32);
    } catch {
        return 'fallback-key-32-chars-long-12345';
    }
};

// Criptografia simples XOR (melhor que texto plano)
const encrypt = async (text: string): Promise<string> => {
    try {
        const key = await getEncryptionKey();
        let result = '';
        for (let i = 0; i < text.length; i++) {
            result += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
        }
        return btoa(result);
    } catch {
        return btoa(text); // Fallback sem criptografia
    }
};

const decrypt = async (encryptedText: string): Promise<string> => {
    try {
        const key = await getEncryptionKey();
        const text = atob(encryptedText);
        let result = '';
        for (let i = 0; i < text.length; i++) {
            result += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
        }
        return result;
    } catch {
        try {
            return atob(encryptedText); // Fallback sem descriptografia
        } catch {
            return '';
        }
    }
};

const getToken = async (): Promise<string | null> => {
    if (typeof window !== 'undefined') {
        try {
            // Tentar ler do cookie primeiro
            const cookies = document.cookie.split(';');
            const tokenCookie = cookies.find((c) => c.trim().startsWith('accessToken='));
            if (tokenCookie) {
                return tokenCookie.split('=')[1];
            }
        } catch {
            // Ignora erro ao ler cookie
        }

        // Fallback para sessionStorage
        const encrypted = sessionStorage.getItem('@App:token');
        if (encrypted) {
            return await decrypt(encrypted);
        }
    }
    return null;
};

const safeFormat = (d: string | null | undefined, fmt: string) => {
    if (!d) return '';
    const dt = new Date(d);
    return isNaN(dt.getTime()) ? '' : format(dt, fmt, { locale: ptBR });
};

const getMediaUrl = (url: string) => {
    if (!url) return '';
    if (url.startsWith('http')) return url;
    const apiBase = api.defaults.baseURL || '';
    const origin = apiBase.replace(/\/api$/, '') || 'http://localhost:4000';
    return `${origin}${url}`;
};

const toHumanPhone = (value: any) => {
    const raw = String(value || '').trim();
    if (!raw || raw.includes('@lid')) return '';
    return raw.replace(/@s\.whatsapp\.net/g, '').replace(/\D/g, '');
};

const getConversationPhone = (conversation: any) => {
    const candidates = [
        conversation?.contact_phone,
        conversation?.contactPhone,
        conversation?.contact?.phone_formatted,
        conversation?.contact?.phone,
        conversation?.remote_jid,
        conversation?.remoteJid,
    ];

    for (const candidate of candidates) {
        const phone = toHumanPhone(candidate);
        if (phone) return phone;
    }

    return '';
};

const getConversationSession = (conversation: any) => String(
    conversation?.session_id ||
    conversation?.sessionId ||
    conversation?.instance_id ||
    conversation?.instanceId ||
    ''
);

const getConversationTimestamp = (conversation: any) => {
    const value =
        conversation?.last_message_time ||
        conversation?.lastMessageTime ||
        conversation?.updated_at ||
        conversation?.updatedAt ||
        conversation?.created_at ||
        conversation?.createdAt;
    const time = value ? new Date(value).getTime() : 0;
    return Number.isFinite(time) ? time : 0;
};

const getConversationKey = (conversation: any) => {
    const session = getConversationSession(conversation);
    const isGroup = Boolean(conversation?.is_group ?? conversation?.isGroup);
    const altJid = String(conversation?.alt_jid || conversation?.altJid || '');
    if (isGroup && altJid) return `${session}:group:${altJid}`;
    if (isGroup && conversation?.conversation_id) return `${session}:group:${conversation.conversation_id}`;

    const phone = getConversationPhone(conversation);
    if (session && phone) return `${session}:${phone}`;
    return String(conversation?.id || `${session}:${phone}`);
};

const normalizePhoneNumber = (phone: string) => {
    if (!phone) return '';
    if (String(phone).includes('@lid')) return '';
    let normalized = String(phone).replace(/@lid/g, '').replace(/@jid/g, '').replace(/\D/g, '');
    
    // Se tem 13 digitos e comeca com 55, remover prefixo
    if (normalized.length === 13 && normalized.startsWith('55')) {
        normalized = normalized.substring(2);
    }
    // Se tem mais de 13 digitos, truncar para 11 (remover extensao)
    else if (normalized.length > 13) {
        normalized = normalized.substring(0, 11);
    }
    // Se tem 12 digitos, pode ser 55 + 10 ou numero longo, tenta remover 55
    else if (normalized.length === 12 && normalized.startsWith('55')) {
        normalized = normalized.substring(2);
    }
    
    // Formatar conforme o comprimento
    if (normalized.length === 11) {
        return `(${normalized.slice(0, 2)}) ${normalized.slice(2, 7)}-${normalized.slice(7)}`;
    }
    if (normalized.length === 10) {
        return `(${normalized.slice(0, 2)}) ${normalized.slice(2, 6)}-${normalized.slice(6)}`;
    }
    // Se ainda nao esta no formato correto, retornar como esta
    return normalized;
};

const dedupeConversations = (items: any[]) => {
    const byContact = new Map<string, any>();

    for (const conversation of items) {
        const key = getConversationKey(conversation);
        const current = byContact.get(key);
        if (!current || getConversationTimestamp(conversation) >= getConversationTimestamp(current)) {
            byContact.set(key, conversation);
        }
    }

    return Array.from(byContact.values()).sort(
        (a, b) => getConversationTimestamp(b) - getConversationTimestamp(a)
    );
};

const formatWhatsAppText = (text: string) => {
    if (!text || typeof text !== 'string') return text || null;

    // 1. Extrai blocos de código multi-linhas para não serem quebrados pelas linhas
    const blocks = text.split(/(```[\s\S]*?```)/g);
    
    const parseInline = (inlineText: string, baseKey: string) => {
        const parts = inlineText.split(/(`[^`\n]+`|\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g);
        return parts.map((part, index) => {
            const key = `${baseKey}-${index}`;
            if (part.startsWith('`') && part.endsWith('`')) {
                return <code key={key} className="bg-slate-800/10 dark:bg-slate-200/10 rounded px-1.5 py-0.5 font-mono text-[13px]">{part.slice(1, -1)}</code>;
            }
            if (part.startsWith('*') && part.endsWith('*')) {
                return <strong key={key} className="font-extrabold text-slate-900 dark:text-white drop-shadow-sm">{part.slice(1, -1)}</strong>;
            }
            if (part.startsWith('_') && part.endsWith('_')) {
                return <em key={key} className="italic">{part.slice(1, -1)}</em>;
            }
            if (part.startsWith('~') && part.endsWith('~')) {
                return <s key={key} className="line-through">{part.slice(1, -1)}</s>;
            }
            return <span key={key}>{part}</span>;
        });
    };

    return blocks.map((block, bIndex) => {
        if (block.startsWith('```') && block.endsWith('```')) {
            return (
                <code key={`code-${bIndex}`} className="bg-slate-800/10 dark:bg-slate-200/10 rounded px-2 py-2 font-mono text-[13px] block whitespace-pre-wrap my-1.5 overflow-x-auto">
                    {block.slice(3, -3)}
                </code>
            );
        }

        const lines = block.split('\n');
        const result = [];
        
        let listType = ''; 
        let listItems: React.ReactNode[] = [];

        const flushList = () => {
            if (listItems.length > 0) {
                if (listType === 'ul') {
                    result.push(<ul key={`ul-${bIndex}-${result.length}`} className="list-disc list-inside my-1 space-y-0.5">{[...listItems]}</ul>);
                } else {
                    result.push(<ol key={`ol-${bIndex}-${result.length}`} className="list-decimal list-inside my-1 space-y-0.5">{[...listItems]}</ol>);
                }
                listItems = [];
                listType = '';
            }
        };

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            
            // Pula a última linha se for apenas uma quebra vazia no final do bloco
            if (i === lines.length - 1 && line === '' && lines.length > 1) {
                continue;
            }
            
            // Lista não numerada
            const ulMatch = line.match(/^[-*]\s+(.*)$/);
            if (ulMatch) {
                if (listType !== 'ul') flushList();
                listType = 'ul';
                listItems.push(<li key={`li-${i}`}>{parseInline(ulMatch[1], `li-${i}`)}</li>);
                continue;
            }
            
            // Lista numerada
            const olMatch = line.match(/^\d+\.\s+(.*)$/);
            if (olMatch) {
                if (listType !== 'ol') flushList();
                listType = 'ol';
                listItems.push(<li key={`li-${i}`}>{parseInline(olMatch[1], `li-${i}`)}</li>);
                continue;
            }

            // Citação (Blockquote)
            const quoteMatch = line.match(/^>\s+(.*)$/);
            if (quoteMatch) {
                flushList();
                result.push(
                    <blockquote key={`bq-${i}`} className="border-l-4 border-emerald-500/50 pl-3 italic my-1 py-1 text-slate-700 dark:text-slate-300 bg-emerald-500/5 rounded-r">
                        {parseInline(quoteMatch[1], `bq-${i}`)}
                    </blockquote>
                );
                continue;
            }

            flushList();
            
            // Linha normal
            result.push(
                <div key={`line-${i}`} className="min-h-[1.25rem] break-words">
                    {line.length === 0 ? <br /> : parseInline(line, `line-${i}`)}
                </div>
            );
        }
        
        flushList();
        return <React.Fragment key={`frag-${bIndex}`}>{result}</React.Fragment>;
    });
};

const getMessageDate = (message: any) => message?.created_at || message?.createdAt || message?.timestamp;

const getDateKey = (value: string | Date | null | undefined) => {
    if (!value) return '';
    const date = new Date(value);
    if (isNaN(date.getTime())) return '';
    return format(date, 'yyyy-MM-dd');
};

const formatDateSeparator = (value: string | Date | null | undefined) => {
    if (!value) return 'Data da mensagem';
    const date = new Date(value);
    if (isNaN(date.getTime())) return 'Data da mensagem';
    return format(date, "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
};

const formatTicketClosedAt = (value: string | Date | null | undefined) => {
    if (!value) return 'Ticket resolvido';
    const date = new Date(value);
    if (isNaN(date.getTime())) return 'Ticket resolvido';
    return `Ticket resolvido em: ${format(date, 'dd/MM/yyyy HH:mm', { locale: ptBR })}`;
};

const isTicketClosedMessage = (message: any) =>
    message?.type === 'ticket_closed' ||
    message?.message_type === 'ticket_closed' ||
    message?.status === 'system' && /ticket (fechado|resolvido)/i.test(String(message?.content || ''));

const hasRenderableMessagePayload = (message: any) => Boolean(
    String(message?.content || '').trim() ||
    message?.media_url ||
    message?.mediaUrl ||
    message?.media_mime_type ||
    message?.mediaMimeType ||
    message?.media_filename ||
    message?.mediaFilename ||
    (message?.type && message.type !== 'reactionMessage')
);

type ChatTimelineItem =
    | { kind: 'date'; id: string; label: string }
    | { kind: 'ticket'; id: string; label: string }
    | { kind: 'closed'; id: string; label: string }
    | { kind: 'system_event'; id: string; label: string }
    | { kind: 'message'; id: string; message: any };

const buildChatTimeline = (items: any[], isGroup: boolean = false, currentTicketNumber?: number | null): ChatTimelineItem[] => {
    const timeline: ChatTimelineItem[] = [];
    let currentDateKey = '';
    const totalTickets = items.filter(isTicketClosedMessage).length + 1;
    let currentTicketIndex = 1;
    let needsTicketHeader = true;

    items.forEach((message, index) => {
        const messageDate = getMessageDate(message);
        const dateKey = getDateKey(messageDate);

        if (dateKey && dateKey !== currentDateKey) {
            currentDateKey = dateKey;
            timeline.push({
                kind: 'date',
                id: `date-${dateKey}-${index}`,
                label: formatDateSeparator(messageDate)
            });
        }

        if (!isGroup && needsTicketHeader) {
            const isLastTicket = currentTicketIndex === totalTickets;
            let label = 'Atendimento Anterior';
            
            if (isLastTicket && currentTicketNumber) {
                const parsedDate = messageDate ? new Date(messageDate) : new Date();
                const year = isNaN(parsedDate.getTime()) ? new Date().getFullYear() : parsedDate.getFullYear();
                label = `Ticket ${year}${currentTicketNumber}`;
            }

            timeline.push({
                kind: 'ticket',
                id: `ticket-${currentTicketIndex}-${index}`,
                label
            });
            needsTicketHeader = false;
        }

        if (isTicketClosedMessage(message)) {
            timeline.push({
                kind: 'closed',
                id: `closed-${message.id || index}`,
                label: formatTicketClosedAt(messageDate)
            });
            currentTicketIndex += 1;
            needsTicketHeader = true;
            return;
        }

        if (message.is_system_event) {
            // Se for grupo, ocultar a mensagem de "TICKET CRIADO"
            if (isGroup && String(message.content).toUpperCase().includes('TICKET CRIADO')) {
                return;
            }

            timeline.push({
                kind: 'system_event',
                id: `event-${message.id || index}`,
                label: message.content || 'Evento de sistema'
            });
            return;
        }

        if (!hasRenderableMessagePayload(message) && !message.is_deleted) {
            return;
        }

        timeline.push({
            kind: 'message',
            id: String(message.id || message.message_id || index),
            message
        });
    });

    return timeline;
};

export default function WhatsappChatPage() {
    const router = useRouter();
    const { toast } = useToast();
    const { user } = useAuth();

    // Sincronização em tempo real com concorrência otimista e micro-batching
    useTicketSync();

    // Notificações do Domínio
    const { markAsRead, markAsResolved, notifications: domainNotifications } = useNotificationContext();

    const conversations = useConversationStore(s => s.conversations) as any[];
    const setConversations = useConversationStore(s => s.setConversations);
    const setStoreLoading = useConversationStore(s => s.setIsLoading);
    const messages = useMessageStore(s => s.messages) as any[];
    const setMessages = useMessageStore(s => s.setMessages);
    const replaceMessage = useMessageStore(s => s.replaceMessage);
    const addOrUpdateMessage = useMessageStore(s => s.addOrUpdateMessage);
    const patchMessageStatus = useMessageStore(s => s.patchMessageStatus);
    const selected = useConversationStore(s => s.selectedConversation) as any;
    const setSelected = useConversationStore(s => s.setSelectedConversation);
    const activeTicketIdRef = useRef<string | null>(null);
    const activeConversationIdRef = useRef<string | null>(null);
    
    // UI Store states
    const search = useUiStore(s => s.searchQuery);
    const setSearch = useUiStore(s => s.setSearchQuery);
    const searchExpanded = useUiStore(s => s.searchExpanded);
    const setSearchExpanded = useUiStore(s => s.setSearchExpanded);
    const tab = useUiStore(s => s.tab);
    const setTab = useUiStore(s => s.setTab);
    const atendendoSubFilter = useUiStore(s => s.atendendoSubFilter);
    const setAtendendoSubFilter = useUiStore(s => s.setAtendendoSubFilter);
    const queueModalOpen = useUiStore(s => s.queueModalOpen);
    const setQueueModalOpen = useUiStore(s => s.setQueueModalOpen);
    const queueSearch = useUiStore(s => s.queueSearch);
    const setQueueSearch = useUiStore(s => s.setQueueSearch);
    
    const [connections, setConnections] = useState<any[]>([]);
    const [queues, setQueues] = useState<any[]>([]);
    const [hasConnectionsPermission, setHasConnectionsPermission] = useState<boolean | null>(null);
    const [input, setInput] = useState('');
    const [inputResetKey, setInputResetKey] = useState(0);
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [botToggling, setBotToggling] = useState(false);

    const [isSignatureEnabled, setIsSignatureEnabled] = useState(false);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const stored = localStorage.getItem('pluggor_chat_signature_enabled');
            if (stored === 'true') {
                setIsSignatureEnabled(true);
            }
        }
    }, []);

    const toggleSignature = () => {
        setIsSignatureEnabled((prev) => {
            const next = !prev;
            if (typeof window !== 'undefined') {
                localStorage.setItem('pluggor_chat_signature_enabled', String(next));
            }
            return next;
        });
    };

    const [showDeletedId, setShowDeletedId] = useState<string | null>(null);
    const [showEditHistoryId, setShowEditHistoryId] = useState<string | null>(null);
    const [resolving, setResolving] = useState(false);
    const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
    const [editInputText, setEditInputText] = useState('');
    
    // Lazy Avatar Enrichment
    const avatarMapRef = useRef(new Map<number, string>());
    const [, setAvatarTick] = useState(0);
    const [deletingMessageId, setDeletingMessageId] = useState<string | null>(null);
    const [contextMenuMsg, setContextMenuMsg] = useState<any | null>(null);
    const [contextMenuCoords, setContextMenuCoords] = useState<{ x: number; y: number } | null>(null);
    const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
    const [cannedReplies, setCannedReplies] = useState<any[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const presenceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [contactPresence, setContactPresence] = useState<string | null>(null);
    const endRef = useRef<HTMLDivElement>(null);
    const clearPresence = (ticketId: string) => {
        setContactPresence(null);
    };

    const sendingRef = useRef(false);
    const socketRef = useRef<Socket | null>(null);
    const lastReadPositionRef = useRef<Record<string, string>>({});

    useEffect(() => {
        activeTicketIdRef.current = selected?.id || null;
        activeConversationIdRef.current = selected?.conversation_id || null;
    }, [selected?.id, selected?.conversation_id]);

    // Sidebar resizing states
    const [sidebarWidth, setSidebarWidth] = useState(340);
    const [isResizing, setIsResizing] = useState(false);
    const sidebarRef = useRef<HTMLDivElement>(null);

    // Drag-drop states
    const [isDragOver, setIsDragOver] = useState(false);
    const [dragOverCaption, setDragOverCaption] = useState('');

    // Contact sidebar states
    const [showContactSidebar, setShowContactSidebar] = useState(false);
    const [selectedContactForSidebar, setSelectedContactForSidebar] = useState<any>(null);

    // Group sidebar states
    const [showGroupSidebar, setShowGroupSidebar] = useState(false);

    const handleOpenGroupSidebar = () => {
        setShowGroupSidebar(true);
    };

    const startResizing = (mouseDownEvent: React.MouseEvent) => {
        mouseDownEvent.preventDefault();
        setIsResizing(true);
    };

    const handleOpenContactSidebar = (contact: any) => {
        setSelectedContactForSidebar(contact);
        setShowContactSidebar(true);
    };

    useEffect(() => {
        const handleMouseMove = (mouseMoveEvent: MouseEvent) => {
            if (!isResizing || !sidebarRef.current) return;
            const sidebarRect = sidebarRef.current.getBoundingClientRect();
            const newWidth = mouseMoveEvent.clientX - sidebarRect.left;
            if (newWidth >= 260 && newWidth <= 500) {
                setSidebarWidth(newWidth);
            }
        };

        const handleMouseUp = () => {
            setIsResizing(false);
        };

        if (isResizing) {
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
            document.body.style.userSelect = 'none';
        } else {
            document.body.style.userSelect = '';
        }

        return () => {
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
            document.body.style.userSelect = '';
        };
    }, [isResizing]);

    // Fetch current user details
    useEffect(() => {
        const fetchUser = async () => {
            try {
                const res = await api.get('/auth/me');
                setCurrentUser(res.data?.user || res.data);
            } catch { /* silencioso */ }
        };
        fetchUser();
    }, []);

    // Fetch connections and check permissions
    useEffect(() => {
        const checkPermAndFetch = async () => {
            try {
                const { PermissionService } = await import('../../services/permissionService');
                const allowed = await PermissionService.checkPermission('whatsapp', 'view_connections');
                setHasConnectionsPermission(allowed);
                
                if (allowed) {
                    const [sessionsRes, queuesRes] = await Promise.all([
                        api.get('/whatsapp/sessions'),
                        api.get('/whatsapp/queues')
                    ]);
                    setConnections(Array.isArray(sessionsRes.data) ? sessionsRes.data : []);
                    setQueues(Array.isArray(queuesRes.data) ? queuesRes.data : []);
                }
            } catch (e) {
                console.error('Erro ao buscar conexões/permissões:', e);
            }
        };
        
        checkPermAndFetch();
        
        const interval = setInterval(async () => {
            try {
                const { PermissionService } = await import('../../services/permissionService');
                const allowed = await PermissionService.checkPermission('whatsapp', 'view_connections');
                setHasConnectionsPermission(allowed);
                if (allowed) {
                    const [sessionsRes, queuesRes] = await Promise.all([
                        api.get('/whatsapp/sessions'),
                        api.get('/whatsapp/queues')
                    ]);
                    setConnections(Array.isArray(sessionsRes.data) ? sessionsRes.data : []);
                    setQueues(Array.isArray(queuesRes.data) ? queuesRes.data : []);
                }
            } catch (e) { /* silencioso */ }
        }, 15000);
        
        return () => clearInterval(interval);
    }, []);

    const updateReadPosition = async (ticketId: string, lastReadMessageId: string) => {
        if (!ticketId || !lastReadMessageId) return;
        if (lastReadPositionRef.current[ticketId] === lastReadMessageId) return;

        lastReadPositionRef.current[ticketId] = lastReadMessageId;
        setMessages((prev: any[]) => {
            const index = prev.findIndex((message) => message.id === lastReadMessageId);
            if (index < 0) return prev;
            const newMessages = prev.map((message, messageIndex) => (
                messageIndex <= index ? { ...message, isUnreadByCurrentUser: false } : message
            ));
            return newMessages;
        });

        // Conecta leitura ao domínio de notificações
        const relatedNotifications = domainNotifications.filter((n) => {
            if (n.read) return false;
            const sourcePayload = n.metadata?.sourcePayload as any;
            return (
                n.metadata?.ticketId === ticketId ||
                sourcePayload?.ticketId === ticketId ||
                sourcePayload?.conversationId === selected?.conversation_id
            );
        });

        for (const notification of relatedNotifications) {
            markAsRead(notification.id);
        }

        try {
            await api.post(`/whatsapp/tickets/${ticketId}/read-state`, { lastReadMessageId });
        } catch (err) {
            console.error('Erro ao atualizar posicao de leitura', err);
        }
    };

    const fetchConversations = async () => {
        try {
            const [atendendoRes, pendentesRes, resolvidosRes] = await Promise.all([
                api.get('/whatsapp/tickets', { params: { tab: 'atendendo' } }),
                api.get('/whatsapp/tickets', { params: { tab: 'pendentes' } }),
                api.get('/whatsapp/tickets', { params: { tab: 'resolvidos' } }),
            ]);
            const rawTickets = [
                ...(Array.isArray(atendendoRes.data) ? atendendoRes.data : []),
                ...(Array.isArray(pendentesRes.data) ? pendentesRes.data : []),
                ...(Array.isArray(resolvidosRes.data) ? resolvidosRes.data : []),
            ];
            
            const mappedConversations = rawTickets.map(t => mergeNormalizedTicketFields({
                id: t.id,
                contact_id: t.contactId || t.contact?.id,
                contact_name: t.contact?.nome_exibicao || t.conversation?.contactName || t.contactName,
                contact_phone: toHumanPhone(t.contact?.phone_formatted || t.contact?.phone || t.contactPhone),
                unreadCount: activeTicketIdRef.current === t.id ? 0 : t.unreadCount,
                last_message: t.lastMessagePreview,
                last_message_time: t.lastInteractionAt,
                botActive: t.botActive === true,
                bot_paused: !t.botActive,
                assigned_staff: t.assignedUserId,
                assigned_name: t.assignedUserName,
                status: t.status,
                ticket_number: t.ticketNumber,
                conversation_id: t.conversationId,
                session_id: t.conversation?.sessionId,
                department_id: t.departmentId,
                profile_picture: t.contact?.profile_picture || t.conversation?.profilePicture || t.profilePicture || t.profile_picture,
                isPinned: t.conversation?.isPinned ?? false,
                isArchived: t.conversation?.isArchived ?? false,
                isMuted: t.conversation?.isMuted ?? false,
                logicalTime: t.logicalTime ?? 1,
                // Metadados de grupo
                is_group: t.conversation?.isGroup ?? t.isGroup ?? false,
                alt_jid: t.conversation?.altJid ?? t.altJid ?? null,
                _ticket: t
            }));

            const nextConversations = dedupeConversations(mappedConversations);
            setConversations(nextConversations);
            setSelected((current: any) => {
                if (!current) return current;
                return nextConversations.find(c => c.id === current.id) ||
                    nextConversations.find(c => getConversationKey(c) === getConversationKey(current)) ||
                    current;
            });
        } catch (err) { console.error('Erro ao buscar tickets', err); }
        finally { setLoading(false); setStoreLoading(false); }
    };

    const fetchMessages = async (id: string) => {
        try {
            const res = await api.get(`/whatsapp/tickets/${id}/timeline`);
            const data = Array.isArray(res.data) ? res.data : [];
            
            const mappedMessages = data.map(item => {
                if (item.timelineType === 'event') {
                    return {
                        id: item.id,
                        content: item.message,
                        is_system_event: true,
                        created_at: item.date,
                        event_type: item.eventType,
                        updatedAt: item.updatedAt || item.updated_at || item.date
                    };
                }
                return {
                    id: item.id,
                    externalMessageId: item.externalMessageId,
                    content: item.editedContent || item.content,
                    is_from_me: item.direction === 'out',
                    direction: item.direction,
                    isUnreadByCurrentUser: item.isUnreadByCurrentUser === true,
                    created_at: item.date,
                    media_url: item.mediaUrl,
                    media_mime_type: item.mediaMimeType,
                    media_filename: item.mediaFilename,
                    status: item.status,
                    type: item.type,
                    is_edited: !!item.editedContent,
                    is_deleted: !!item.deleted,
                    deleted_at: item.deletedAt,
                    edit_history: item.editHistory,
                    is_group: item.is_group ?? item.isGroup ?? false,
                    alt_jid: item.alt_jid || item.altJid || null,
                    participant_jid: item.participant_jid || item.participantJid || null,
                    participant_name: item.participant_name || item.participantName || item.senderName || item.sender_name || null,
                    participant_profile_picture: item.participant_profile_picture || item.participantProfilePicture || null,
                    participant_contact: item.participant_contact || item.participantContact || null,
                    location_data: item.locationData,
                    reactions: item.reactions || null,
                    quoted_message_id: item.quotedMessageId || item.quoted_message_id,
                    quoted_content: getQuotedDescription(
                        item.quotedType || item.quoted_type || 'text',
                        item.quotedContent || item.quoted_content || ''
                    ),
                    quoted_sender: item.quotedSender || item.quoted_sender || null,
                    quoted_type: item.quotedType || item.quoted_type || 'text',
                    is_forwarded: item.isForwarded || item.is_forwarded || false,
                    updatedAt: item.updatedAt || item.updated_at
                };
            });
            setMessages(mappedMessages as any[]);

            // Ao abrir o chat, marcar leitura imediatamente no último item para:
            // 1) zerar unreadCount do ticket no backend
            // 2) disparar message.read.v1 e limpar TODAS as notificações do ticket no Notification Domain
            // (isso evita o badge "preso" quando existe histórico antigo com várias notificações).
            const lastRealMessage = [...mappedMessages]
              .reverse()
              .find((m: any) => !m.is_system_event && (m.externalMessageId || m.id));

            const lastReadMessageId = lastRealMessage?.externalMessageId || lastRealMessage?.id;
            if (lastReadMessageId) {
                void updateReadPosition(id, String(lastReadMessageId));
            }
        } catch { setMessages([]); }
    };

    const syncPendingSelectionFromUrl = () => {
        if (typeof window === 'undefined') return false;
        const fromSearch = readPendingChatSelectionFromSearch(window.location.search);
        if (!hasPendingChatSelection(fromSearch)) {
            return false;
        }

        if (fromSearch.ticketId) {
            persistDomainNotificationNavigation(
                { label: 'Abrir ticket', href: '/modules/whatsapp/pages/chat', storageKey: 'selectTicket', storageValue: fromSearch.ticketId },
                window.localStorage
            );
        } else if (fromSearch.conversationId) {
            persistDomainNotificationNavigation(
                { label: 'Abrir conversa', href: '/modules/whatsapp/pages/chat', storageKey: 'selectConversation', storageValue: fromSearch.conversationId },
                window.localStorage
            );
        } else if (fromSearch.contactId) {
            persistDomainNotificationNavigation(
                { label: 'Abrir conversa', href: '/modules/whatsapp/pages/chat', storageKey: 'selectContact', storageValue: fromSearch.contactId },
                window.localStorage
            );
        }

        const cleanedUrl = `${window.location.pathname}${window.location.hash || ''}`;
        window.history.replaceState(window.history.state, '', cleanedUrl);
        return true;
    };

    // Fetch conversations on mount
    useEffect(() => { 
        syncPendingSelectionFromUrl();
        fetchConversations(); 
    }, []);

    // Check for ticket to select on page load
    useEffect(() => {
        const pendingSelection = readPendingChatSelection(localStorage);

        if (hasPendingChatSelection(pendingSelection)) {
            // If there's a pending chat selection, fetch conversations immediately.
            fetchConversations();
        }
    }, []);

    useEffect(() => {
        const pendingSelection = readPendingChatSelection(localStorage);
        if (!hasPendingChatSelection(pendingSelection) || conversations.length === 0) {
            return;
        }

        const conversation = findConversationForPendingSelection(conversations, pendingSelection);
        if (conversation) {
            setSelected(conversation as any);
            clearPendingChatSelection(localStorage);
        }
    }, [conversations]);

    useEffect(() => {
        const handleDomainNavigation = () => {
            const pendingSelection = readPendingChatSelection(localStorage);
            if (!hasPendingChatSelection(pendingSelection)) {
                return;
            }

            const conversation = findConversationForPendingSelection(conversations, pendingSelection);
            if (conversation) {
                setSelected(conversation as any);
                clearPendingChatSelection(localStorage);
                return;
            }

            fetchConversations();
        };

        window.addEventListener(DOMAIN_NOTIFICATION_NAVIGATION_EVENT, handleDomainNavigation as EventListener);
        return () => {
            window.removeEventListener(DOMAIN_NOTIFICATION_NAVIGATION_EVENT, handleDomainNavigation as EventListener);
        };
    }, [conversations]);

    useEffect(() => {
        if (tab === 'atendendo' && atendendoSubFilter === 'meus' && !currentUser?.id) {
            return;
        }

        const counts = getTicketCounts(conversations, { userId: currentUser?.id });
        const visible = getVisibleTabs(counts);
        const next = getNextVisibleTab(
            { tab, view: tab === 'atendendo' ? atendendoSubFilter : 'default' },
            visible,
        );

        if (next.tab !== tab) {
            setTab(next.tab);
        }
        if (next.tab === 'atendendo' && next.view !== atendendoSubFilter) {
            setAtendendoSubFilter(next.view as any);
        }
    }, [conversations, currentUser?.id, tab, atendendoSubFilter, setTab, setAtendendoSubFilter]);

    const [isConnected, setIsConnected] = useState(false);

    // Fetch messages once when selected ticket changes
    useEffect(() => { 
        if (selected?.id) { 
            const ticketId = selected.id;
            setConversations((prev: any[]) => prev.map((conv) => (
                conv.id === ticketId ? { ...conv, unreadCount: 0, unread_count: 0 } : conv
            )));
            setSelected((current: any) => (
                current?.id === ticketId ? { ...current, unreadCount: 0, unread_count: 0 } : current
            ));
            fetchMessages(selected.id);
            // Resetar presence ao trocar de conversa
            setContactPresence(null);
            clearPresence(selected.id);
            if (presenceTimeoutRef.current) clearTimeout(presenceTimeoutRef.current);
        } 
    }, [selected?.id]);

    // Sincronização estrita de salas do WebSocket (join/leave)
    useEffect(() => {
        const socket = socketRef.current;
        const conversationId = selected?.conversation_id;
        const isGroup = selected?.is_group || selected?.isGroup;

        if (!socket || !conversationId) return;

        socket.emit('join_conversation', { 
            conversationId,
            isGroup
        });

        return () => {
            socket.emit('leave_conversation', { 
                conversationId,
                isGroup
            });
        };
    }, [selected?.conversation_id, selected?.is_group, selected?.isGroup, isConnected]);

    // Socket.IO real-time event-driven synchronization hook
    useEffect(() => {
        globalMountCount++;
        const currentMount = globalMountCount;
        let socket: Socket | null = null;
        let active = true;

        console.log('[WS_LIFECYCLE_TRACE] useEffect hook mount in page.tsx', {
            instanceId,
            mountCount: currentMount,
            timestamp: Date.now()
        });
        
        const initSocket = async () => {
            if (loading || connections.length === 0) return; // Do not connect if there are no connections

            let tenantStr = user?.tenantId || '';
            const isSuperAdmin = user?.role === 'SUPER_ADMIN';

            if (!tenantStr && !isSuperAdmin) {
                return; // Do not connect if there's no valid tenantId
            }

            const token = await getToken();
            if (!active) {
                console.log('[WS_LIFECYCLE_TRACE] initSocket aborted due to hook unmount (active=false)', {
                    instanceId,
                    mountCount: currentMount
                });
                return;
            }

            const backendUrl = process.env.NEXT_PUBLIC_API_URL || '/api';
            let baseUrl = backendUrl.replace(/\/api$/, '');
            if (!baseUrl.startsWith('http')) {
                baseUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4000';
            }


            socket = io(`${baseUrl}/whatsapp`, {
                path: '/socket.io',
                withCredentials: true,
                transports: ['websocket', 'polling'],
                query: { tenantId: tenantStr },
                auth: { token }
            });

            socketRef.current = socket;

            socket.on('connect', () => {
                setIsConnected(true);
                console.log('[WS_LIFECYCLE_TRACE] Socket connected successfully', {
                    socketId: socket?.id,
                    instanceId,
                    mountCount: currentMount
                });
            });

            socket.on('disconnect', () => {
                setIsConnected(false);
                console.log('[WS_LIFECYCLE_TRACE] Socket disconnected', {
                    socketId: socket?.id,
                    instanceId,
                    mountCount: currentMount
                });
            });

            socket.on('connect_error', (err) => {
                console.error('Erro de conexão do WhatsApp em tempo real:', err);
            });

            // Listen for new messages (and updates like edits/deletes/status)
            socket.on('new_message', (data: any) => {
                const eventId = data.id || data.messageId || data.key?.id;
                console.log('[WS_RECEIVE_TRACE] new_message received', {
                    eventId,
                    socketId: socket?.id,
                    instanceId,
                    receivedEmitId: data._emitId || 'legacy',
                    receivedPayloadHash: data._payloadHash || 0,
                    receivedSequenceId: data._emitSequenceId || 0,
                    receivedSourceChainId: data._sourceChainId || 'legacy',
                    receivedDeliveryChannel: data._deliveryChannel || 'legacy',
                    mountCount: currentMount,
                    timestamp: Date.now()
                });

                setSelected((current: any) => {
                    // Validação de grupo: mensagem de grupo só é exibida na conversa do seu grupo
                    const isGroupMsg = data.isGroup || data.is_group || false;
                    const matchesTicket = current?.id === data.ticketId;
                    const matchesConversation = current?.conversation_id === data.conversationId;

                    // Para mensagens de grupo: exige match pelo conversationId (JID do grupo)
                    // Para mensagens individuais: aceita match por ticketId ou conversationId
                    const shouldDisplay = isGroupMsg
                        ? matchesConversation
                        : (matchesTicket || matchesConversation);

                    if (current && shouldDisplay) {
                        const isFromMe = data.direction === 'out' || data.isFromMe;
                        const messageId = data.id || data.messageId || data.externalMessageId;
                        
                        // Limpar presence quando uma nova mensagem chega (evita "digitando" falso após receber mensagem)
                        if (!isFromMe && setContactPresence) {
                            setContactPresence(null);
                        }
                        setMessages((prev) => {
                            const exists = prev.some(m => m.id === data.id || m.id === data.messageId || m.id === data.externalMessageId);
                            
                            console.log('[UI_TRACE] new_message append/update', {
                                eventId: messageId,
                                deliveryChannel: data._deliveryChannel || 'legacy',
                                currentStoreCount: prev.length,
                                alreadyExistsInStore: exists,
                                timestamp: Date.now()
                            });
                                          const mapped = {
                                id: messageId,
                                externalMessageId: data.externalMessageId || data.messageId,
                                content: data.editedContent || data.content,
                                is_from_me: isFromMe,
                                direction: isFromMe ? 'out' : 'in',
                                isUnreadByCurrentUser: !isFromMe,
                                created_at: data.timestamp || data.createdAt || data.date,
                                media_url: data.mediaUrl || data.media_url,
                                media_mime_type: data.mediaMimeType || data.media_mime_type,
                                media_filename: data.mediaFilename || data.media_filename,
                                status: data.status,
                                type: data.type || data.message_type || 'conversation',
                                is_edited: !!data.editedContent,
                                is_deleted: !!data.deleted,
                                deleted_at: data.deletedAt,
                                edit_history: data.editHistory,
                                is_group: data.is_group ?? data.isGroup ?? false,
                                alt_jid: data.alt_jid || data.altJid || null,
                                participant_jid: data.participant_jid || data.participantJid || data.senderParticipant || null,
                                participant_name: data.participant_name || data.participantName || data.senderName || data.sender_name || null,
                                participant_profile_picture: data.participant_profile_picture || data.participantProfilePicture || null,
                                participant_contact: data.participant_contact || data.participantContact || null,
                                location_data: data.locationData || data.location_data,
                                reactions: data.reactions || null,
                                quoted_message_id: data.quotedMessageId || data.quoted_message_id,
                                quoted_content: getQuotedDescription(
                                    data.quotedType || data.quoted_type || 'text',
                                    data.quotedContent || data.quoted_content || ''
                                ),
                                quoted_sender: data.quotedSender || data.quoted_sender || null,
                                quoted_type: data.quotedType || data.quoted_type || 'text',
                                is_forwarded: data.isForwarded || data.is_forwarded || false,
                                updatedAt: data.updatedAt || data.updated_at
                            };

                            if (exists) {
                                return prev.map(m => (m.id === data.id || m.id === data.messageId || m.id === data.externalMessageId) ? { ...m, ...mapped } : m);
                            }
                            return [...prev, mapped];
                        });
                    }
                    return current;
                });
            });

            // Real-time synchronization of message deletions from WhatsApp.
            // When a message is deleted/revoked, it must be matched by its internal database UUID
            // OR its external WhatsApp message ID (externalMessageId) because timeline loads use UUIDs, 
            // while real-time sockets send external IDs.
            socket.on('message_deleted', (data: any) => {
                const msgId = data.messageId || data.id;
                console.log('[WS_RECEIVE_TRACE] message_deleted received', {
                    eventId: msgId,
                    socketId: socket?.id,
                    instanceId,
                    receivedEmitId: data._emitId || 'legacy',
                    receivedPayloadHash: data._payloadHash || 0,
                    receivedSequenceId: data._emitSequenceId || 0,
                    receivedSourceChainId: data._sourceChainId || 'legacy',
                    receivedDeliveryChannel: data._deliveryChannel || 'legacy',
                    mountCount: currentMount,
                    timestamp: Date.now()
                });

                if (!msgId) return;

                setMessages((prev) => {
                    const exists = prev.some(m => m.id === msgId || (m as any).externalMessageId === msgId);
                    
                    console.log('[UI_TRACE] message_deleted trace', {
                        eventId: msgId,
                        deliveryChannel: data._deliveryChannel || 'legacy',
                        currentStoreCount: prev.length,
                        alreadyExistsInStore: exists,
                        timestamp: Date.now()
                    });

                    return prev.map(m => {
                        if (m.id === msgId || (m as any).externalMessageId === msgId) {
                            return {
                                ...m,
                                is_deleted: true,
                                deleted_at: new Date().toISOString(),
                                updatedAt: data.updatedAt || data.updated_at || new Date().toISOString()
                            };
                        }
                        return m;
                    });
                });
            });

            // Real-time synchronization of message delivery/read statuses from WhatsApp.
            socket.on('message_status', (data: any) => {
                const msgId = data.messageId || data.externalMessageId || data.id;
                if (!msgId || !data.status) return;
                // patchMessageStatus bypassa o CRDT completamente —
                // só avança o status (pending→sent→delivered→read), nunca regride.
                useMessageStore.getState().patchMessageStatus(msgId, data.status);
            });

            // Listen for conversation and ticket updates (unread count, status, bot active)
            socket.on('contact_avatar_updated_batch', (updates: { contactId: number; avatarUrl: string | null }[]) => {
                let changed = false;
                for (const update of updates) {
                    if (avatarMapRef.current.get(update.contactId) !== update.avatarUrl) {
                        avatarMapRef.current.set(update.contactId, update.avatarUrl || '');
                        changed = true;
                    }
                }
                if (changed) {
                    requestAnimationFrame(() => setAvatarTick(t => t + 1));
                }
            });

            socket.on('conversation_update', (data: any) => {
                const incomingConversationId = data.conversation_id || data.conversationId;
                const eventId = data.id || incomingConversationId;
                
                console.log('[WS_RECEIVE_TRACE] conversation_update received', {
                    eventId,
                    socketId: socket?.id,
                    instanceId,
                    receivedEmitId: data._emitId || 'legacy',
                    receivedPayloadHash: data._payloadHash || 0,
                    receivedSequenceId: data._emitSequenceId || 0,
                    receivedSourceChainId: data._sourceChainId || 'legacy',
                    receivedDeliveryChannel: data._deliveryChannel || 'legacy',
                    mountCount: currentMount,
                    timestamp: Date.now()
                });

                setConversations((prev) => {
                    const nextList = [...prev];
                    const idx = nextList.findIndex(c => c.id === data.id || c.conversation_id === data.conversation_id);
                    const exists = idx !== -1;

                    console.log('[UI_TRACE] conversation_update list modify', {
                        eventId,
                        deliveryChannel: data._deliveryChannel || 'legacy',
                        currentStoreCount: prev.length,
                        alreadyExistsInStore: exists,
                        timestamp: Date.now()
                    });

                    const incomingTicketId = data.id;
                    const incomingConversationId = data.conversation_id || data.conversationId;
                    const isActiveConversationUpdate =
                        activeTicketIdRef.current === incomingTicketId ||
                        activeConversationIdRef.current === incomingConversationId;
                    const mappedConv = mergeNormalizedTicketFields({
                        id: data.id,
                        contact_id: data.contact_id || data.contactId || data.contact?.id,
                        contact_name: data.contact_name || data.contactName || (data.contact?.nomeExibicao || data.contact?.nome_exibicao),
                        contact_phone: toHumanPhone(data.contact_phone || data.contactPhone || (data.contact?.phoneOriginal || data.contact?.phone)),
                        unreadCount: isActiveConversationUpdate
                            ? 0
                            : (typeof data.unreadCount === 'number' ? data.unreadCount : (data.unread_count || 0)),
                        last_message: data.last_message || data.lastMessagePreview || data.lastMessage,
                        last_message_time: data.last_message_time || data.lastInteractionAt || data.lastMessageTime,
                        botActive: data.botActive === true,
                        bot_paused: data.bot_paused ?? (!data.botActive),
                        assigned_staff: data.assigned_staff || data.assignedUserId,
                        assigned_name: data.assigned_name || data.assignedUserName,
                        status: data.status,
                        ticket_number: data.ticket_number || data.ticketNumber,
                        conversation_id: data.conversation_id || data.conversationId,
                        session_id: data.session_id || data.sessionId,
                        department_id: data.department_id || data.departmentId,
                        profile_picture: data.profile_picture || data.profilePicture || (data.contact?.profilePicture || data.contact?.profile_picture),
                        is_group: data.is_group ?? data.isGroup ?? false,
                        alt_jid: data.alt_jid || data.altJid || null,
                        _ticket: data._ticket || data
                    });

                    // Keep finalized tickets because they now belong to the 'resolvidos' tab

                    if (idx !== -1) {
                        nextList[idx] = {
                            ...nextList[idx],
                            ...mappedConv
                        };
                    } else {
                        nextList.push(mappedConv);
                    }

                    return dedupeConversations(nextList);
                });

                setSelected((current: any) => {
                    if (current && (current.id === data.id || current.conversation_id === data.conversation_id)) {
                        return {
                            ...current,
                            botActive: data.botActive === true,
                            bot_paused: data.bot_paused ?? (!data.botActive),
                            assigned_staff: data.assigned_staff || data.assignedUserId,
                            assigned_name: data.assigned_name || data.assignedUserName,
                            status: data.status,
                            _ticket: data._ticket || data
                        };
                    }
                    return current;
                });
            });

            // Presence: contato digitando ou gravando áudio
            socket.on('presence_update', (data: any) => {
                const currentTicketId = useConversationStore.getState().selectedConversation?.id;
                if (!data?.ticketId) return;

                const isActive = data.presence && data.presence !== 'available' && data.presence !== 'paused';

                // Atualiza o store global (para os cards da sidebar)
                usePresenceStore.getState().setPresence(String(data.ticketId), isActive ? data.presence : null);

                // Atualiza o estado local (para o header do chat aberto)
                if (String(data.ticketId) === String(currentTicketId)) {
                    setContactPresence(isActive ? data.presence : null);
                }

                // Auto-limpar após 7 segundos se ficar sem 'paused'
                if (presenceTimeoutRef.current) clearTimeout(presenceTimeoutRef.current);
                if (isActive) {
                    presenceTimeoutRef.current = setTimeout(() => {
                        usePresenceStore.getState().setPresence(String(data.ticketId), null);
                        setContactPresence(null);
                    }, 7000);
                }
            });
        };

        initSocket();

        return () => {
            active = false;
            console.log('[WS_LIFECYCLE_TRACE] useEffect hook cleanup in page.tsx', {
                instanceId,
                mountCount: currentMount,
                socketId: socket?.id,
                timestamp: Date.now()
            });
            if (presenceTimeoutRef.current) clearTimeout(presenceTimeoutRef.current);
            if (socket) {
                socket.off('connect');
                socket.off('disconnect');
                socket.off('connect_error');
                socket.off('new_message');
                socket.off('message_deleted');
                socket.off('message_status');
                socket.off('conversation_update');
                socket.off('contact_avatar_updated_batch');
                socket.off('presence_update');
                socket.disconnect();
            }
        };
    }, [tab, loading, connections.length, user]);

    // ── Envio de presence do agente para o contato ────────────────────────────
    // Quando o agente começa a digitar, envia 'composing' via socket para o
    // backend que repassa ao WhatsApp. Para após 5s de inatividade.
    const agentPresenceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const currentAgentPresenceRef = useRef<string | null>(null);

    const handlePresenceUpdate = (presence: 'composing' | 'recording' | 'paused' | null) => {
        const socket = socketRef.current;
        const ticketId = selected?.id;
        if (!socket || !ticketId) return;

        const resolvedPresence = presence ?? 'paused';
        if (currentAgentPresenceRef.current === resolvedPresence) return;

        currentAgentPresenceRef.current = resolvedPresence;
        socket.emit('agent_presence', { ticketId, presence: resolvedPresence });

        // Auto-limpar após 5s (fallback caso o agente pare de digitar sem evento)
        if (agentPresenceTimeoutRef.current) clearTimeout(agentPresenceTimeoutRef.current);
        if (resolvedPresence === 'composing' || resolvedPresence === 'recording') {
            agentPresenceTimeoutRef.current = setTimeout(() => {
                currentAgentPresenceRef.current = 'paused';
                socket.emit('agent_presence', { ticketId, presence: 'paused' });
            }, 5000);
        }
    };

    // ── Desselecionar conversa (sair do chat sem fechar o ticket) ─────────────
    const handleDeselectConversation = () => {
        if (!selected) return;
        // Envia paused ao sair
        if (socketRef.current && selected.id) {
            socketRef.current.emit('agent_presence', { ticketId: selected.id, presence: 'paused' });
        }
        setSelected(null);
        setContactPresence(null);
        if (presenceTimeoutRef.current) clearTimeout(presenceTimeoutRef.current);
        if (agentPresenceTimeoutRef.current) clearTimeout(agentPresenceTimeoutRef.current);
        currentAgentPresenceRef.current = null;
    };

    // ── Retornar ticket para fila de pendentes ────────────────────────────────
    const handleReturnToPending = async () => {
        if (!selected) return;
        try {
            await api.post(`/whatsapp/tickets/${selected.id}/return-to-pending`);
            toast({ title: 'Ticket retornado', description: 'O atendimento voltou para a fila de pendentes.' });
            setSelected(null);
            fetchConversations();
        } catch (err: any) {
            const msg = err?.response?.data?.message || 'Não foi possível retornar o ticket para pendentes.';
            toast({ title: 'Erro', description: msg, variant: 'destructive' });
        }
    };

    // ── Apagar histórico local do chat (limpa mensagens da timeline) ──────────
    // Não apaga do banco — apenas limpa a visualização local.
    const handleClearChat = () => {
        if (!selected) return;
        const confirmClear = window.confirm('Apagar o histórico desta conversa da tela? As mensagens continuarão no servidor.');
        if (confirmClear) {
            useMessageStore.getState().setMessages([]);
        }
    };

    // Atalho Esc para desselecionar
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && selected) {
                // Não desseleciona se um modal ou menu de contexto estiver aberto
                const activeEl = document.activeElement as HTMLElement | null;
                const inInput = activeEl && (
                    activeEl.tagName === 'TEXTAREA' ||
                    activeEl.tagName === 'INPUT'
                );
                if (!inInput) {
                    handleDeselectConversation();
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selected]);

    const handleEditMessage = async (messageId: string, newText: string) => {
        if (!selected) return;
        try {
            await api.post(`/whatsapp/tickets/${selected.id}/messages/${messageId}/edit`, { content: newText });
            setEditingMessageId(null);
            setEditInputText('');
            fetchMessages(selected.id);
        } catch (err: any) {
            console.error('Erro ao editar mensagem', err);
            const errorMsg = err.response?.data?.message || err.message || 'Erro desconhecido';
            alert(`Erro ao editar mensagem: ${errorMsg}`);
        }
    };

    const handleDeleteMessage = async (messageId: string) => {
        if (!selected) return;
        try {
            await api.delete(`/whatsapp/tickets/${selected.id}/messages/${messageId}`);
            setDeletingMessageId(null);
            fetchMessages(selected.id);
        } catch (err: any) {
            console.error('Erro ao excluir mensagem', err);
            const errorMsg = err.response?.data?.message || err.message || 'Erro desconhecido';
            alert(`Erro ao excluir mensagem: ${errorMsg}`);
        }
    };

    const handleCopyText = async (msg: any) => {
        if (!msg.content) return;
        try {
            await navigator.clipboard.writeText(msg.content);
            setCopiedMessageId(msg.id);
            setTimeout(() => setCopiedMessageId(null), 2000);
        } catch (err) {
            console.error('Erro ao copiar texto', err);
        }
    };

    useEffect(() => {
        const handleCloseMenu = () => {
            setContextMenuMsg(null);
            setContextMenuCoords(null);
        };
        window.addEventListener('click', handleCloseMenu);
        window.addEventListener('scroll', handleCloseMenu);
        return () => {
            window.removeEventListener('click', handleCloseMenu);
            window.removeEventListener('scroll', handleCloseMenu);
        };
    }, []);

    const handleSend = async () => {
        if (!input.trim() || !selected || sendingRef.current) return;
        const rawMessageContent = input.trim();
        const messageContent = isSignatureEnabled && currentUser?.name
            ? `*${currentUser.name}:*\n${rawMessageContent}`
            : rawMessageContent;
        sendingRef.current = true;
        setSending(true);
        setInput('');
        setInputResetKey(key => key + 1);
        
        const tempId = `temp_${Date.now()}`;
        
        // Grab reply context from uiStore if available
        const uiStore = useUiStore.getState();
        const { replyingToMessage } = uiStore;
        
        const optimisticMsg = {
            id: tempId,
            content: messageContent,
            direction: 'out',
            is_from_me: true,
            status: 'pending',
            created_at: new Date().toISOString(),
            senderType: 'user',
            options: replyingToMessage ? { quoted: replyingToMessage } : undefined
        };
        
        setMessages((prev: any) => [...prev, optimisticMsg as any]);
        setConversations(prev => dedupeConversations(prev.map(c => c.id === selected.id ? { ...c, last_message: messageContent, last_message_time: new Date().toISOString() } : c)));

        try {
            const payload = { 
                content: messageContent,
                options: replyingToMessage ? { quoted: replyingToMessage } : undefined
            };
            
            // Clear reply immediately
            uiStore.setReplyingToMessage(null);
            
            const res = await api.post(`/whatsapp/tickets/${selected.id}/messages`, payload);
            const mappedRes = {
                id: res.data.id,
                externalMessageId: res.data.externalMessageId,
                content: res.data.editedContent || res.data.content,
                is_from_me: res.data.direction === 'out',
                direction: res.data.direction,
                isUnreadByCurrentUser: false,
                created_at: res.data.timestamp || res.data.createdAt,
                media_url: res.data.mediaUrl,
                media_mime_type: res.data.mediaMimeType,
                media_filename: res.data.mediaFilename,
                status: res.data.status,
                type: res.data.type,
                is_edited: !!res.data.editedContent,
                is_deleted: !!res.data.deleted,
                deleted_at: res.data.deletedAt,
                edit_history: res.data.editHistory,
                is_group: res.data.is_group ?? res.data.isGroup ?? false,
                alt_jid: res.data.alt_jid || res.data.altJid || null,
                location_data: res.data.locationData,
                reactions: res.data.reactions || null,
                quoted_message_id: res.data.quotedMessageId || res.data.quoted_message_id,
                quoted_content: getQuotedDescription(
                    res.data.quotedType || res.data.quoted_type || 'text',
                    res.data.quotedContent || res.data.quoted_content || ''
                ),
                quoted_sender: res.data.quotedSender || res.data.quoted_sender || null,
                quoted_type: res.data.quotedType || res.data.quoted_type || 'text',
                is_forwarded: res.data.isForwarded || res.data.is_forwarded || false,
                updatedAt: res.data.updatedAt || res.data.updated_at
            };
            // Use replaceMessage to atomically swap the temp entry for the confirmed
            // server response. This avoids the ledger CRDT rejecting the real message
            // when the WebSocket already delivered the same UUID.
            replaceMessage(tempId, mappedRes);
        } catch {
            setMessages(prev => prev.map(m => m.id === tempId ? { ...m, status: 'failed' } : m));
        } finally {
            sendingRef.current = false;
            setSending(false);
        }
    };

    const handleCloseConversation = async () => {
        if (!selected || resolving) return;
        const ticketId = selected.id;
        const conversationId = selected.conversation_id;
        setResolving(true);
        try {
            await api.post(`/whatsapp/tickets/${ticketId}/close`);

            // Conecta resolução ao domínio de notificações
            const relatedNotifications = domainNotifications.filter((n) => {
                const domainState = (n.metadata?.notificationDomain as any)?.state;
                if (domainState === 'resolved') return false;

                const sourcePayload = n.metadata?.sourcePayload as any;
                return (
                    n.metadata?.ticketId === ticketId ||
                    sourcePayload?.ticketId === ticketId ||
                    sourcePayload?.conversationId === conversationId
                );
            });

            for (const notification of relatedNotifications) {
                markAsResolved(notification.id);
            }

            setSelected(null);
            fetchConversations();
        } catch (err) {
            console.error('Erro ao fechar conversa', err);
        } finally {
            setResolving(false);
        }
    };

    const handleToggleBot = async () => {
        if (!selected || botToggling) return;
        setBotToggling(true);
        try {
            const res = await api.post(`/whatsapp/conversations/${selected.conversation_id || selected.id}/toggle-bot`);
            setSelected((prev: any) => ({ ...prev, bot_paused: !prev.bot_paused }));
            fetchConversations();
        } catch { /* silencioso */ }
        finally { setBotToggling(false); };
    };

    const handleConnectionsClick = () => {
        if (hasConnectionsPermission) {
            router.push('/modules/whatsapp/pages/connection');
        } else {
            toast({
                title: 'Acesso Restrito',
                description: 'Você não tem permissão de administrador para gerenciar as conexões.',
                variant: 'destructive'
            });
        }
    };

    const handleAssignTicket = async () => {
        if (!selected) return;
        try {
            await api.post(`/whatsapp/tickets/${selected.id}/assign`);
            // Update selected locally or refetch
            setSelected((prev: any) => ({ ...prev, assigned_staff: currentUser?.id, assigned_name: currentUser?.name }));
            fetchConversations();
        } catch (err) { console.error('Erro ao assumir ticket', err); }
    };

    const handleTriggerAttachment = () => {
        fileInputRef.current?.click();
    };

    // Drag-drop handlers
    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(true);
        setDragOverCaption('Solte os arquivos aqui');
    };

    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
        setDragOverCaption('');
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
        setDragOverCaption('');
        if (e.dataTransfer?.files && selected) {
            processFiles(e.dataTransfer.files);
        }
    };

    // Fila de arquivos pendentes para o modal multi-arquivo
    const [pendingAttachments, setPendingAttachments] = useState<Array<{ id: string; file: File; previewUrl: string; caption: string; type: 'image' | 'video' | 'audio' | 'document'; editedBlob?: Blob }>>([]);
    const [isMediaModalOpen, setIsMediaModalOpen] = useState(false);

    const openMediaPreview = (files: File[]) => {
        const items = Array.from(files).map((f, idx) => ({
            id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 8)}`,
            file: f,
            previewUrl: URL.createObjectURL(f),
            caption: '',
            type: getFileType(f),
        }));
        setPendingAttachments(items);
        setIsMediaModalOpen(true);
    };

    const closeMediaPreview = useCallback(() => {
        pendingAttachments.forEach(a => URL.revokeObjectURL(a.previewUrl));
        setPendingAttachments([]);
        setIsMediaModalOpen(false);
    }, [pendingAttachments]);

    // Formatos aceitos pelo WhatsApp oficial
    const WHATSAPP_ALLOWED_TYPES: Record<string, string[]> = {
        image: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
        video: ['video/mp4', 'video/3gpp'],
        audio: ['audio/aac', 'audio/mpeg', 'audio/ogg', 'audio/x-m4a'],
        document: ['application/pdf', 'application/msword', 
                   'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                   'application/vnd.ms-excel',
                   'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                   'application/vnd.ms-powerpoint',
                   'application/vnd.openxmlformats-officedocument.presentationml.presentation',
                   'text/plain']
    };

    const MAX_FILE_SIZE: Record<string, number> = {
        image: 16 * 1024 * 1024,    // 16 MB
        video: 100 * 1024 * 1024,   // 100 MB
        audio: 100 * 1024 * 1024,   // 100 MB
        document: 100 * 1024 * 1024 // 100 MB
    };

    function getFileType(file: File): 'image' | 'video' | 'audio' | 'document' {
        if (file.type.startsWith('image/')) return 'image';
        if (file.type.startsWith('video/')) return 'video';
        if (file.type.startsWith('audio/')) return 'audio';
        return 'document';
    }

    const validateFile = (file: File): { valid: boolean; error?: string } => {
        const type = getFileType(file); if (type === "document") { if (file.size > MAX_FILE_SIZE.document) { return { valid: false, error: "Arquivo muito grande (max: 100 MB)" }; } return { valid: true }; }
        const allowedMimes = WHATSAPP_ALLOWED_TYPES[type] || [];
        
        if (!allowedMimes.includes(file.type)) {
            return { valid: false, error: `Tipo de arquivo não suportado: ${file.type}` };
        }
        
        if (file.size > MAX_FILE_SIZE[type]) {
            const maxMB = MAX_FILE_SIZE[type] / (1024 * 1024);
            return { valid: false, error: `Arquivo muito grande (máx: ${maxMB} MB)` };
        }
        
        return { valid: true };
    }

    const handleConfirmMedia = useCallback(async (attachments: Array<{ id: string; file: File; previewUrl: string; caption: string; type: 'image' | 'video' | 'audio' | 'document'; editedBlob?: Blob }>) => {
        if (!selected || !attachments.length) return;

        const formData = new FormData();
        attachments.forEach(a => {
            const fileToSend = a.editedBlob ? new File([a.editedBlob], a.file.name, { type: 'image/png' }) : a.file;
            formData.append('files', fileToSend);
            if (a.caption.trim()) {
                formData.append(`caption_${a.file.name}`, a.caption.trim());
            }
        });

        try {
            const res = await api.post(`/whatsapp/messages/send-media-multi/${selected.id}`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });

            const results = Array.isArray(res.data) ? res.data : [res.data];
            results.forEach((msg: any) => {
                setMessages(prev => [...prev, msg]);
            });

            const lastAttachment = attachments[attachments.length - 1];
            const fileTypeLabel = lastAttachment.type === 'image' ? 'Imagem' : lastAttachment.type === 'video' ? 'Vídeo' : lastAttachment.type === 'audio' ? 'Áudio' : 'Documento';
            const captions = attachments.map(a => a.caption.trim()).filter(Boolean);
            const lastMsg = captions.length > 0 ? captions[captions.length - 1] : `[${fileTypeLabel}]`;

            setConversations(prev => dedupeConversations(prev.map(c =>
                c.id === selected.id
                    ? { ...c, last_message: lastMsg, last_message_time: new Date().toISOString() }
                    : c
            )));
        } catch (error) {
            console.error('Erro ao enviar mídias:', error);
        } finally {
            setIsMediaModalOpen(false);
            setPendingAttachments([]);
        }
    }, [selected]);

    const processFiles = useCallback((files: FileList | File[]) => {
        const arr = Array.from(files);
        if (arr.length === 0) return;
        
        const invalid = arr.filter(f => !validateFile(f).valid);
        
        if (invalid.length > 0) {
            const errorMessages = invalid.map(f => validateFile(f).error).filter(Boolean).join(', ');
            toast({
                title: 'Arquivos Inválidos',
                description: errorMessages,
                variant: 'destructive'
            });
        }
        
        const valid = arr.filter(f => validateFile(f).valid);
        if (valid.length === 0) return;
        
        openMediaPreview(valid);
    }, [openMediaPreview, toast])

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0 || !selected) return;
        processFiles(files);
        if (e.target) e.target.value = '';
    };

    // Filter logic


    const isGroupSelected = selected?.is_group || selected?.isGroup;
    const realTicketNumber = selected?.ticket_number || selected?.ticketNumber;
    const chatTimeline = buildChatTimeline(messages, Boolean(isGroupSelected), realTicketNumber);

    if (!loading && connections.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center h-[calc(100vh-64px)] overflow-hidden rounded-t-2xl border-t border-x border-slate-200/80 bg-gradient-to-br from-slate-50 via-white to-slate-50 shadow-xl dark:border-slate-800/80 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
                <div className="flex flex-col items-center max-w-md text-center space-y-6 p-8 rounded-2xl premium-glass border border-slate-200 dark:border-slate-800">
                    <div className="w-20 h-20 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center mb-2 shadow-inner">
                        <svg className="w-10 h-10 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
                        </svg>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 tracking-tight">Nenhuma conexão ativa</h2>
                        <p className="text-slate-500 dark:text-slate-400 mt-2 text-sm leading-relaxed">
                            Para iniciar os atendimentos, você precisa configurar uma sessão do WhatsApp. Conecte seu aparelho escaneando o QR Code na aba de configurações.
                        </p>
                    </div>
                    {hasConnectionsPermission && (
                        <button
                            onClick={handleConnectionsClick}
                            className="mt-4 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl shadow-lg shadow-blue-500/30 transition-all active:scale-95 flex items-center gap-2"
                        >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                            </svg>
                            Configurar Conexão
                        </button>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="flex h-full flex-1 overflow-hidden rounded-t-2xl border-t border-x border-slate-200/80 bg-gradient-to-br from-slate-50 via-white to-slate-50 shadow-xl dark:border-slate-800/80 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 transition-all duration-300 relative chat-page-container">
            <WhatsappDevTerminal />
            {/* Custom Premium Styles */}
            {/* eslint-disable-next-line react/no-unknown-property */}
            <style jsx global>{`
                .premium-glass {
                    background: rgba(255, 255, 255, 0.45);
                    backdrop-filter: blur(20px);
                    -webkit-backdrop-filter: blur(20px);
                }
                .dark .premium-glass {
                    background: rgba(15, 23, 42, 0.45);
                    backdrop-filter: blur(20px);
                    -webkit-backdrop-filter: blur(20px);
                }
                .scrollbar-premium::-webkit-scrollbar {
                    width: 5px;
                    height: 5px;
                }
                .scrollbar-premium::-webkit-scrollbar-track {
                    background: transparent;
                }
                .scrollbar-premium::-webkit-scrollbar-thumb {
                    background: rgba(148, 163, 184, 0.3);
                    border-radius: 99px;
                }
                .scrollbar-premium::-webkit-scrollbar-thumb:hover {
                    background: rgba(148, 163, 184, 0.5);
                }
                @keyframes message-pop {
                    from { opacity: 0; transform: scale(0.95) translateY(5px); }
                    to { opacity: 1; transform: scale(1) translateY(0); }
                }
                .animate-message {
                    animation: message-pop 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                }
                @keyframes typing-dot {
                    0%, 60%, 100% { transform: translateY(0); opacity: 0.4; }
                    30% { transform: translateY(-5px); opacity: 1; }
                }
                @keyframes recording-bar {
                    from { transform: scaleY(0.4); opacity: 0.6; }
                    to { transform: scaleY(1); opacity: 1; }
                }
            `}</style>

            {/* Sidebar Component — hidden on mobile when chat is open */}
            <div className={`${selected ? 'hidden md:flex' : 'flex w-full md:w-auto'} flex-col flex-shrink-0`}>
                <ChatSidebar 
                    sidebarRef={sidebarRef}
                    sidebarWidth={sidebarWidth}
                    queues={queues}
                    connections={connections}
                    avatarMapRef={avatarMapRef}
                    handleAssignTicket={handleAssignTicket}
                    handleOpenContactSidebar={handleOpenContactSidebar}
                    handleConnectionsClick={handleConnectionsClick}
                    hasConnectionsPermission={hasConnectionsPermission}
                    currentUser={currentUser}
                    socketRef={socketRef}
                />
            </div>
            {/* Resizable Divider Handle — desktop only */}
            <div 
                onMouseDown={startResizing}
                className={`hidden md:flex w-[4px] hover:w-[6px] bg-slate-200/60 dark:bg-slate-800/80 hover:bg-emerald-500/80 dark:hover:bg-emerald-400/80 cursor-col-resize transition-all duration-200 flex-shrink-0 relative group ${
                    isResizing ? 'bg-emerald-500 dark:bg-emerald-400 w-[6px]' : ''
                }`}
            >
                <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[3px] h-10 rounded-full bg-slate-400/40 dark:bg-slate-600/40 group-hover:bg-emerald-100 transition-colors duration-200 ${
                    isResizing ? 'bg-emerald-100' : ''
                }`} />
            </div>

            {/* Chat Content Window Area */}
            {selected ? (
                <div
                    className="flex-1 flex flex-col bg-slate-50/20 dark:bg-slate-950/10 min-w-0 overflow-hidden h-full relative"
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                >
                    {isDragOver && (
                        <div className="absolute inset-0 z-[100] bg-emerald-500/20 backdrop-blur-sm border-4 border-dashed border-emerald-500 m-4 rounded-3xl flex flex-col items-center justify-center text-emerald-600 dark:text-emerald-400 pointer-events-none">
                            <Paperclip className="h-16 w-16 mb-4 animate-bounce" />
                            <span className="font-bold text-xl">{dragOverCaption || 'Solte os arquivos aqui'}</span>
                        </div>
                    )}
                    {/* Header Component */}
                    <ChatHeader
                        handleToggleBot={handleToggleBot}
                        botToggling={botToggling}
                        handleAssignTicket={handleAssignTicket}
                        handleCloseConversation={handleCloseConversation}
                        resolving={resolving}
                        handleOpenContactSidebar={handleOpenContactSidebar}
                        handleOpenGroupSidebar={handleOpenGroupSidebar}
                        contactPresence={contactPresence}
                        handleDeselectConversation={handleDeselectConversation}
                        handleReturnToPending={handleReturnToPending}
                        handleClearChat={handleClearChat}
                    />

                    {/* Messages Scroll Area Component */}
                    <ChatMessagesArea
                        endRef={endRef}
                        showEditHistoryId={showEditHistoryId}
                        setShowEditHistoryId={setShowEditHistoryId}
                        chatTimeline={chatTimeline}
                        editingMessageId={editingMessageId}
                        deletingMessageId={deletingMessageId}
                        setEditingMessageId={setEditingMessageId}
                        setDeletingMessageId={setDeletingMessageId}
                        editInputText={editInputText}
                        setEditInputText={setEditInputText}
                        handleEditMessage={handleEditMessage}
                        handleDeleteMessage={handleDeleteMessage}
                        setContextMenuMsg={setContextMenuMsg}
                        setContextMenuCoords={setContextMenuCoords}
                        avatarMapRef={avatarMapRef}
                        onReadPositionChange={updateReadPosition}
                        contactPresence={contactPresence}
                    />

                    {/* Footer Input Area Component */}
                    <ChatInputArea
                        fileInputRef={fileInputRef}
                        handleFileChange={handleFileChange}
                        handleTriggerAttachment={handleTriggerAttachment}
                        sending={sending}
                        input={input}
                        setInput={setInput}
                        inputResetKey={inputResetKey}
                        handleSend={handleSend}
                        isReadOnly={selected?.status === 'FINALIZADO'}
                        cannedReplies={cannedReplies}
                        isSignatureEnabled={isSignatureEnabled}
                        toggleSignature={toggleSignature}
                        onPresenceUpdate={handlePresenceUpdate}
                        isDragOver={isDragOver}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        dragOverCaption={dragOverCaption}
                        setDragOverCaption={setDragOverCaption}
                    />

                    {/* Image Editor Modal */}
                    {isMediaModalOpen && pendingAttachments.length > 0 && (
                        <ImageEditorModal
                            files={pendingAttachments.map(a => a.file)}
                            onConfirm={handleConfirmMedia}
                            onCancel={closeMediaPreview}
                        />
                    )}
                </div>
            ) : (
                /* Unselected / Empty State Window */
                <div className="flex-1 flex flex-col items-center justify-center text-slate-400/80 select-none bg-slate-50/20 dark:bg-slate-950/5 min-w-0 overflow-hidden">
                    <div className="p-6 rounded-full bg-gradient-to-br from-emerald-500/10 to-teal-500/5 dark:from-emerald-500/15 dark:to-teal-500/5 mb-4 border border-emerald-500/10 dark:border-emerald-500/20 shadow-inner relative group cursor-default">
                        <MessageSquare className="h-16 w-16 text-emerald-500 dark:text-emerald-400" />
                        <span className="absolute -top-1 -right-1 flex h-4 w-4">
                            <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500"></span>
                        </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Painel de Atendimentos Pluggor
                    </h3>
                    <p className="text-xs text-slate-400 text-center max-w-sm mt-1.5 leading-relaxed font-medium">
                        Selecione uma conversa ativa na barra lateral para iniciar o atendimento em tempo real com seu cliente.
                    </p>
                </div>
            )}

            {/* Custom Premium Context Menu */}
            {contextMenuMsg && contextMenuCoords && (
                <div 
                    className="fixed bg-slate-900/95 dark:bg-slate-950/95 text-white/95 border border-slate-800/80 rounded-2xl shadow-2xl py-2 px-1 z-[9999] min-w-[200px] backdrop-blur-md animate-in fade-in zoom-in-95 duration-150 flex flex-col gap-0.5 select-none"
                    style={{ 
                        left: Math.min(contextMenuCoords.x, typeof window !== 'undefined' ? window.innerWidth - 220 : 0), 
                        top: Math.min(contextMenuCoords.y, typeof window !== 'undefined' ? window.innerHeight - 285 : 0) 
                    }}
                    onClick={(e) => e.stopPropagation()}
                >
                    {/* Visual emojis bar exactly as in the mock! */}
                    <div className="flex items-center justify-around gap-1.5 px-3 py-1.5 border-b border-slate-800/60 mb-1.5 text-base">
                        {['👍', '❤️', '😂', '😮', '😢', '🙏'].map((emoji) => (
                            <button 
                                key={emoji}
                                onClick={async () => {
                                    try {
                                        await messageService.reactToMessage(
                                            selected.id,
                                            contextMenuMsg.id || contextMenuMsg.messageId,
                                            emoji
                                        );
                                        setContextMenuMsg(null);
                                        setContextMenuCoords(null);
                                    } catch (err) {
                                        console.error('Erro ao reagir', err);
                                    }
                                }}
                                className="hover:scale-125 transition-transform p-1 cursor-pointer text-base bg-transparent border-0" 
                            >
                                {emoji}
                            </button>
                        ))}
                    </div>

                    <button 
                        onClick={() => {
                            useUiStore.getState().setReplyingToMessage(contextMenuMsg);
                            setContextMenuMsg(null);
                            setContextMenuCoords(null);
                        }}
                        className="flex items-center gap-3 px-3 py-2 text-xs font-medium hover:bg-white/10 dark:hover:bg-slate-850 rounded-lg text-left transition-colors cursor-pointer bg-transparent border-0 text-white"
                    >
                        <Reply className="h-4 w-4 opacity-70" />
                        <span className="flex-1">Responder</span>
                    </button>

                    {contextMenuMsg.content && (
                        <button 
                            onClick={() => {
                                handleCopyText(contextMenuMsg);
                                setContextMenuMsg(null);
                                setContextMenuCoords(null);
                            }}
                            className="flex items-center gap-3 px-3 py-2 text-xs font-medium hover:bg-white/10 dark:hover:bg-slate-850 rounded-lg text-left transition-colors cursor-pointer bg-transparent border-0 text-white"
                        >
                            <Copy className="h-4 w-4 opacity-70" />
                            <span className="flex-1">Copiar</span>
                            {copiedMessageId === contextMenuMsg.id && (
                                <span className="text-[10px] text-emerald-400 font-bold ml-auto animate-pulse">Copiado!</span>
                            )}
                        </button>
                    )}

                    {(contextMenuMsg.media_url || contextMenuMsg.mediaUrl) && (
                        <button 
                            onClick={async () => {
                                const mediaUrl = contextMenuMsg.media_url || contextMenuMsg.mediaUrl;
                                const absoluteUrl = getMediaUrl(mediaUrl);
                                const filename = contextMenuMsg.media_filename || contextMenuMsg.mediaFilename || 'arquivo';
                                setContextMenuMsg(null);
                                setContextMenuCoords(null);
                                try {
                                    const response = await fetch(absoluteUrl);
                                    const blob = await response.blob();
                                    const blobUrl = window.URL.createObjectURL(blob);
                                    const link = document.createElement('a');
                                    link.href = blobUrl;
                                    link.download = filename;
                                    document.body.appendChild(link);
                                    link.click();
                                    document.body.removeChild(link);
                                    window.URL.revokeObjectURL(blobUrl);
                                } catch (err) {
                                    window.open(absoluteUrl, '_blank', 'noopener,noreferrer');
                                }
                            }}
                            className="flex items-center gap-3 px-3 py-2 text-xs font-medium hover:bg-white/10 dark:hover:bg-slate-850 rounded-lg text-left transition-colors cursor-pointer bg-transparent border-0 text-white"
                        >
                            <Download className="h-4 w-4 opacity-70" />
                            <span className="flex-1">Download</span>
                        </button>
                    )}

                    <button 
                        onClick={() => {
                            useUiStore.getState().setMessageToForward(contextMenuMsg);
                            useUiStore.getState().setForwardModalOpen(true);
                            setContextMenuMsg(null);
                            setContextMenuCoords(null);
                        }}
                        className="flex items-center gap-3 px-3 py-2 text-xs font-medium hover:bg-white/10 dark:hover:bg-slate-850 rounded-lg text-left transition-colors cursor-pointer border-b border-slate-800/40 pb-2 mb-1 bg-transparent text-white"
                    >
                        <Forward className="h-4 w-4 opacity-70" />
                        <span className="flex-1">Encaminhar</span>
                    </button>

                    {(contextMenuMsg.direction === 'out' || contextMenuMsg.is_from_me) && !contextMenuMsg.is_deleted && (
                        <>
                            {(contextMenuMsg.type === 'conversation' || contextMenuMsg.type === 'extendedTextMessage') && (
                                <button 
                                    onClick={() => {
                                        setEditingMessageId(contextMenuMsg.id);
                                        setEditInputText(contextMenuMsg.content || '');
                                        setContextMenuMsg(null);
                                        setContextMenuCoords(null);
                                    }}
                                    className="flex items-center gap-3 px-3 py-2 text-xs font-medium hover:bg-white/10 dark:hover:bg-slate-850 rounded-lg text-left transition-colors cursor-pointer border-b border-slate-800/40 pb-2 mb-1 bg-transparent text-amber-400"
                                >
                                    <Pencil className="h-4 w-4 opacity-70 text-amber-400" />
                                    <span className="flex-1 text-amber-400 font-semibold">Editar</span>
                                </button>
                            )}

                            <button 
                                onClick={() => {
                                    setDeletingMessageId(contextMenuMsg.id);
                                    setContextMenuMsg(null);
                                    setContextMenuCoords(null);
                                }}
                                className="flex items-center gap-3 px-3 py-2 text-xs font-medium hover:bg-red-500/10 hover:text-red-400 dark:hover:bg-red-950/30 rounded-lg text-left transition-colors cursor-pointer text-red-400 bg-transparent border-0"
                            >
                                <Trash2 className="h-4 w-4 opacity-70" />
                                <span className="flex-1">Apagar</span>
                            </button>
                        </>
                    )}
                </div>
            )}

            <ForwardMessageModal />
            <TransferTicketModal />
            <TagModal />
            <PixPaymentModal />
            <TemplateSelectionModal />
            <GroupSettingsDrawer 
                isOpen={showGroupSidebar}
                onClose={() => setShowGroupSidebar(false)}
                conversation={selected}
            />

            {/* Contact Sidebar Modal */}
            {showContactSidebar && selectedContactForSidebar && (
                <>
                    {/* Overlay */}
                    <div
                        className="fixed inset-0 bg-black/40 z-[999] backdrop-blur-sm"
                        onClick={() => setShowContactSidebar(false)}
                        style={{ animation: 'fadeIn 0.3s ease-out' }}
                    />
                    
                    {/* Sidebar */}
                    <div
                        className="fixed right-0 top-0 h-full w-96 bg-white dark:bg-slate-950 shadow-2xl z-[1000] flex flex-col border-l border-slate-200 dark:border-slate-800"
                        style={{ animation: 'slideInRight 0.3s ease-out' }}
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-800">
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Detalhes do Contato</h2>
                            <button
                                onClick={() => setShowContactSidebar(false)}
                                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                                title="Fechar (ESC)"
                            >
                                <X className="h-5 w-5 text-slate-600 dark:text-slate-400" />
                            </button>
                        </div>

                        {/* Content */}
                        <div className="flex-1 overflow-y-auto p-6 space-y-6">
                            {/* Avatar Grande */}
                            <div className="flex justify-center">
                                <div className="relative">
                                    {selectedContactForSidebar.profilePicture ? (
                                        <img
                                            src={getMediaUrl(selectedContactForSidebar.profilePicture)}
                                            alt={selectedContactForSidebar.nomeExibicao}
                                            className="h-32 w-32 rounded-full border-4 border-emerald-500 shadow-lg object-cover"
                                        />
                                    ) : (
                                        <div className="h-32 w-32 rounded-full border-4 border-emerald-500 shadow-lg bg-slate-500 dark:bg-slate-700 flex items-center justify-center text-white text-4xl font-bold">
                                            {selectedContactForSidebar.nomeExibicao?.charAt(0).toUpperCase()}
                                        </div>
                                    )}
                                    {selectedContactForSidebar.profilePicture && (
                                        <div className="absolute bottom-0 right-0 h-4 w-4 bg-emerald-500 rounded-full border-2 border-white dark:border-slate-950" />
                                    )}
                                </div>
                            </div>

                            {/* Nome */}
                            <div className="text-center">
                                <h3 className="text-2xl font-bold text-slate-900 dark:text-white mb-1">
                                    {selectedContactForSidebar.nomeExibicao}
                                </h3>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    {selectedContactForSidebar.phoneFormatted}
                                </p>
                            </div>

                            {/* Divider */}
                            <div className="h-px bg-slate-200 dark:bg-slate-800" />

                            {/* Informacoes */}
                            <div className="space-y-4">
                                <div>
                                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Telefone</label>
                                    <p className="text-sm font-medium text-slate-900 dark:text-white mt-1 flex items-center gap-2">
                                        <Phone className="h-4 w-4 text-emerald-500" />
                                        {selectedContactForSidebar.phoneFormatted}
                                    </p>
                                </div>

                                <div>
                                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Numero do Ticket</label>
                                    <p className="text-sm font-medium text-slate-900 dark:text-white mt-1 flex items-center gap-2">
                                        <CheckSquare className="h-4 w-4 text-blue-500" />
                                        {selectedContactForSidebar.ticketNumber || 'N/A'}
                                    </p>
                                </div>

                                <div>
                                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Status do Ticket</label>
                                    <div className="mt-1 flex items-center gap-2">
                                        <div
                                            className={`h-3 w-3 rounded-full ${
                                                selectedContactForSidebar.ticketStatus === 'open'
                                                    ? 'bg-emerald-500'
                                                    : selectedContactForSidebar.ticketStatus === 'pending'
                                                    ? 'bg-yellow-500'
                                                    : 'bg-slate-400'
                                            }`}
                                        />
                                        <span className="text-sm font-medium text-slate-900 dark:text-white capitalize">
                                            {selectedContactForSidebar.ticketStatus === 'open'
                                                ? 'Aberto'
                                                : selectedContactForSidebar.ticketStatus === 'pending'
                                                ? 'Pendente'
                                                : 'Fechado'}
                                        </span>
                                    </div>
                                </div>

                                <div>
                                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Atendente</label>
                                    <p className="text-sm font-medium text-slate-900 dark:text-white mt-1 flex items-center gap-2">
                                        <User className="h-4 w-4 text-purple-500" />
                                        {selectedContactForSidebar.attendant}
                                    </p>
                                </div>

                                <div>
                                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Ultima Interacao</label>
                                    <p className="text-sm font-medium text-slate-900 dark:text-white mt-1">
                                        {selectedContactForSidebar.lastInteraction
                                            ? new Date(selectedContactForSidebar.lastInteraction).toLocaleString('pt-BR')
                                            : 'Sem historico'}
                                    </p>
                                </div>
                            </div>

                            {/* Divider */}
                            <div className="h-px bg-slate-200 dark:bg-slate-800" />

                            {/* Acoes */}
                            <div className="space-y-2">
                                <button
                                    onClick={() => {
                                        navigator.clipboard.writeText(selectedContactForSidebar.phoneFormatted);
                                        alert('Numero copiado para a area de transferencia!');
                                    }}
                                    className="w-full px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
                                >
                                    <Copy className="h-4 w-4" />
                                    Copiar Numero
                                </button>

                                <button
                                    onClick={() => {
                                        window.open(`https://wa.me/${selectedContactForSidebar.phone}`, '_blank');
                                    }}
                                    className="w-full px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-900 dark:text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
                                >
                                    <MessageSquare className="h-4 w-4" />
                                    Abrir no WhatsApp
                                </button>
                            </div>
                        </div>
                    </div>
                </>
            )}

            <style>{`
                @keyframes fadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
                @keyframes slideInRight {
                    from {
                        transform: translateX(100%);
                        opacity: 0;
                    }
                    to {
                        transform: translateX(0);
                        opacity: 1;
                    }
                }
            `}</style>
        </div>
    );
}
