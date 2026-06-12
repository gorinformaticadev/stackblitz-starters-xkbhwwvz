import React, { useState, useEffect } from 'react';
import { X, Users, UserMinus, ShieldAlert, ShieldCheck, LogOut, Edit2, Check, Plus, Loader2, Info } from 'lucide-react';
import api from '@/lib/api';

interface GroupSettingsDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    conversation: any;
}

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

const getMediaUrl = (url: string) => {
    if (!url) return '';
    if (url.startsWith('http')) return url;
    return 'http://localhost:4000' + url;
};

export function GroupSettingsDrawer({ isOpen, onClose, conversation }: GroupSettingsDrawerProps) {
    const [metadata, setMetadata] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [actionLoading, setActionLoading] = useState<string | null>(null);
    
    // Inline edits state
    const [isEditingSubject, setIsEditingSubject] = useState(false);
    const [newSubject, setNewSubject] = useState('');
    const [isEditingDesc, setIsEditingDesc] = useState(false);
    const [newDesc, setNewDesc] = useState('');
    
    // Add participant input state
    const [newParticipantPhone, setNewParticipantPhone] = useState('');
    const [errorMsg, setErrorMsg] = useState('');

    const conversationId = conversation?.conversation_id || conversation?.id;

    const fetchMetadata = async () => {
        if (!conversationId) return;
        try {
            setLoading(true);
            setErrorMsg('');
            const res = await api.get(`/whatsapp/groups/${conversationId}/metadata`);
            setMetadata(res.data);
            setNewSubject(res.data.subject || '');
            setNewDesc(res.data.desc || res.data.description || '');
        } catch (err: any) {
            console.error('Erro ao buscar metadados do grupo:', err);
            setErrorMsg(err.response?.data?.message || 'Falha ao buscar metadados do grupo.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (isOpen && conversationId) {
            fetchMetadata();
        } else {
            setMetadata(null);
            setIsEditingSubject(false);
            setIsEditingDesc(false);
            setNewParticipantPhone('');
            setErrorMsg('');
        }
    }, [isOpen, conversationId]);

    if (!isOpen) return null;

    const handleUpdateSetting = async (setting: 'subject' | 'description' | 'announce' | 'restrict' | 'leave', value: any) => {
        setActionLoading(setting);
        setErrorMsg('');
        try {
            await api.post(`/whatsapp/groups/${conversationId}/settings`, {
                setting,
                value
            });
            if (setting === 'subject') setIsEditingSubject(false);
            if (setting === 'description') setIsEditingDesc(false);
            if (setting === 'leave') {
                alert('Você saiu do grupo com sucesso.');
                onClose();
                return;
            }
            await fetchMetadata();
        } catch (err: any) {
            console.error(`Erro ao atualizar configuracao ${setting}:`, err);
            setErrorMsg(err.response?.data?.message || `Falha ao atualizar configuração ${setting}.`);
        } finally {
            setActionLoading(null);
        }
    };

    const handleParticipantAction = async (action: 'add' | 'remove' | 'promote' | 'demote', jid: string) => {
        setActionLoading(`${action}-${jid}`);
        setErrorMsg('');
        try {
            // Se for add, o backend formata o número automaticamente se não tiver @s.whatsapp.net
            await api.post(`/whatsapp/groups/${conversationId}/participants`, {
                action,
                participants: [jid]
            });
            if (action === 'add') {
                setNewParticipantPhone('');
            }
            await fetchMetadata();
        } catch (err: any) {
            console.error(`Erro ao realizar acao de participante (${action}):`, err);
            setErrorMsg(err.response?.data?.message || `Falha ao executar ação de participante.`);
        } finally {
            setActionLoading(null);
        }
    };

    const handleAddParticipantSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const phone = newParticipantPhone.trim().replace(/\D/g, '');
        if (!phone) return;
        handleParticipantAction('add', phone);
    };

    return (
        <>
            {/* Overlay */}
            <div
                className="fixed inset-0 bg-black/45 z-[999] backdrop-blur-sm"
                onClick={onClose}
                style={{ animation: 'fadeIn 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
            />

            {/* Drawer */}
            <div
                className="fixed right-0 top-0 h-full w-[450px] max-w-full bg-white dark:bg-slate-950 shadow-2xl z-[1000] flex flex-col border-l border-slate-200/80 dark:border-slate-800/80"
                style={{ animation: 'slideInRight 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
            >
                {/* Header */}
                <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/20">
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            <Users className="h-5 w-5" />
                        </div>
                        <div>
                            <h2 className="text-base font-bold text-slate-855 dark:text-white">Configurações do Grupo</h2>
                            <p className="text-xs text-slate-400 font-medium">Gerenciar membros e regras</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl transition-all duration-200"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-premium">
                    
                    {/* Error Banner */}
                    {errorMsg && (
                        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/50 flex items-start gap-2.5 text-xs text-rose-600 dark:text-rose-400">
                            <Info className="h-4 w-4 mt-0.5 flex-shrink-0" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    {loading ? (
                        <div className="flex flex-col items-center justify-center py-16 gap-3">
                            <Loader2 className="h-8 w-8 text-emerald-500 animate-spin" />
                            <p className="text-xs text-slate-400 font-medium">Carregando metadados do grupo...</p>
                        </div>
                    ) : metadata ? (
                        <>
                            {/* Profile Info Section */}
                            <div className="flex flex-col items-center text-center pb-4 border-b border-slate-100 dark:border-slate-800/60">
                                <div className="h-24 w-24 rounded-3xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center border-2 border-slate-200/80 dark:border-slate-700 overflow-hidden shadow-md font-bold text-slate-400 text-3xl mb-4">
                                    {conversation?.profile_picture || conversation?.profilePicture ? (
                                        <img 
                                            src={getMediaUrl(conversation.profile_picture || conversation.profilePicture)} 
                                            className="h-full w-full object-cover" 
                                            alt=""
                                        />
                                    ) : (
                                        metadata.subject?.charAt(0).toUpperCase() || 'G'
                                    )}
                                </div>

                                {/* Subject Editing */}
                                <div className="w-full px-4 mb-2">
                                    {isEditingSubject ? (
                                        <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-500 transition-all duration-200">
                                            <input
                                                type="text"
                                                value={newSubject}
                                                onChange={(e) => setNewSubject(e.target.value)}
                                                className="w-full bg-transparent border-none text-sm font-semibold text-slate-800 dark:text-slate-100 focus:outline-none"
                                                autoFocus
                                            />
                                            <button
                                                onClick={() => handleUpdateSetting('subject', newSubject)}
                                                disabled={actionLoading === 'subject' || !newSubject.trim()}
                                                className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded text-emerald-600 dark:text-emerald-400 disabled:opacity-50"
                                            >
                                                {actionLoading === 'subject' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                                            </button>
                                            <button
                                                onClick={() => {
                                                    setIsEditingSubject(false);
                                                    setNewSubject(metadata.subject || '');
                                                }}
                                                className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                                            >
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="flex items-center justify-center gap-2 group">
                                            <h3 className="text-lg font-bold text-slate-800 dark:text-white truncate">
                                                {metadata.subject}
                                            </h3>
                                            <button
                                                onClick={() => setIsEditingSubject(true)}
                                                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 opacity-0 group-hover:opacity-100 transition-all duration-200"
                                                title="Editar nome"
                                            >
                                                <Edit2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* Description Editing */}
                                <div className="w-full px-4">
                                    {isEditingDesc ? (
                                        <div className="flex flex-col gap-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 transition-all duration-200">
                                            <textarea
                                                value={newDesc}
                                                onChange={(e) => setNewDesc(e.target.value)}
                                                className="w-full min-h-[60px] bg-transparent border-none text-xs text-slate-600 dark:text-slate-300 focus:outline-none resize-none"
                                                placeholder="Adicione uma descrição..."
                                                autoFocus
                                            />
                                            <div className="flex justify-end gap-1.5">
                                                <button
                                                    onClick={() => handleUpdateSetting('description', newDesc)}
                                                    disabled={actionLoading === 'description'}
                                                    className="px-2 py-1 text-[11px] font-semibold bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 transition-colors flex items-center gap-1 disabled:opacity-50"
                                                >
                                                    {actionLoading === 'description' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                                                    Salvar
                                                </button>
                                                <button
                                                    onClick={() => {
                                                        setIsEditingDesc(false);
                                                        setNewDesc(metadata.desc || metadata.description || '');
                                                    }}
                                                    className="px-2 py-1 text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                                                >
                                                    Cancelar
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex items-start justify-center gap-1.5 group max-w-full">
                                            <p className="text-xs text-slate-400 dark:text-slate-500 font-medium break-all line-clamp-3">
                                                {metadata.desc || metadata.description || 'Sem descrição cadastrada'}
                                            </p>
                                            <button
                                                onClick={() => setIsEditingDesc(true)}
                                                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 opacity-0 group-hover:opacity-100 transition-all duration-200 flex-shrink-0"
                                                title="Editar descrição"
                                            >
                                                <Edit2 className="h-3 w-3" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Group Settings / Permissions */}
                            <div className="space-y-4 pb-5 border-b border-slate-100 dark:border-slate-800/60">
                                <h4 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Regras do Grupo</h4>
                                
                                <div className="space-y-3.5">
                                    {/* Restrict setting (Edit metadata) */}
                                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50/50 dark:bg-slate-900/10 border border-slate-100 dark:border-slate-900/40">
                                        <div className="pr-4">
                                            <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Editar dados do grupo</p>
                                            <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Controla quem pode alterar o assunto, ícone ou descrição.</p>
                                        </div>
                                        <label className="relative inline-flex items-center cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(metadata.restrict)}
                                                disabled={actionLoading === 'restrict'}
                                                onChange={(e) => handleUpdateSetting('restrict', e.target.checked)}
                                                className="sr-only peer"
                                            />
                                            <div className="w-9 h-5 bg-slate-200 dark:bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                                        </label>
                                    </div>

                                    {/* Announce setting (Send messages) */}
                                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50/50 dark:bg-slate-900/10 border border-slate-100 dark:border-slate-900/40">
                                        <div className="pr-4">
                                            <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Restringir Envio de Mensagens</p>
                                            <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Se ativo, apenas administradores podem enviar mensagens.</p>
                                        </div>
                                        <label className="relative inline-flex items-center cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(metadata.announce)}
                                                disabled={actionLoading === 'announce'}
                                                onChange={(e) => handleUpdateSetting('announce', e.target.checked)}
                                                className="sr-only peer"
                                            />
                                            <div className="w-9 h-5 bg-slate-200 dark:bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                                        </label>
                                    </div>
                                </div>
                            </div>

                            {/* Participants Section */}
                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                                        Membros ({metadata.participants?.length || 0})
                                    </h4>
                                </div>

                                {/* Add Member Form */}
                                <form onSubmit={handleAddParticipantSubmit} className="flex gap-2">
                                    <input
                                        type="text"
                                        placeholder="Ex: 5511999999999"
                                        value={newParticipantPhone}
                                        onChange={(e) => setNewParticipantPhone(e.target.value)}
                                        className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none text-slate-800 dark:text-slate-100"
                                    />
                                    <button
                                        type="submit"
                                        disabled={actionLoading?.startsWith('add-') || !newParticipantPhone.trim()}
                                        className="h-8 px-3.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white rounded-xl font-semibold text-xs transition-all duration-200 flex items-center gap-1 shadow-sm disabled:opacity-50"
                                    >
                                        {actionLoading?.startsWith('add-') ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                            <Plus className="h-3.5 w-3.5" />
                                        )}
                                        Adicionar
                                    </button>
                                </form>

                                {/* Members List */}
                                <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                                    {metadata.participants?.map((participant: any) => {
                                        const phoneRaw = participant.id.split('@')[0];
                                        const isAdmin = participant.admin === 'admin' || participant.admin === 'superadmin';
                                        const isSuper = participant.admin === 'superadmin';
                                        
                                        return (
                                            <div 
                                                key={participant.id}
                                                className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-900 border border-transparent hover:border-slate-100 dark:hover:border-slate-800/40 transition-all duration-200 group/item"
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-slate-500 font-bold text-xs">
                                                        {phoneRaw.slice(-2)}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                                                            {normalizePhoneNumber(phoneRaw)}
                                                        </p>
                                                        <p className="text-[10px] text-slate-400 truncate">
                                                            {participant.id}
                                                        </p>
                                                    </div>
                                                </div>

                                                {/* Actions */}
                                                <div className="flex items-center gap-1">
                                                    {isAdmin ? (
                                                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/30 text-[9px] font-bold text-emerald-600 dark:text-emerald-400 border border-emerald-100/50 dark:border-emerald-900/30">
                                                            <ShieldCheck className="h-2.5 w-2.5" />
                                                            {isSuper ? 'Dono' : 'Admin'}
                                                        </span>
                                                    ) : null}

                                                    {/* Quick actions popover/menu or buttons on hover */}
                                                    <div className="flex items-center opacity-0 group-hover/item:opacity-100 transition-opacity duration-200 ml-2">
                                                        {actionLoading === `promote-${participant.id}` || 
                                                         actionLoading === `demote-${participant.id}` || 
                                                         actionLoading === `remove-${participant.id}` ? (
                                                            <Loader2 className="h-3.5 w-3.5 text-slate-400 animate-spin" />
                                                        ) : (
                                                            <>
                                                                {/* Promote/Demote */}
                                                                {isAdmin ? (
                                                                    !isSuper && (
                                                                        <button
                                                                            onClick={() => handleParticipantAction('demote', participant.id)}
                                                                            className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-yellow-600 dark:text-yellow-400 rounded-lg"
                                                                            title="Remover Admin"
                                                                        >
                                                                            <ShieldAlert className="h-3.5 w-3.5" />
                                                                        </button>
                                                                    )
                                                                ) : (
                                                                    <button
                                                                        onClick={() => handleParticipantAction('promote', participant.id)}
                                                                        className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-emerald-600 dark:text-emerald-400 rounded-lg"
                                                                        title="Promover a Admin"
                                                                    >
                                                                        <ShieldCheck className="h-3.5 w-3.5" />
                                                                    </button>
                                                                )}

                                                                {/* Remove */}
                                                                {!isSuper && (
                                                                    <button
                                                                        onClick={() => handleParticipantAction('remove', participant.id)}
                                                                        className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-rose-600 dark:text-rose-400 rounded-lg"
                                                                        title="Remover do Grupo"
                                                                    >
                                                                        <UserMinus className="h-3.5 w-3.5" />
                                                                    </button>
                                                                )}
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Danger Zone */}
                            <div className="pt-4 pb-2">
                                <button
                                    onClick={() => {
                                        if (window.confirm('Tem certeza de que deseja sair do grupo?')) {
                                            handleUpdateSetting('leave', null);
                                        }
                                    }}
                                    disabled={actionLoading === 'leave'}
                                    className="w-full px-4 py-2 bg-rose-50 dark:bg-rose-950/10 hover:bg-rose-100 dark:hover:bg-rose-900/20 text-rose-600 dark:text-rose-400 border border-rose-100 dark:border-rose-900/30 rounded-xl text-xs font-bold transition-all duration-200 flex items-center justify-center gap-2"
                                >
                                    {actionLoading === 'leave' ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <LogOut className="h-3.5 w-3.5" />
                                    )}
                                    Sair do Grupo
                                </button>
                            </div>
                        </>
                    ) : (
                        <div className="flex flex-col items-center justify-center py-16 text-slate-400 dark:text-slate-600">
                            <Info className="h-8 w-8 mb-2" />
                            <p className="text-xs font-medium">Não foi possível carregar os dados deste grupo.</p>
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}
