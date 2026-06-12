'use client';

import { useState } from 'react';
import { Pin, PinOff, Archive, ArchiveRestore, Volume2, VolumeX, CheckCheck, Loader2 } from 'lucide-react';
import api from '@/lib/api';

interface TicketContextMenuProps {
    ticketId: string;
    isPinned: boolean;
    isArchived: boolean;
    mutedUntil: number | null;
    unreadCount: number;
    onClose: () => void;
    x: number;
    y: number;
}

export function TicketContextMenu({
    ticketId, isPinned, isArchived, mutedUntil, unreadCount, onClose, x, y
}: TicketContextMenuProps) {
    const [loading, setLoading] = useState<string | null>(null);

    const handleAction = async (operation: string, value: any) => {
        setLoading(operation);
        try {
            await api.post(`/whatsapp/tickets/${ticketId}/modify`, { operation, value });
            setLoading(null);
            onClose();
        } catch (error: any) {
            setLoading(null);
            if (error.response?.status === 409) {
                alert('O ticket foi modificado por outro operador. A tela foi atualizada. Tente novamente.');
            } else {
                const errMsg = error.response?.data?.message || error.message || 'Erro ao executar ação';
                alert(`Erro: ${errMsg}`);
            }
        }
    };

    const isMuted = mutedUntil !== null && mutedUntil > Date.now();

    return (
        <>
            {/* Backdrop to close context menu on click outside */}
            <div 
                className="fixed inset-0 z-50 bg-transparent" 
                onClick={onClose} 
                onContextMenu={(e) => { e.preventDefault(); onClose(); }}
            />
            
            <div 
                className="fixed z-50 min-w-[180px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-1.5 flex flex-col gap-0.5 animate-message"
                style={{ top: y, left: x }}
            >
                <button
                    disabled={loading !== null}
                    onClick={() => handleAction('pin', !isPinned)}
                    className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-lg transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed text-left w-full"
                >
                    {loading === 'pin' ? (
                        <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
                    ) : isPinned ? (
                        <PinOff className="h-4 w-4 text-slate-400" />
                    ) : (
                        <Pin className="h-4 w-4 text-slate-400" />
                    )}
                    {isPinned ? 'Desafixar Conversa' : 'Fixar Conversa'}
                </button>

                <button
                    disabled={loading !== null}
                    onClick={() => handleAction('archive', !isArchived)}
                    className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-lg transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed text-left w-full"
                >
                    {loading === 'archive' ? (
                        <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
                    ) : isArchived ? (
                        <ArchiveRestore className="h-4 w-4 text-slate-400" />
                    ) : (
                        <Archive className="h-4 w-4 text-slate-400" />
                    )}
                    {isArchived ? 'Desarquivar Conversa' : 'Arquivar Conversa'}
                </button>

                <button
                    disabled={loading !== null}
                    onClick={() => handleAction('mute', isMuted ? null : 8 * 3600)}
                    className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-lg transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed text-left w-full"
                >
                    {loading === 'mute' ? (
                        <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
                    ) : isMuted ? (
                        <Volume2 className="h-4 w-4 text-slate-400" />
                    ) : (
                        <VolumeX className="h-4 w-4 text-slate-400" />
                    )}
                    {isMuted ? 'Dessilenciar Notificações' : 'Silenciar por 8h'}
                </button>

                {unreadCount > 0 && (
                    <button
                        disabled={loading !== null}
                        onClick={() => handleAction('markRead', true)}
                        className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-lg transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed text-left w-full"
                    >
                        {loading === 'markRead' ? (
                            <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
                        ) : (
                            <CheckCheck className="h-4 w-4 text-slate-400" />
                        )}
                        Marcar como Lida
                    </button>
                )}
            </div>
        </>
    );
}
