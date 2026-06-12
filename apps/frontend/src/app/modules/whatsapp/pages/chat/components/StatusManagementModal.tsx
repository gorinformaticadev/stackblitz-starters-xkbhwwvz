import React, { useState, useEffect } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, Trash2, Plus, Image as ImageIcon, Video, FileText, Check } from 'lucide-react';
import api from '@/lib/api';

interface StatusManagementModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    connections: any[];
    socket?: any;
}

const STATUS_BACKGROUND_COLORS = [
    { name: 'Padrão Verde', hex: '#075E54' },
    { name: 'Azul Escuro', hex: '#128C7E' },
    { name: 'Roxo Vibrante', hex: '#6A1B9A' },
    { name: 'Vermelho Queimado', hex: '#C62828' },
    { name: 'Azul Celeste', hex: '#1565C0' },
    { name: 'Laranja Quente', hex: '#EF6C00' },
    { name: 'Preto Elegante', hex: '#212121' },
    { name: 'Rosa Chiclete', hex: '#AD1457' },
];

export function StatusManagementModal({ open, onOpenChange, connections, socket }: StatusManagementModalProps) {
    const { toast } = useToast();
    const connectedConnections = connections?.filter((c) => c.status === 'connected') || [];
    
    const [selectedSessionId, setSelectedSessionId] = useState<string>('');
    const [activeTab, setActiveTab] = useState<'active' | 'create'>('active');
    
    // List state
    const [myStatusPosts, setMyStatusPosts] = useState<any[]>([]);
    const [isLoadingList, setIsLoadingList] = useState(false);
    
    // Creation state
    const [createType, setCreateType] = useState<'text' | 'media'>('text');
    const [statusText, setStatusText] = useState('');
    const [selectedBgColor, setSelectedBgColor] = useState(STATUS_BACKGROUND_COLORS[0].hex);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [mediaCaption, setMediaCaption] = useState('');
    const [isGif, setIsGif] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    // Converts Baileys backgroundArgb (32-bit int, e.g. -16737844) or hex string to CSS hex
    const resolveStatusBgColor = (bgColor: string | undefined): string => {
        if (!bgColor) return '#075E54';
        // Already a valid hex string
        if (bgColor.startsWith('#')) return bgColor;
        // Numeric ARGB integer from Baileys
        const num = parseInt(bgColor, 10);
        if (!isNaN(num)) {
            const hex = (num >>> 0).toString(16).padStart(8, '0');
            // Extract RGB part (last 6 chars), ignore alpha
            return `#${hex.slice(2)}`;
        }
        return '#075E54';
    };

    // Initialize session ID
    useEffect(() => {
        if (connectedConnections.length > 0 && !selectedSessionId) {
            setSelectedSessionId(connectedConnections[0].id);
        }
    }, [connectedConnections, selectedSessionId]);

    // Fetch status posts
    const fetchStatusList = async () => {
        if (!selectedSessionId) return;
        setIsLoadingList(true);
        try {
            const response = await api.get(`/whatsapp/status/my-status`, {
                params: { sessionId: selectedSessionId }
            });
            setMyStatusPosts(response.data || []);
        } catch (error: any) {
            toast({
                title: 'Erro ao carregar status',
                description: error.response?.data?.message || 'Ocorreu um erro ao carregar os status ativos.',
                variant: 'destructive',
            });
        } finally {
            setIsLoadingList(false);
        }
    };

    // Load list when tab is 'active' or session changes
    useEffect(() => {
        if (open && activeTab === 'active' && selectedSessionId) {
            fetchStatusList();
        }
    }, [open, activeTab, selectedSessionId]);

    // Listen to real-time status updates via WebSocket
    useEffect(() => {
        if (!socket || !selectedSessionId) return;

        const handleWhatsappStatusUpdate = (payload: any) => {
            if (payload?.sessionId === selectedSessionId) {
                fetchStatusList();
            }
        };

        socket.on('whatsapp_status_update', handleWhatsappStatusUpdate);

        return () => {
            socket.off('whatsapp_status_update', handleWhatsappStatusUpdate);
        };
    }, [socket, selectedSessionId]);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            setSelectedFile(file);
            // Auto check if it is video and could be gif
            if (file.type.startsWith('video/')) {
                setIsGif(false);
            } else {
                setIsGif(false);
            }
        }
    };

    const handleCreateStatus = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedSessionId) {
            toast({
                title: 'Erro de validação',
                description: 'Por favor, selecione uma conexão ativa.',
                variant: 'destructive',
            });
            return;
        }

        if (createType === 'text' && !statusText.trim()) {
            toast({
                title: 'Erro de validação',
                description: 'Digite um texto para o status.',
                variant: 'destructive',
            });
            return;
        }

        if (createType === 'media' && !selectedFile) {
            toast({
                title: 'Erro de validação',
                description: 'Selecione uma imagem ou vídeo para publicar.',
                variant: 'destructive',
            });
            return;
        }

        setIsSubmitting(true);
        try {
            const formData = new FormData();
            formData.append('sessionId', selectedSessionId);
            
            if (createType === 'text') {
                formData.append('text', statusText);
                formData.append('bgColor', selectedBgColor);
            } else {
                if (selectedFile) {
                    formData.append('file', selectedFile);
                }
                if (mediaCaption) {
                    formData.append('caption', mediaCaption);
                }
                if (isGif) {
                    formData.append('isGif', 'true');
                }
            }

            await api.post('/whatsapp/status', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });

            toast({
                title: 'Status publicado!',
                description: 'Seu status foi enviado com sucesso.',
            });

            // Reset create state
            setStatusText('');
            setSelectedFile(null);
            setMediaCaption('');
            setIsGif(false);
            
            // Switch to list tab
            setActiveTab('active');
            fetchStatusList();
        } catch (error: any) {
            toast({
                title: 'Erro ao publicar status',
                description: error.response?.data?.message || 'Falha ao enviar status para o WhatsApp.',
                variant: 'destructive',
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteStatus = async (statusId: string) => {
        if (!selectedSessionId) return;
        if (!confirm('Deseja realmente excluir este status? Ele será apagado para todos os contatos.')) return;

        setDeletingId(statusId);
        try {
            await api.delete(`/whatsapp/status/${statusId}`, {
                params: { sessionId: selectedSessionId }
            });

            toast({
                title: 'Status excluído!',
                description: 'O status foi revogado com sucesso.',
            });

            // Optimistically remove from list without waiting for API refresh
            setMyStatusPosts((prev) => prev.filter((p) => p.id !== statusId));
        } catch (error: any) {
            toast({
                title: 'Erro ao excluir status',
                description: error.response?.data?.message || 'Falha ao excluir o status.',
                variant: 'destructive',
            });
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[550px] max-h-[85vh] flex flex-col p-0 overflow-hidden bg-slate-900 border-slate-800 text-slate-100">
                <DialogHeader className="p-6 pb-4 border-b border-slate-800">
                    <DialogTitle className="text-xl font-bold flex items-center gap-2 text-white">
                        <span className="h-3 w-3 rounded-full bg-emerald-500 animate-pulse" />
                        Meu Status WhatsApp
                    </DialogTitle>
                    <DialogDescription className="text-slate-400">
                        Publique e gerencie seus status próprios de forma rápida e direta.
                    </DialogDescription>
                </DialogHeader>

                {/* Connection Selector & Tabs Bar */}
                <div className="px-6 py-3 bg-slate-950/40 border-b border-slate-800 flex items-center justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-2">
                        <label className="text-xs font-semibold text-slate-400">Conexão:</label>
                        {connectedConnections.length === 0 ? (
                            <span className="text-xs font-medium text-rose-400 bg-rose-500/10 px-2.5 py-1 rounded-full border border-rose-500/20">
                                Nenhuma ativa
                            </span>
                        ) : (
                            <select
                                value={selectedSessionId}
                                onChange={(e) => setSelectedSessionId(e.target.value)}
                                className="bg-slate-900 border border-slate-800 text-slate-200 text-xs rounded-lg px-2.5 py-1 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                            >
                                {connectedConnections.map((conn) => (
                                    <option key={conn.id} value={conn.id}>
                                        {conn.name}
                                    </option>
                                ))}
                            </select>
                        )}
                    </div>

                    <div className="flex bg-slate-900 p-0.5 rounded-lg border border-slate-800">
                        <button
                            onClick={() => setActiveTab('active')}
                            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                                activeTab === 'active'
                                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20'
                                    : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            Status Ativos ({myStatusPosts.length})
                        </button>
                        <button
                            onClick={() => setActiveTab('create')}
                            disabled={connectedConnections.length === 0}
                            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                                activeTab === 'create'
                                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20'
                                    : 'text-slate-400 hover:text-slate-200 disabled:opacity-50'
                            }`}
                        >
                            Novo Status
                        </button>
                    </div>
                </div>

                {/* Content Area */}
                <div className="flex-1 overflow-y-auto p-6">
                    {connectedConnections.length === 0 ? (
                        <div className="py-12 text-center text-slate-500">
                            Conecte um dispositivo WhatsApp para gerenciar status.
                        </div>
                    ) : activeTab === 'active' ? (
                        /* List of Active Statuses */
                        isLoadingList ? (
                            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
                                <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
                                <span className="text-sm">Buscando status recentes...</span>
                            </div>
                        ) : myStatusPosts.length === 0 ? (
                            <div className="py-16 text-center space-y-3">
                                <p className="text-sm text-slate-500">Nenhum status publicado nas últimas 24 horas.</p>
                                <Button
                                    size="sm"
                                    onClick={() => setActiveTab('create')}
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                                >
                                    <Plus className="h-4 w-4" /> Criar Primeiro Status
                                </Button>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-4">
                                {myStatusPosts.map((post) => {
                                    const formattedDate = new Date(post.receivedAt).toLocaleTimeString([], {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                    });
                                    const isMedia = !!post.mediaUrl;
                                    const isVideo = post.mimeType?.startsWith('video/');
                                    const bgCss = resolveStatusBgColor(post.bgColor);
                                    const isDeleting = deletingId === post.id;

                                    return (
                                        <div
                                            key={post.id}
                                            className="group relative rounded-xl border border-slate-800 bg-slate-950/30 overflow-hidden flex flex-col h-[200px]"
                                        >
                                            {/* Preview Container */}
                                            <div className="flex-1 flex items-center justify-center relative bg-slate-900 overflow-hidden">
                                                {isMedia ? (
                                                    isVideo ? (
                                                        <video
                                                            src={post.mediaUrl}
                                                            className="w-full h-full object-cover"
                                                            muted
                                                            playsInline
                                                            onError={(e) => {
                                                                (e.target as HTMLVideoElement).style.display = 'none';
                                                            }}
                                                        />
                                                    ) : (
                                                        <img
                                                            src={post.mediaUrl}
                                                            alt="Status media"
                                                            className="w-full h-full object-cover"
                                                            onError={(e) => {
                                                                // CDN URL expired — show placeholder
                                                                (e.target as HTMLImageElement).src = '';
                                                                (e.target as HTMLImageElement).style.display = 'none';
                                                                (e.target as HTMLImageElement).parentElement!.classList.add('expired-media');
                                                            }}
                                                        />
                                                    )
                                                ) : (
                                                    // Text status color preview
                                                    <div
                                                        className="w-full h-full flex items-center justify-center p-3 text-center text-xs font-bold break-words text-white"
                                                        style={{ backgroundColor: bgCss }}
                                                    >
                                                        {post.text}
                                                    </div>
                                                )}

                                                {/* Caption overlay for media */}
                                                {isMedia && post.text && (
                                                    <div className="absolute bottom-0 left-0 right-0 bg-black/60 p-2 text-[10px] text-slate-200 line-clamp-2 text-center">
                                                        {post.text}
                                                    </div>
                                                )}

                                                {/* Hover Delete Action */}
                                                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                                    <Button
                                                        variant="destructive"
                                                        size="icon"
                                                        className="h-10 w-10 rounded-full"
                                                        disabled={isDeleting}
                                                        onClick={() => handleDeleteStatus(post.id)}
                                                    >
                                                        {isDeleting
                                                            ? <Loader2 className="h-5 w-5 animate-spin" />
                                                            : <Trash2 className="h-5 w-5" />}
                                                    </Button>
                                                </div>
                                            </div>

                                            {/* Footer Card Info */}
                                            <div className="p-3 bg-slate-950 border-t border-slate-900 flex justify-between items-center text-[11px] text-slate-400">
                                                <span>Dispositivo: {post.device || 'Pluggor'}</span>
                                                <span className="font-semibold">{formattedDate}</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )
                    ) : (
                        /* Create Status Form */
                        <form onSubmit={handleCreateStatus} className="space-y-6">
                            {/* Type Toggle */}
                            <div className="flex gap-2">
                                <Button
                                    type="button"
                                    variant={createType === 'text' ? 'default' : 'secondary'}
                                    className={`flex-1 ${createType === 'text' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
                                    onClick={() => setCreateType('text')}
                                >
                                    Status de Texto
                                </Button>
                                <Button
                                    type="button"
                                    variant={createType === 'media' ? 'default' : 'secondary'}
                                    className={`flex-1 ${createType === 'media' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
                                    onClick={() => setCreateType('media')}
                                >
                                    Imagem / Vídeo / GIF
                                </Button>
                            </div>

                            {createType === 'text' ? (
                                /* TEXT STATUS CONFIG */
                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <Label className="text-slate-300 text-xs font-semibold">Mensagem do Status</Label>
                                        <div
                                            className="rounded-xl p-4 transition-colors relative"
                                            style={{ backgroundColor: selectedBgColor }}
                                        >
                                            <Textarea
                                                value={statusText}
                                                onChange={(e) => setStatusText(e.target.value)}
                                                placeholder="O que você está pensando?"
                                                maxLength={700}
                                                className="w-full min-h-[120px] bg-transparent border-0 resize-none text-white placeholder-white/60 focus-visible:ring-0 p-0 text-center font-bold text-base focus:outline-none"
                                            />
                                            <span className="absolute bottom-2 right-3 text-[10px] text-white/50">
                                                {statusText.length}/700
                                            </span>
                                        </div>
                                    </div>

                                    {/* Color Picker Grid */}
                                    <div className="space-y-2">
                                        <Label className="text-slate-300 text-xs font-semibold">Cor de Fundo</Label>
                                        <div className="grid grid-cols-4 gap-2">
                                            {STATUS_BACKGROUND_COLORS.map((color) => (
                                                <button
                                                    key={color.hex}
                                                    type="button"
                                                    onClick={() => setSelectedBgColor(color.hex)}
                                                    className="h-10 rounded-lg flex items-center justify-center border border-slate-750 transition-transform active:scale-95"
                                                    style={{ backgroundColor: color.hex }}
                                                    title={color.name}
                                                >
                                                    {selectedBgColor === color.hex && (
                                                        <Check className="h-5 w-5 text-white bg-black/20 rounded-full p-0.5" />
                                                    )}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                /* MEDIA STATUS CONFIG */
                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <Label className="text-slate-300 text-xs font-semibold">Selecione o Arquivo</Label>
                                        <div className="flex items-center justify-center w-full">
                                            <label className="flex flex-col items-center justify-center w-full h-[140px] border-2 border-slate-800 border-dashed rounded-xl cursor-pointer bg-slate-950/20 hover:bg-slate-950/40 transition-colors">
                                                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                                    <div className="flex gap-2 text-emerald-500 mb-2">
                                                        <ImageIcon className="h-6 w-6" />
                                                        <Video className="h-6 w-6" />
                                                    </div>
                                                    <p className="mb-1 text-xs text-slate-300 font-semibold">
                                                        {selectedFile ? selectedFile.name : 'Clique para escolher ou arraste'}
                                                    </p>
                                                    <p className="text-[10px] text-slate-500">
                                                        Imagens (.jpg/png) ou Vídeos (.mp4) até 16MB
                                                    </p>
                                                </div>
                                                <input
                                                    type="file"
                                                    accept="image/*,video/*"
                                                    className="hidden"
                                                    onChange={handleFileChange}
                                                />
                                            </label>
                                        </div>
                                    </div>

                                    {/* Video option (GIF playback) */}
                                    {selectedFile?.type.startsWith('video/') && (
                                        <div className="flex items-center gap-2 bg-slate-950/30 p-2.5 rounded-lg border border-slate-800">
                                            <input
                                                type="checkbox"
                                                id="isGif"
                                                checked={isGif}
                                                onChange={(e) => setIsGif(e.target.checked)}
                                                className="rounded border-slate-700 bg-slate-800 text-emerald-500 focus:ring-emerald-500"
                                            />
                                            <label htmlFor="isGif" className="text-xs text-slate-300 cursor-pointer">
                                                Publicar como GIF (Loop contínuo sem som)
                                            </label>
                                        </div>
                                    )}

                                    {/* Media caption */}
                                    <div className="space-y-2">
                                        <Label htmlFor="mediaCaption" className="text-slate-300 text-xs font-semibold">
                                            Legenda (Opcional)
                                        </Label>
                                        <Input
                                            id="mediaCaption"
                                            value={mediaCaption}
                                            onChange={(e) => setMediaCaption(e.target.value)}
                                            placeholder="Adicione uma legenda..."
                                            className="bg-slate-900 border-slate-850 focus:border-emerald-500 text-xs py-5"
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Submit Button */}
                            <div className="pt-2 border-t border-slate-800 flex justify-end gap-3">
                                <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={() => setActiveTab('active')}
                                    className="bg-slate-800 text-slate-300 hover:bg-slate-700 text-xs"
                                >
                                    Cancelar
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-2 min-w-[120px]"
                                >
                                    {isSubmitting ? (
                                        <>
                                            <Loader2 className="h-4 w-4 animate-spin" /> Publicando...
                                        </>
                                    ) : (
                                        'Publicar no Status'
                                    )}
                                </Button>
                            </div>
                        </form>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
