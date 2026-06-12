/* eslint-disable no-irregular-whitespace */
import React, { useState, useRef, useEffect } from 'react';
import { Phone, Bot, Loader2, UserCheck, Check, User, Users, MoreVertical, ArrowRightLeft, Tags, LogOut, Trash2 } from 'lucide-react';
import { useUiStore } from '../stores/ui.store';
import { useConversationStore } from '../stores/conversation.store';
import { format } from 'date-fns';

// Utilities
const getMediaUrl = (url: string) => {
    if (!url) return '';
    if (url.startsWith('http')) return url;
    return 'http://localhost:4000' + url;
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

export function ChatHeader({
    handleToggleBot,
    botToggling,
    handleAssignTicket,
    handleCloseConversation,
    resolving,
    handleOpenContactSidebar,
    handleOpenGroupSidebar,
    contactPresence,
    handleDeselectConversation,
    handleReturnToPending,
    handleClearChat,
}: any) {
    const selected = useConversationStore(s => s.selectedConversation) as any;
    const setTransferModalOpen = useUiStore(s => s.setTransferModalOpen);
    const setTagModalOpen = useUiStore(s => s.setTagModalOpen);

    const [moreMenuOpen, setMoreMenuOpen] = useState(false);
    const moreMenuRef = useRef<HTMLDivElement>(null);

    // Fechar menu ao clicar fora
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
                setMoreMenuOpen(false);
            }
        };
        if (moreMenuOpen) document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [moreMenuOpen]);

    if (!selected) return null;

    const isGroup = !!(selected.is_group || selected.isGroup);

    const presenceLabel =
        contactPresence === 'composing' ? 'Digitando...' :
        contactPresence === 'recording' ? 'Gravando áudio...' :
        null;

    return (
        <>
﻿                    {/* Header */}
                    <div className="px-3 py-1.5 md:px-4 md:py-3 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between bg-white/70 dark:bg-slate-950/40 backdrop-blur-md shadow-sm z-10 flex-shrink-0">
                        {/* Profile Info */}
                        <div className="flex items-center gap-2 md:gap-3 min-w-0 flex-1">
                            {/* Mobile: botão voltar para lista */}
                            {handleDeselectConversation && (
                                <button
                                    onClick={handleDeselectConversation}
                                    className="md:hidden p-1 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors flex-shrink-0"
                                    title="Voltar"
                                >
                                    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                                    </svg>
                                </button>
                            )}
                            <div className="h-8 w-8 md:h-10 md:w-10 flex-shrink-0 rounded-full bg-slate-500 dark:bg-slate-700 flex items-center justify-center border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm font-bold text-white text-base md:text-lg">
                                {(() => {
                                    const name = selected.contact_name || selected.contactName || '';
                                    const phone = normalizePhoneNumber(getConversationPhone(selected));
                                    const displayName = name || phone;
                                    const initial = displayName.charAt(0).toUpperCase();
                                    
                                    if (selected.profile_picture || selected.profilePicture) {
                                        return (
                                            <img 
                                                src={getMediaUrl(selected.profile_picture || selected.profilePicture)} 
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
                            <div className="min-w-0">
                                <p className="font-bold text-slate-800 dark:text-white text-sm truncate max-w-[120px] md:max-w-[250px]">
                                    {selected.contact_name || selected.contactName || normalizePhoneNumber(getConversationPhone(selected))}
                                </p>
                                {presenceLabel ? (
                                    <p className="text-xs text-emerald-500 font-medium flex items-center gap-1.5 mt-0.5 animate-pulse">
                                        {contactPresence === 'recording' ? (
                                            <span className="flex items-center gap-0.5">
                                                {[1,2,3,4].map(i => (
                                                    <span
                                                        key={i}
                                                        className="inline-block w-0.5 rounded-full bg-emerald-500"
                                                        style={{
                                                            height: `${6 + i * 3}px`,
                                                            animationDelay: `${i * 0.1}s`,
                                                        }}
                                                    />
                                                ))}
                                            </span>
                                        ) : (
                                            <span className="flex items-center gap-0.5">
                                                {[1,2,3].map(i => (
                                                    <span
                                                        key={i}
                                                        className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500"
                                                        style={{ animationDelay: `${i * 0.15}s` }}
                                                    />
                                                ))}
                                            </span>
                                        )}
                                        {presenceLabel}
                                    </p>
                                ) : selected.is_group || selected.isGroup ? (
                                    <p className="text-xs text-slate-400 font-medium flex items-center gap-1.5 mt-0.5">
                                        <Users className="h-3 w-3 text-slate-400/80" />
                                        Grupo
                                    </p>
                                ) : (
                                    <p className="text-xs text-slate-400 font-medium flex items-center gap-1.5 mt-0.5">
                                        <Phone className="h-3 w-3 text-slate-300" />
                                        {normalizePhoneNumber(getConversationPhone(selected))}
                                    </p>
                                )}
                            </div>
                        </div>

                        {/* Interactive Header Actions with Hover Tooltips */}
                        <div className="flex items-center gap-1 md:gap-2 flex-shrink-0">
                            {/* Bot Active/Paused Trigger Button */}
                            <div className="hidden">
                                <button 
                                    onClick={handleToggleBot}
                                    disabled={botToggling}
                                    className={`p-2 rounded-xl border transition-all duration-300 flex items-center justify-center shadow-sm ${
                                        selected.bot_paused 
                                            ? 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600' 
                                            : 'bg-blue-500/10 border-blue-500/20 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20'
                                    }`}
                                >
                                    {botToggling ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Bot className="h-4 w-4" />
                                    )}
                                </button>
                            </div>

                            {/* Assumir Ticket Button */}
                            {selected.status === 'open' && !selected.assigned_staff && !isGroup && (
                                <div className="relative group">
                                    <button 
                                        onClick={handleAssignTicket}
                                        className="h-8 px-2 md:px-3 rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white hover:shadow-indigo-500/20 hover:shadow-md transition-all duration-300 font-semibold text-xs flex items-center gap-1.5 border border-indigo-400/20 shadow-sm"
                                    >
                                        <UserCheck className="h-3.5 w-3.5" />
                                        <span className="hidden md:inline">Assumir</span>
                                    </button>
                                </div>
                            )}

                            {/* Retornar aos Pendentes */}
                            {selected.status !== 'FINALIZADO' && handleReturnToPending && (
                                <button
                                    onClick={handleReturnToPending}
                                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-amber-600 hover:border-amber-500/30 transition-all duration-300 shadow-sm"
                                    title="Retornar para fila de pendentes"
                                >
                                    <ArrowRightLeft className="h-4 w-4" />
                                </button>
                            )}

                            {/* Transfer Button — desktop only */}
                            {selected.status !== 'FINALIZADO' && !isGroup && (
                                <div className="relative group hidden md:block">
                                    <button 
                                        onClick={() => setTransferModalOpen(true)}
                                        className="h-8 px-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-600 hover:border-blue-500/30 transition-all duration-300 font-semibold text-xs flex items-center gap-1.5 shadow-sm"
                                    >
                                        <ArrowRightLeft className="h-3.5 w-3.5" />
                                    </button>
                                    <div className="absolute top-full right-0 mt-2 hidden group-hover:block bg-slate-900/90 text-white text-[10px] font-medium px-2.5 py-1 rounded shadow-lg whitespace-nowrap z-50 pointer-events-none border border-slate-800 animate-message">
                                        Transferir Atendimento
                                    </div>
                                </div>
                            )}

                            {/* Finalize/Close Conversation Button */}
                            {selected.status !== 'FINALIZADO' && (
                                <button 
                                    onClick={handleCloseConversation}
                                    disabled={resolving}
                                    className="h-8 px-2 md:px-3 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white hover:shadow-emerald-500/20 hover:shadow-md transition-all duration-300 font-semibold text-xs flex items-center gap-1.5 border border-emerald-400/20 shadow-sm"
                                    title="Finalizar atendimento"
                                >
                                    {resolving ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                        <Check className="h-3.5 w-3.5" />
                                    )}
                                </button>
                            )}

                            {/* Ver Detalhes do Contato ou Grupo — desktop only */}
                            <div className="relative group hidden md:block">
                                <button 
                                    onClick={() => {
                                        if (selected) {
                                            if (isGroup) {
                                                handleOpenGroupSidebar(selected);
                                            } else {
                                                const rawPhone = getConversationPhone(selected);
                                                handleOpenContactSidebar({
                                                    id: selected.id,
                                                    name: selected.contact_name || selected.contactName || 'Sem nome',
                                                    phone: rawPhone,
                                                    profilePicture: selected.profile_picture || selected.profilePicture,
                                                    nomeExibicao: selected.contact_name || selected.contactName || rawPhone,
                                                    phoneFormatted: normalizePhoneNumber(rawPhone),
                                                    lastInteraction: getConversationTimestamp(selected),
                                                    ticketNumber: selected.ticket_number || selected.ticketNumber,
                                                    ticketStatus: selected.status || 'open',
                                                    attendant: selected.user_name || selected.userName || 'Nao atribuido'
                                                });
                                            }
                                        }
                                    }}
                                    className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                                >
                                    {selected.is_group || selected.isGroup ? (
                                        <Users className="h-4 w-4" />
                                    ) : (
                                        <User className="h-4 w-4" />
                                    )}
                                </button>
                                <div className="absolute top-full right-0 mt-2 hidden group-hover:block bg-slate-900/90 text-white text-[10px] font-medium px-2.5 py-1 rounded shadow-lg whitespace-nowrap z-50 pointer-events-none border border-slate-800 animate-message">
                                    {selected.is_group || selected.isGroup ? 'Ver configurações do grupo' : 'Ver detalhes do contato'}
                                </div>
                            </div>

                            {/* Botão Sair do Chat — desktop only */}
                            {handleDeselectConversation && (
                                <button
                                    onClick={handleDeselectConversation}
                                    className="hidden md:flex p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 transition-colors"
                                    title="Sair do chat (Esc)"
                                >
                                    <LogOut className="h-4 w-4" />
                                </button>
                            )}

                            {/* Menu 3 pontinhos — Tag + Apagar chat + opções mobile */}
                            <div className="relative" ref={moreMenuRef}>
                                <button
                                    onClick={() => setMoreMenuOpen(v => !v)}
                                    className={`p-2 rounded-xl transition-colors ${
                                        moreMenuOpen
                                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                                            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                                    }`}
                                >
                                    <MoreVertical className="h-4 w-4" />
                                </button>

                                {moreMenuOpen && (
                                    <div className="absolute right-0 top-full mt-2 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50 py-1 animate-in fade-in zoom-in-95 duration-150">
                                        {/* Tag */}
                                        {selected.status !== 'FINALIZADO' && (
                                            <button
                                                onClick={() => { setTagModalOpen(true); setMoreMenuOpen(false); }}
                                                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
                                            >
                                                <Tags className="h-4 w-4 text-slate-400" />
                                                Adicionar Tag
                                            </button>
                                        )}

                                        {/* Mobile: Transferir */}
                                        {selected.status !== 'FINALIZADO' && !isGroup && (
                                            <button
                                                onClick={() => { setTransferModalOpen(true); setMoreMenuOpen(false); }}
                                                className="w-full md:hidden flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
                                            >
                                                <ArrowRightLeft className="h-4 w-4 text-slate-400" />
                                                Transferir
                                            </button>
                                        )}

                                        {/* Mobile: Ver contato */}
                                        <button
                                            onClick={() => {
                                                setMoreMenuOpen(false);
                                                if (isGroup) {
                                                    handleOpenGroupSidebar(selected);
                                                } else {
                                                    const rawPhone = getConversationPhone(selected);
                                                    handleOpenContactSidebar({
                                                        id: selected.id,
                                                        name: selected.contact_name || selected.contactName || 'Sem nome',
                                                        phone: rawPhone,
                                                        profilePicture: selected.profile_picture || selected.profilePicture,
                                                        nomeExibicao: selected.contact_name || selected.contactName || rawPhone,
                                                        phoneFormatted: normalizePhoneNumber(rawPhone),
                                                        lastInteraction: getConversationTimestamp(selected),
                                                        ticketNumber: selected.ticket_number || selected.ticketNumber,
                                                        ticketStatus: selected.status || 'open',
                                                        attendant: selected.user_name || selected.userName || 'Nao atribuido'
                                                    });
                                                }
                                            }}
                                            className="w-full md:hidden flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
                                        >
                                            {isGroup ? <Users className="h-4 w-4 text-slate-400" /> : <User className="h-4 w-4 text-slate-400" />}
                                            {isGroup ? 'Ver grupo' : 'Ver contato'}
                                        </button>

                                        {/* Mobile: Sair do chat */}
                                        {handleDeselectConversation && (
                                            <button
                                                onClick={() => { setMoreMenuOpen(false); handleDeselectConversation(); }}
                                                className="w-full md:hidden flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
                                            >
                                                <LogOut className="h-4 w-4 text-slate-400" />
                                                Sair do chat
                                            </button>
                                        )}

                                        {/* Apagar histórico */}
                                        {handleClearChat && (
                                            <>
                                                <div className="mx-3 my-1 border-t border-slate-200 dark:border-slate-800" />
                                                <button
                                                    onClick={() => { setMoreMenuOpen(false); handleClearChat(); }}
                                                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors text-left"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                    Apagar histórico
                                                </button>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

        </>
    );
}
