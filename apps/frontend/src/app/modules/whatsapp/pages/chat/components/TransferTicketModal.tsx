import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useUiStore } from '../stores/ui.store';
import { useConversationStore } from '../stores/conversation.store';
import api from '@/lib/api';
import { Loader2, ArrowRightLeft } from 'lucide-react';

export function TransferTicketModal() {
    const { transferModalOpen, setTransferModalOpen } = useUiStore();
    const selected = useConversationStore(s => s.selectedConversation);
    const [queues, setQueues] = useState<any[]>([]);
    const [users, setUsers] = useState<any[]>([]);
    const [selectedQueue, setSelectedQueue] = useState('');
    const [selectedUser, setSelectedUser] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (transferModalOpen) {
            // Fetch queues and users for transfer
            api.get('/whatsapp/queues').then(res => setQueues(res.data)).catch(console.error);
            api.get('/users').then(res => setUsers(res.data)).catch(console.error);
        }
    }, [transferModalOpen]);

    const handleClose = () => {
        setTransferModalOpen(false);
        setSelectedQueue('');
        setSelectedUser('');
    };

    const handleTransfer = async () => {
        if (!selected || (!selectedQueue && !selectedUser)) return;
        setLoading(true);
        try {
            const res = await api.post(`/whatsapp/tickets/${selected.id}/assign`, {
                queueId: selectedQueue || undefined,
                userId: selectedUser || undefined
            });
            handleClose();
            // Update store manually
            if (res.data) {
                useConversationStore.getState().addOrUpdateConversation({ ...selected, ...res.data });
                useConversationStore.getState().setSelectedConversation({ ...selected, ...res.data });
            }
        } catch (err) {
            console.error('Erro ao transferir', err);
            alert('Erro ao transferir atendimento.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={transferModalOpen} onOpenChange={handleClose}>
            <DialogContent className="sm:max-w-[400px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
                        <ArrowRightLeft className="h-5 w-5 text-emerald-500" />
                        Transferir Atendimento
                    </DialogTitle>
                </DialogHeader>

                <div className="py-4 space-y-4">
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Fila (Setor)</label>
                        <select 
                            value={selectedQueue}
                            onChange={e => setSelectedQueue(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none text-slate-800 dark:text-slate-200"
                        >
                            <option value="">Selecione uma fila</option>
                            {queues.map(q => (
                                <option key={q.id} value={q.id}>{q.name}</option>
                            ))}
                        </select>
                    </div>

                    <div className="space-y-2">
                        <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Atendente Específico</label>
                        <select 
                            value={selectedUser}
                            onChange={e => setSelectedUser(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none text-slate-800 dark:text-slate-200"
                        >
                            <option value="">Qualquer atendente da fila</option>
                            {users.map(u => (
                                <option key={u.id} value={u.id}>{u.name}</option>
                            ))}
                        </select>
                    </div>

                    <button
                        onClick={handleTransfer}
                        disabled={loading || (!selectedQueue && !selectedUser)}
                        className="w-full mt-2 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white rounded-xl font-medium shadow-sm transition-all flex items-center justify-center disabled:opacity-50"
                    >
                        {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Confirmar Transferência'}
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
