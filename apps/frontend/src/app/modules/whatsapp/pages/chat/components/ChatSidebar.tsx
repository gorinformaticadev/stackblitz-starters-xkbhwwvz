'use client';

import React from 'react';
import { Search, MessageSquare, Clock, Filter, Plus, UserCheck, Bot, User, CheckCheck, Users, Check, Radio, Terminal, Sparkles, ArrowLeft, X, Loader2, MessageCircle, Image as ImageIcon, Video, Mic, FileText, SlidersHorizontal, Inbox, UserRound, Hourglass, MessageCircleOff, Siren, ListFilter, Pin, VolumeX, CircleDot } from 'lucide-react';
import { TicketContextMenu } from '../../../components/TicketContextMenu';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogTrigger,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import { useUiStore } from '../stores/ui.store';
import { useConversationStore } from '../stores/conversation.store';
import { usePresenceStore } from '../stores/presence.store';
import { useSidebarLogic } from '../hooks/useSidebarLogic';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import api from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';
import { formatWhatsAppText, safeFormat } from '../utils/formatters';
import { AtendendoView, TicketTab } from '../utils/ticketTabs';
import { StatusManagementModal } from './StatusManagementModal';

// Utilities
const getMediaUrl = (url: string) => {
    if (!url) return '';
    if (url.startsWith('http')) return url;
    return 'http://localhost:4000' + url;
};

const toHumanPhone = (value: any) => {
    const raw = String(value || '').trim();
    if (!raw || raw.includes('@lid')) return '';
    return raw.replace(/@s\.whatsapp\.net/g, '').replace(/\D/g, '');
};

const normalizePhoneNumber = (phone: string) => {
    if (!phone) return '';
    let normalized = String(phone).replace(/@lid/g, '').replace(/@jid/g, '').replace(/\D/g, '');
    if (normalized.length === 13 && normalized.startsWith('55')) normalized = normalized.substring(2);
    else if (normalized.length > 13) normalized = normalized.substring(0, 11);
    else if (normalized.length === 12 && normalized.startsWith('55')) normalized = normalized.substring(2);
    if (normalized.length === 11) return `(${normalized.slice(0, 2)}) ${normalized.slice(2, 7)}-${normalized.slice(7)}`;
    if (normalized.length === 10) return `(${normalized.slice(0, 2)}) ${normalized.slice(2, 6)}-${normalized.slice(6)}`;
    return normalized;
};

const getConversationPhone = (conversation: any) => {
    return normalizePhoneNumber(conversation?.contact_phone || '');
};

const getConversationTimestamp = (conversation: any) => {
    return conversation?.last_message_at || conversation?.lastMessageAt || conversation?.created_at || conversation?.createdAt || new Date().toISOString();
};

const formatDateSeparator = (value: string | Date | null | undefined) => {
    if (!value) return 'Data da mensagem';
    const date = new Date(value);
    if (isNaN(date.getTime())) return 'Data da mensagem';
    return format(date, "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
};

const renderLastMessage = (lastMsg?: string) => {
    if (!lastMsg) return <span className="italic text-slate-400">Sem mensagens...</span>;
    
    const match = lastMsg.match(/^\[(Imagem|Vídeo|Áudio|Documento|Arquivo)\]\s*(.*)$/i);
    if (!match) {
        return <span>{lastMsg}</span>;
    }
    
    const type = match[1].toLowerCase();
    const cleanText = match[2].trim();
    
    if (type === 'imagem') {
        return (
            <span className="flex items-center gap-1">
                <ImageIcon className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                <span className="truncate">{cleanText || 'Foto'}</span>
            </span>
        );
    }
    if (type === 'vídeo' || type === 'video') {
        return (
            <span className="flex items-center gap-1">
                <Video className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                <span className="truncate">{cleanText || 'Vídeo'}</span>
            </span>
        );
    }
    if (type === 'áudio' || type === 'audio') {
        return (
            <span className="flex items-center gap-1">
                <Mic className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                <span className="truncate">{cleanText || 'Áudio'}</span>
            </span>
        );
    }
    if (type === 'documento' || type === 'arquivo') {
        return (
            <span className="flex items-center gap-1">
                <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                <span className="truncate">{cleanText || 'Documento'}</span>
            </span>
        );
    }
    
    return <span>{lastMsg}</span>;
};

const isBeingHandledByBot = (conversation: any) => {
    return conversation?.status === 'BOT';
};

export function ChatSidebar({ 
    sidebarRef, sidebarWidth, queues, connections, avatarMapRef, 
    handleAssignTicket, handleOpenContactSidebar, handleConnectionsClick, hasConnectionsPermission,
    currentUser,
    socketRef
}: any) {
    const search = useUiStore(s => s.searchQuery);
    const setSearch = useUiStore(s => s.setSearchQuery);
    const searchExpanded = useUiStore(s => s.searchExpanded);
    const setSearchExpanded = useUiStore(s => s.setSearchExpanded);
    const tab = useUiStore(s => s.tab);
    const setTab = useUiStore(s => s.setTab);
    const { toast } = useToast();
    const [contextMenuTicket, setContextMenuTicket] = React.useState<any | null>(null);
    const [contextMenuCoords, setContextMenuCoords] = React.useState<{ x: number; y: number } | null>(null);
    const [filtersMenuOpen, setFiltersMenuOpen] = React.useState(false);
    const [isStatusModalOpen, setIsStatusModalOpen] = React.useState(false);
    const filtersMenuRef = React.useRef<HTMLDivElement | null>(null);
    const filtersTriggerRef = React.useRef<HTMLButtonElement | null>(null);
    const atendendoSubFilter = useUiStore(s => s.atendendoSubFilter);
    const setAtendendoSubFilter = useUiStore(s => s.setAtendendoSubFilter);
    const filterType = useUiStore(s => s.filterType);
    const setFilterType = useUiStore(s => s.setFilterType);
    const includeGroups = useUiStore(s => s.includeGroups);
    const setIncludeGroups = useUiStore(s => s.setIncludeGroups);
    const queueModalOpen = useUiStore(s => s.queueModalOpen);
    const setQueueModalOpen = useUiStore(s => s.setQueueModalOpen);
    const selectedQueues = useUiStore(s => s.selectedQueues);
    const setSelectedQueues = useUiStore(s => s.setSelectedQueues);
    const queueSearch = useUiStore(s => s.queueSearch);
    const setQueueSearch = useUiStore(s => s.setQueueSearch);
    
    const selected = useConversationStore(s => s.selectedConversation);
    const setSelected = useConversationStore(s => s.setSelectedConversation);
    const loading = useConversationStore(s => s.isLoading);
    const presences = usePresenceStore(s => s.presences);

    const { filtered, counts, visible } = useSidebarLogic(currentUser);

    React.useEffect(() => {
        if (!filtersMenuOpen) return;

        const handlePointerDown = (event: PointerEvent) => {
            const target = event.target as Node | null;
            if (target && filtersMenuRef.current?.contains(target)) return;
            if (target && filtersTriggerRef.current?.contains(target)) return;
            setFiltersMenuOpen(false);
        };

        document.addEventListener('pointerdown', handlePointerDown);
        return () => document.removeEventListener('pointerdown', handlePointerDown);
    }, [filtersMenuOpen]);

    const rootTabs: Array<{ id: TicketTab; label: string }> = [
        { id: 'atendendo', label: 'Atendendo' },
        { id: 'pendentes', label: 'Pendentes' },
        { id: 'resolvidos', label: 'Resolvidos' },
    ];
    const primaryViews: Array<{ id: AtendendoView; label: string; icon: React.ElementType }> = [
        { id: 'geral', label: 'Geral', icon: Inbox },
        { id: 'meus', label: 'Meu', icon: UserRound },
        { id: 'grupos', label: 'Grupos', icon: Users },
    ];
    const statusViews: Array<{ id: AtendendoView; label: string; icon: React.ElementType }> = [
        { id: 'aguardando', label: 'Aguardando', icon: Hourglass },
        { id: 'sem_resposta', label: 'Sem Resposta', icon: MessageCircleOff },
        { id: 'sla', label: 'SLA', icon: Siren },
    ];
    const renderLegacyFilters = Boolean(new URLSearchParams('').get('legacyFilters'));
    const renderCount = (count: number) => count > 0 ? (
        <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
            {count}
        </span>
    ) : null;
    const hasHiddenStatusAlert = counts.atendendoViews.sem_resposta > 0 || counts.atendendoViews.sla > 0;
    const renderViewButton = (view: { id: AtendendoView; label: string; icon: React.ElementType }) => {
        const count = counts.atendendoViews[view.id];
        if (count === 0) return null;
        const Icon = view.icon;

        return (
            <button
                key={view.id}
                onClick={() => setAtendendoSubFilter(view.id)}
                className={`flex items-center justify-center gap-1 px-2 py-1 text-[10px] font-semibold rounded-lg border transition-all duration-200 ${
                    atendendoSubFilter === view.id
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-transparent shadow-sm'
                        : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50'
                }`}
            >
                <Icon className="h-3 w-3" />
                {view.label}
                {renderCount(count)}
            </button>
        );
    };
    const queueFilterDialog = (
        <Dialog open={queueModalOpen} onOpenChange={setQueueModalOpen}>
            <DialogTrigger asChild>
                <button 
                    className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold rounded-lg border bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 transition-all"
                >
                    <SlidersHorizontal className="h-3 w-3" />
                    Filas {selectedQueues.length > 0 ? `(${selectedQueues.length})` : ''}
                </button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Selecionar Filas</DialogTitle>
                    <DialogDescription>
                        Escolha quais filas devem aparecer na listagem.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-2">
                    <Input 
                        placeholder="Buscar fila..." 
                        value={queueSearch}
                        onChange={(e) => setQueueSearch(e.target.value)}
                        className="mb-4 h-8 text-xs"
                    />
                    <div className="flex gap-2 mb-2">
                        <Button size="sm" variant="outline" className="text-xs h-7" onClick={() => setSelectedQueues(queues.map((q: any) => String(q.id)))}>Selecionar Todas</Button>
                        <Button size="sm" variant="outline" className="text-xs h-7" onClick={() => setSelectedQueues([])}>Desmarcar Todas</Button>
                    </div>
                    <div className="grid gap-2 max-h-[300px] overflow-y-auto pr-2 scrollbar-premium">
                        {queues.filter((q: any) => (q.name || '').toLowerCase().includes(queueSearch.toLowerCase())).map((queue: any) => (
                            <div key={queue.id} className="flex items-center gap-2">
                                <Checkbox
                                    id={`queue-${queue.id}`}
                                    checked={selectedQueues.includes(String(queue.id))}
                                    onCheckedChange={(checked) => {
                                        if (checked) {
                                            setSelectedQueues([...selectedQueues, String(queue.id)]);
                                        } else {
                                            setSelectedQueues(selectedQueues.filter(id => id !== String(queue.id)));
                                        }
                                    }}
                                />
                                <Label
                                    htmlFor={`queue-${queue.id}`}
                                    className="text-sm font-medium leading-none cursor-pointer"
                                >
                                    {queue.name}
                                </Label>
                            </div>
                        ))}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );

    const [isMobile, setIsMobile] = React.useState(false);
    React.useEffect(() => {
        const check = () => setIsMobile(window.innerWidth < 768);
        check();
        window.addEventListener('resize', check);
        return () => window.removeEventListener('resize', check);
    }, []);

    return (
        <>
                {/* Sidebar */}
            <div 
                ref={sidebarRef}
                style={!isMobile ? { width: sidebarWidth } : undefined}
                className="flex flex-col w-full md:w-auto border-r border-slate-200/80 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/30 flex-shrink-0"
            >
                {/* Sidebar Header */}
                <div className="p-3 md:p-4 border-b border-slate-200/80 dark:border-slate-800/80 space-y-2 bg-white/40 dark:bg-slate-950/20 backdrop-blur-md">
                    {/* Header Top: Title & Sparkles */}
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                <MessageCircle className="h-5 w-5" />
                            </div>
                            <span className="font-bold text-lg bg-gradient-to-r from-slate-900 to-slate-700 dark:from-white dark:to-slate-300 bg-clip-text text-transparent">
                                Atendimentos
                            </span>
                            <button
                                onClick={() => window.dispatchEvent(new CustomEvent('toggle-whatsapp-terminal'))}
                                className="ml-2 p-1.5 rounded-full text-slate-400 hover:text-green-500 hover:bg-green-500/10 transition-colors"
                                title="Abrir Terminal de Dev (Ctrl+Alt+T)"
                            >
                                <Terminal className="h-4 w-4" />
                            </button>
                            {!searchExpanded && (
                                <>
                                    <div className="relative group">
                                        <button
                                            onClick={() => setSearchExpanded(true)}
                                            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                                            title="Pesquisar contatos"
                                        >
                                            <Search className="h-4 w-4" />
                                        </button>
                                        <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 hidden group-hover:block bg-slate-900/90 text-white text-[10px] font-medium px-2.5 py-1 rounded shadow-lg whitespace-nowrap z-50 pointer-events-none border border-slate-800 animate-message">
                                            Pesquisar contatos
                                        </div>
                                    </div>
                                    <div className="relative group">
                                        <button
                                            onClick={() => setIsStatusModalOpen(true)}
                                            className="p-1.5 rounded-full text-slate-400 hover:text-emerald-500 hover:bg-emerald-500/10 transition-colors"
                                            title="Status do WhatsApp"
                                        >
                                            <CircleDot className="h-4 w-4" />
                                        </button>
                                        <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 hidden group-hover:block bg-slate-900/90 text-white text-[10px] font-medium px-2.5 py-1 rounded shadow-lg whitespace-nowrap z-50 pointer-events-none border border-slate-800 animate-message">
                                            Status WhatsApp
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                        <div className="relative group">
                            <span className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-slate-400 hover:text-slate-600">
                                <Sparkles className="h-4 w-4 text-amber-500 animate-pulse" />
                            </span>
                            <div className="absolute right-0 top-full mt-2 hidden group-hover:block bg-slate-900/90 text-white text-[10px] font-medium px-2 py-1 rounded shadow-lg whitespace-nowrap z-50 pointer-events-none transition-all duration-200 border border-slate-800">
                                Sistema Inteligente Ativo
                            </div>
                        </div>
                    </div>

                    {/* Tab Navigation */}
                    <div className="flex gap-1 bg-slate-200/50 dark:bg-slate-800/60 rounded-xl p-1 relative border border-slate-100 dark:border-slate-800/30">
                        {rootTabs.filter(t => visible.tabs.includes(t.id)).map(({ id, label }) => (
                            <button
                                key={id}
                                onClick={() => setTab(id)}
                                className={`group relative flex-1 py-2 text-xs font-semibold rounded-lg transition-all duration-300 flex items-center justify-center gap-2 ${
                                    tab === id
                                        ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm border border-slate-200/30 dark:border-slate-800/50'
                                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                                }`}
                            >
                                {label}
                                {renderCount(counts.tabs[id])}
                            </button>
                        ))}
                        <button
                            ref={filtersTriggerRef}
                            type="button"
                            onClick={() => setFiltersMenuOpen(!filtersMenuOpen)}
                            className={`relative h-8 w-8 rounded-lg flex items-center justify-center transition-all duration-200 border ${
                                filtersMenuOpen
                                    ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 border-slate-200/60 dark:border-slate-700 shadow-sm'
                                    : 'text-slate-500 border-transparent hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-900/70'
                            }`}
                            aria-label={filtersMenuOpen ? 'Ocultar filtros' : 'Mostrar filtros'}
                            title={filtersMenuOpen ? 'Ocultar filtros' : 'Mostrar filtros'}
                        >
                            {hasHiddenStatusAlert && (
                                <span className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full bg-rose-500 text-white border border-white dark:border-slate-900 flex items-center justify-center shadow-sm">
                                    <Siren className="h-2.5 w-2.5" />
                                </span>
                            )}
                            <ListFilter className="h-4 w-4" />
                        </button>
                    </div>

                    {filtersMenuOpen && (
                        <div ref={filtersMenuRef} className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-950/50 p-2 shadow-sm animate-message">
                            <div className="flex gap-1 flex-wrap items-center">
                            {tab === 'atendendo' && (
                                <>
                                    {primaryViews.map(renderViewButton)}
                                    {statusViews.map(renderViewButton)}
                                </>
                            )}
                            {queueFilterDialog}
                            </div>
                        </div>
                    )}

                    {/* Collapsible Search and Filters bar */}
                    {searchExpanded && (
                    <div className="relative flex items-center justify-between gap-2 h-9 overflow-hidden">
                            {/* All Filters in One Row */}
                            <div className="hidden">
                                    {renderLegacyFilters && (
                                    <div className="relative group">
                                        <button 
                                            onClick={() => setFilterType('mine')}
                                            className={`px-2 py-1 text-[10px] font-semibold rounded-lg border transition-all duration-200 flex items-center gap-1 ${
                                                filterType === 'mine' 
                                                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-transparent shadow-sm' 
                                                    : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50'
                                            }`}
                                        >
                                            <UserCheck className="h-3 w-3" />
                                            Meu
                                        </button>
                                        <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 hidden group-hover:block bg-slate-900/90 text-white text-[10px] font-medium px-2.5 py-1 rounded shadow-lg whitespace-nowrap z-50 pointer-events-none border border-slate-800 animate-message">
                                            Chats atribuÃƒÂ­dos a vocÃƒÂª
                                        </div>
                                    </div>
                                    )}

                                    {/* Grupos Toggle */}
                                    {renderLegacyFilters && (
                                        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
                                            <Label htmlFor="include-groups" className="text-[10px] font-medium text-slate-700 dark:text-slate-300">
                                                Grupos
                                            </Label>
                                            <Switch
                                                id="include-groups"
                                                checked={includeGroups}
                                                onCheckedChange={setIncludeGroups}
                                                className="h-4 w-7"
                                            />
                                        </div>
                                    )}

                            </div>
                            <div className="flex items-center gap-1 flex-1 w-full animate-message">
                                <button 
                                    onClick={() => { setSearchExpanded(false); setSearch(''); }}
                                    className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                                >
                                    <ArrowLeft className="h-4 w-4" />
                                </button>
                                <div className="relative flex-1">
                                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                                    <Input 
                                        value={search} 
                                        onChange={e => setSearch(e.target.value)} 
                                        placeholder="Pesquise por nome ou número..." 
                                        className="pl-8 pr-7 h-8 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg shadow-inner focus-visible:ring-1 focus-visible:ring-emerald-500"
                                        autoFocus
                                    />
                                    {search && (
                                        <button 
                                            onClick={() => setSearch('')}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                        >
                                            <X className="h-3 w-3" />
                                        </button>
                                    )}
                                </div>
                            </div>
                    </div>
                    )}


                </div>

                {/* Conversation List */}
                <div className="flex-1 overflow-y-auto scrollbar-premium p-2 md:p-2 space-y-1.5 md:space-y-1">
                    {loading ? (
                        <div className="flex flex-col items-center justify-center h-48 space-y-2">
                            <Loader2 className="h-6 w-6 animate-spin text-emerald-500" />
                            <span className="text-xs text-slate-400 font-medium">Buscando conversas...</span>
                        </div>
                    ) : filtered.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-48 text-slate-400/80 p-4 text-center">
                            <div className="p-3 bg-slate-100 dark:bg-slate-900 rounded-2xl mb-2 text-slate-300 dark:text-slate-700">
                                <MessageSquare className="h-8 w-8" />
                            </div>
                            <p className="text-xs font-semibold">Nenhuma conversa encontrada</p>
                            <p className="text-[10px] text-slate-400 mt-1">Experimente mudar o filtro ou termo de busca.</p>
                        </div>
                    ) : filtered.map(conv => {
                        const isSelected = selected?.id === conv.id;
                        const isGroup = !!(conv.is_group || conv.isGroup);
                        const hasUnread = conv.unreadCount > 0 || conv.unread_count > 0;
                        const unread = conv.unreadCount || conv.unread_count || 0;
                        const lastMsg = conv.last_message || conv.lastMessage;
                        const lastTime = conv.last_message_time || conv.lastMessageTime;
                        const convPresence = presences[String(conv.id)] || null;

                        return (
                            <div 
                                key={conv.id} 
                                onClick={async () => {
                                    if (selected?.is_group && selected?.conversation_id && socketRef.current) {
                                        socketRef.current.emit('leave_group_room', { conversationId: selected.conversation_id });
                                    }
                                    
                                    if (conv.status === 'PENDENTE' && !isGroup) {
                                        try {
                                            const res = await api.post(`/whatsapp/tickets/${conv.id}/assign`);
                                            if (res.status === 200 || res.status === 201) {
                                                toast({
                                                    title: 'Ticket assumido',
                                                    description: 'O atendimento foi atribuído a você.',
                                                });
                                                setTab('atendendo');
                                            }
                                        } catch (err) {
                                            console.error(err);
                                        }
                                    }

                                    setSelected(conv);
                                    if (conv.is_group && conv.conversation_id && socketRef.current) {
                                        socketRef.current.emit('join_group_room', { conversationId: conv.conversation_id });
                                    }
                                }}
                                onContextMenu={(e) => {
                                    e.preventDefault();
                                    setContextMenuTicket(conv);
                                    setContextMenuCoords({ x: e.clientX, y: e.clientY });
                                }}
                                className={`flex items-center gap-2 p-2.5 md:p-2 rounded-xl cursor-pointer border border-slate-200 dark:border-slate-700 transition-all duration-300 relative select-none ${
                                    isSelected 
                                        ? 'bg-gradient-to-r from-emerald-500/10 to-teal-500/5 dark:from-emerald-500/15 dark:to-teal-500/5 border-emerald-500/30 dark:border-emerald-500/40 shadow-sm scale-[0.99] translate-x-0.5' 
                                        : 'bg-white dark:bg-slate-900 hover:bg-slate-100/70 dark:hover:bg-slate-800/40 hover:scale-[0.99]'
                                }`}
                            >
                                {/* Active Indicator Ring */}
                                {isSelected && (
                                    <div 
                                        className="absolute left-0 top-3 bottom-3 w-1 rounded-r-md"
                                        style={{ 
                                            backgroundColor: connections.find((s: any) => s.id === conv.session_id)?.color || '#4F46E5' 
                                        }}
                                    />
                                )}

                                {/* Profile Picture / Avatar */}
                                <div 
                                    className="relative flex-shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        const rawPhone = getConversationPhone(conv);
                                        handleOpenContactSidebar({
                                            id: conv.id,
                                            name: conv.contact_name || conv.contactName || 'Sem nome',
                                            phone: rawPhone,
                                            profilePicture: avatarMapRef.current.get(conv.contact_id) || conv.profile_picture || conv.profilePicture,
                                            nomeExibicao: conv.contact_name || conv.contactName || rawPhone,
                                            phoneFormatted: normalizePhoneNumber(rawPhone),
                                            lastInteraction: getConversationTimestamp(conv),
                                            ticketNumber: conv.ticket_number || conv.ticketNumber,
                                            ticketStatus: conv.status || 'open',
                                            attendant: conv.user_name || conv.userName || 'Nao atribuido'
                                        });
                                    }}
                                    title="Clique para ver detalhes do contato"
                                >
                                    <div className={`h-10 w-10 md:h-9 md:w-9 rounded-full flex items-center justify-center border transition-transform duration-300 font-bold text-white text-sm ${
                                        isSelected ? 'border-emerald-400 scale-105' : 'border-slate-200 dark:border-slate-800'
                                    } bg-slate-500 dark:bg-slate-700 overflow-hidden shadow-sm`}>
                                        {(() => {
                                            const name = conv.contact_name || conv.contactName || '';
                                            const phone = normalizePhoneNumber(getConversationPhone(conv));
                                            const displayName = name || phone;
                                            const initial = displayName.charAt(0).toUpperCase();
                                            
                                            if (avatarMapRef.current.get(conv.contact_id) || conv.profile_picture || conv.profilePicture) {
                                                return (
                                                    <img 
                                                        src={getMediaUrl(avatarMapRef.current.get(conv.contact_id) || conv.profile_picture || conv.profilePicture)} 
                                                        className="h-full w-full object-cover" 
                                                        alt="" 
                                                        onError={(e) => {
                                                            const img = e.target as HTMLImageElement;
                                                            img.style.display = 'none';
                                                            const parent = img.parentElement;
                                                            if (parent) {
                                                                parent.innerHTML = initial;
                                                            }
                                                        }}
                                                    />
                                                );
                                            } else {
                                                return initial;
                                            }
                                        })()}
                                    </div>
                                    {/* Unread dot / badge */}
                                    {hasUnread && (
                                        <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white text-[10px] font-bold flex items-center justify-center shadow-md animate-bounce">
                                            {unread}
                                        </span>
                                    )}
                                </div>

                                {/* Details info */}
                                <div className="flex-1 min-w-0">
                                    <div className="flex justify-between items-start mb-0.5">
                                        <span className={`text-sm md:text-xs font-semibold truncate flex items-center gap-1 ${
                                            isSelected ? 'text-slate-900 dark:text-white' : 'text-slate-700 dark:text-slate-300'
                                        }`}>
                                            {conv.is_group && (
                                                <span className="inline-flex items-center gap-0.5 px-1 py-0 rounded text-[8px] font-bold bg-violet-500/10 text-violet-600 dark:text-violet-400 border border-violet-500/20 flex-shrink-0">
                                                    <Users className="h-2 w-2" />
                                                    GRUPO
                                                </span>
                                            )}
                                            {conv.contact_name || conv.contactName || normalizePhoneNumber(getConversationPhone(conv))}
                                        </span>
                                        <div className="flex flex-col items-end gap-1">
                                            <span className="text-[10px] text-slate-400 font-medium whitespace-nowrap">
                                                {safeFormat(lastTime, 'HH:mm')}
                                            </span>
                                            <div className="flex items-center gap-1 flex-wrap justify-end">
                                                {conv.isPinned && (
                                                    <span title="Conversa Fixada">
                                                        <Pin className="h-3 w-3 text-slate-400 dark:text-slate-500 fill-slate-400 dark:fill-slate-500 shrink-0" />
                                                    </span>
                                                )}
                                                {conv.isMuted && (
                                                    <span title="Silenciado">
                                                        <VolumeX className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                                                    </span>
                                                )}
                                                {/* Bot status tag */}
                                                {isBeingHandledByBot(conv) && (
                                                    <span className="px-1.5 py-0.5 rounded text-[8px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center gap-0.5 flex-shrink-0 border border-blue-500/10">
                                                        <Bot className="h-2 w-2" />
                                                        BOT
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="mb-0.5">
                                        <div className={`text-xs md:text-xs truncate ${
                                            hasUnread ? 'text-slate-900 dark:text-white font-bold' : 'text-slate-400 dark:text-slate-500'
                                        }`}>
                                            {convPresence === 'composing' ? (
                                                <span className="flex items-center gap-1.5 text-emerald-500 font-medium animate-pulse">
                                                    <Mic className="h-3 w-3 flex-shrink-0" />
                                                    Digitando...
                                                </span>
                                            ) : convPresence === 'recording' ? (
                                                <span className="flex items-center gap-1.5 text-emerald-500 font-medium animate-pulse">
                                                    <Radio className="h-3 w-3 flex-shrink-0" />
                                                    Gravando áudio...
                                                </span>
                                            ) : (
                                                renderLastMessage(lastMsg)
                                            )}
                                        </div>
                                    </div>
                                    {/* Small line with connection, queue and attendant info */}
                                    <div className="flex flex-wrap gap-1 items-center mt-1">
                                        {/* Connection name */}
                                        {(() => {
                                            const session = connections.find((s: any) => s.id === conv.session_id);
                                            return session ? (
                                                <span 
                                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-medium flex-shrink-0 text-white"
                                                    style={{ backgroundColor: session.color || '#4F46E5' }}
                                                >
                                                    <span className="w-1.5 h-1.5 rounded-full bg-white/50" />
                                                    {session.name}
                                                </span>
                                            ) : null;
                                        })()}
                                        {/* Queue name — só exibe se tiver fila atribuída */}
                                        {!isGroup && (() => {
                                            const queue = queues.find((q: any) => q.id === conv.department_id);
                                            if (!queue) return null;
                                            return (
                                                <span 
                                                    className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-medium flex-shrink-0 text-white"
                                                    style={{ backgroundColor: queue.color || '#64748B' }}
                                                >
                                                    {queue.name}
                                                </span>
                                            );
                                        })()}
                                        {/* Attendant name */}
                                        {!isGroup && conv.assigned_name && (
                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-medium bg-slate-700 dark:bg-slate-200 text-white dark:text-slate-900 flex-shrink-0">
                                                {conv.assigned_name}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Rodapé de Conexões */}
                <div 
                    onClick={handleConnectionsClick}
                    className={`p-2.5 md:p-3.5 border-t border-slate-200/60 dark:border-slate-800/60 bg-white/40 dark:bg-slate-950/20 backdrop-blur-md flex items-center justify-between transition-all duration-300 select-none ${
                        hasConnectionsPermission 
                            ? 'cursor-pointer hover:bg-slate-100/50 dark:hover:bg-slate-900/30' 
                            : 'cursor-not-allowed'
                    }`}
                >
                    <div className="flex items-center gap-2 min-w-0">
                        <div className="p-1.5 rounded-lg bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                            <Radio className="h-4 w-4" />
                        </div>
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate">
                            Conexões
                        </span>
                    </div>

                    <div className="flex items-center gap-2 overflow-x-auto scrollbar-none py-0.5 px-1 max-w-[60%]">
                        {connections.length === 0 ? (
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 italic whitespace-nowrap">
                                Sem Conexões
                            </span>
                        ) : (
                            connections.map((conn: any) => {
                                const isConnected = conn.status === 'connected';
                                
                                return (
                                    <div 
                                        key={conn.id} 
                                        title={`${conn.name || 'WhatsApp'} (${isConnected ? 'Ativo' : 'Inativo'})`}
                                        className="relative flex items-center flex-shrink-0 cursor-pointer p-0.5"
                                    >
                                        {/* ÃƒÂcone do WhatsApp (MessageCircle) estÃƒÂ¡tico */}
                                        <MessageCircle 
                                            className={`h-5 w-5 transition-all duration-200 ${
                                                isConnected 
                                                    ? 'text-emerald-500 hover:scale-110' 
                                                    : 'text-slate-400 dark:text-slate-600 hover:scale-110'
                                            }`} 
                                        />
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>

            {contextMenuTicket && contextMenuCoords && (
                <TicketContextMenu
                    ticketId={contextMenuTicket.id}
                    isPinned={contextMenuTicket.isPinned ?? false}
                    isArchived={contextMenuTicket.isArchived ?? false}
                    mutedUntil={contextMenuTicket.mutedUntil || null}
                    unreadCount={contextMenuTicket.unreadCount || contextMenuTicket.unread_count || 0}
                    x={contextMenuCoords.x}
                    y={contextMenuCoords.y}
                    onClose={() => {
                        setContextMenuTicket(null);
                        setContextMenuCoords(null);
                    }}
                />
            )}

            <StatusManagementModal
                open={isStatusModalOpen}
                onOpenChange={setIsStatusModalOpen}
                connections={connections}
                socket={socketRef?.current}
            />
        </>
    );
}
