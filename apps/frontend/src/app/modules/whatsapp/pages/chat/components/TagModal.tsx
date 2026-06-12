import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useUiStore } from '../stores/ui.store';
import { useConversationStore } from '../stores/conversation.store';
import api from '@/lib/api';
import { Loader2, Tags } from 'lucide-react';

export function TagModal() {
    const { tagModalOpen, setTagModalOpen } = useUiStore();
    const selected = useConversationStore(s => s.selectedConversation);
    const [tags, setTags] = useState<any[]>([]);
    const [selectedTag, setSelectedTag] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (tagModalOpen) {
            api.get('/whatsapp/tags').then(res => setTags(res.data)).catch(console.error);
        }
    }, [tagModalOpen]);

    const handleClose = () => {
        setTagModalOpen(false);
        setSelectedTag('');
    };

    const handleAddTag = async () => {
        if (!selected || !selectedTag) return;
        setLoading(true);
        try {
            await api.post(`/whatsapp/tags/sync`, {
                ticketId: selected.id,
                tagIds: [selectedTag] // Depending on your backend, you may need to fetch current tags first and append
            });
            handleClose();
        } catch (err) {
            console.error('Erro ao adicionar tag', err);
            alert('Erro ao adicionar tag.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={tagModalOpen} onOpenChange={handleClose}>
            <DialogContent className="sm:max-w-[400px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
                        <Tags className="h-5 w-5 text-emerald-500" />
                        Adicionar Tag
                    </DialogTitle>
                </DialogHeader>

                <div className="py-4 space-y-4">
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Selecione uma Tag</label>
                        <select 
                            value={selectedTag}
                            onChange={e => setSelectedTag(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none text-slate-800 dark:text-slate-200"
                        >
                            <option value="">Selecione...</option>
                            {tags.map(t => (
                                <option key={t.id} value={t.id}>{t.name}</option>
                            ))}
                        </select>
                    </div>

                    <button
                        onClick={handleAddTag}
                        disabled={loading || !selectedTag}
                        className="w-full mt-2 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white rounded-xl font-medium shadow-sm transition-all flex items-center justify-center disabled:opacity-50"
                    >
                        {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Adicionar Tag'}
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
