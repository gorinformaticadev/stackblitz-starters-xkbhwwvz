import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useUiStore } from '../stores/ui.store';
import { useConversationStore } from '../stores/conversation.store';
import api from '@/lib/api';
import { Search, Loader2, Forward } from 'lucide-react';

export function ForwardMessageModal() {
    const { forwardModalOpen, setForwardModalOpen, messageToForward, setMessageToForward } = useUiStore();
    const conversations = useConversationStore(s => s.conversations);
    const [search, setSearch] = useState('');
    const [forwardingIds, setForwardingIds] = useState<Record<string, boolean>>({});

    const handleClose = () => {
        setForwardModalOpen(false);
        setMessageToForward(null);
        setSearch('');
    };

    const handleForward = async (conversation: any) => {
        if (!messageToForward) return;
        
        setForwardingIds(prev => ({ ...prev, [conversation.id]: true }));
        try {
            await api.post(`/whatsapp/tickets/${conversation.id}/messages`, {
                content: '',
                options: {
                    forward: messageToForward
                }
            });
            // Show a simple success toast or just change button state temporarily
            setTimeout(() => {
                setForwardingIds(prev => ({ ...prev, [conversation.id]: false }));
            }, 1500);
        } catch (err) {
            console.error('Erro ao encaminhar', err);
            setForwardingIds(prev => ({ ...prev, [conversation.id]: false }));
            alert('Erro ao encaminhar a mensagem.');
        }
    };

    const filtered = conversations.filter(c => 
        (c.contact_name || '').toLowerCase().includes(search.toLowerCase()) || 
        (c.contact_phone || '').includes(search)
    );

    return (
        <Dialog open={forwardModalOpen} onOpenChange={handleClose}>
            <DialogContent className="sm:max-w-[450px] p-0 overflow-hidden bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl">
                <DialogHeader className="p-4 border-b border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-900/20">
                    <DialogTitle className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
                        <Forward className="h-5 w-5 text-emerald-500" />
                        Encaminhar Mensagem
                    </DialogTitle>
                </DialogHeader>

                <div className="p-4">
                    <div className="relative mb-4">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Buscar contatos..."
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            className="w-full pl-9 pr-4 py-2 bg-slate-100 dark:bg-slate-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none text-slate-800 dark:text-slate-200"
                        />
                    </div>

                    <div className="max-h-[300px] overflow-y-auto pr-2 custom-scrollbar space-y-1">
                        {filtered.length === 0 ? (
                            <div className="text-center py-6 text-slate-500 dark:text-slate-400 text-sm">
                                Nenhum contato encontrado.
                            </div>
                        ) : (
                            filtered.map(conv => (
                                <div key={conv.id} className="flex items-center justify-between p-2 hover:bg-slate-50 dark:hover:bg-slate-900/50 rounded-lg transition-colors group">
                                    <div className="flex flex-col">
                                        <span className="font-semibold text-sm text-slate-800 dark:text-slate-200">
                                            {conv.contact_name || conv.contact_phone}
                                        </span>
                                        <span className="text-xs text-slate-500 dark:text-slate-400">
                                            {conv.contact_phone}
                                        </span>
                                    </div>
                                    
                                    <button
                                        onClick={() => handleForward(conv)}
                                        disabled={forwardingIds[conv.id]}
                                        className="h-8 px-3 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-400 dark:hover:bg-emerald-500/20 text-xs font-medium transition-colors flex items-center justify-center min-w-[90px]"
                                    >
                                        {forwardingIds[conv.id] ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                            'Enviar'
                                        )}
                                    </button>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
