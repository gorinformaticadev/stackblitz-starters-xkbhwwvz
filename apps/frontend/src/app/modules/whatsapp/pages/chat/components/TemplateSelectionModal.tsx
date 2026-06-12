import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useUiStore } from '../stores/ui.store';
import { Search, MessageSquare, Loader2, Send } from 'lucide-react';
import { Input } from '@/components/ui/input';
import api from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';
import { useConversationStore } from '../stores/conversation.store';

export function TemplateSelectionModal() {
    const { templateModalOpen, setTemplateModalOpen } = useUiStore();
    const { selectedConversation } = useConversationStore();
    const { toast } = useToast();
    
    const [templates, setTemplates] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState('');
    const [sending, setSending] = useState<string | null>(null);

    useEffect(() => {
        if (templateModalOpen) {
            loadTemplates();
        }
    }, [templateModalOpen]);

    const loadTemplates = async () => {
        setLoading(true);
        try {
            const res = await api.get('/whatsapp/templates');
            setTemplates(Array.isArray(res.data) ? res.data : []);
        } catch (err) {
            toast({ title: 'Erro ao carregar templates', variant: 'destructive' });
        } finally {
            setLoading(false);
        }
    };

    const handleSendTemplate = async (template: any) => {
        if (!selectedConversation) return;
        setSending(template.id);
        
        try {
            await api.post(`/whatsapp/tickets/${selectedConversation.id}/messages`, {
                content: template.bodyContent,
                options: {
                    templateId: template.id
                }
            });
            toast({ title: 'Template enviado!' });
            setTemplateModalOpen(false);
        } catch (err) {
            toast({ title: 'Erro ao enviar template', variant: 'destructive' });
        } finally {
            setSending(null);
        }
    };

    const filtered = templates.filter(t => t.name.toLowerCase().includes(search.toLowerCase()) || (t.bodyContent && t.bodyContent.toLowerCase().includes(search.toLowerCase())));

    return (
        <Dialog open={templateModalOpen} onOpenChange={setTemplateModalOpen}>
            <DialogContent className="max-w-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl">
                <DialogHeader>
                    <DialogTitle>Enviar Template</DialogTitle>
                </DialogHeader>

                <div className="py-2 space-y-4">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input 
                            value={search} 
                            onChange={e => setSearch(e.target.value)} 
                            placeholder="Buscar template..." 
                            className="pl-9 bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800" 
                        />
                    </div>

                    <div className="max-h-[400px] overflow-y-auto space-y-2 custom-scrollbar pr-2">
                        {loading ? (
                            <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
                        ) : filtered.length === 0 ? (
                            <div className="text-center py-8 text-sm text-slate-500">Nenhum template encontrado.</div>
                        ) : (
                            filtered.map(t => (
                                <div key={t.id} className="p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:border-emerald-500/50 transition-colors group">
                                    <div className="flex justify-between items-start mb-2">
                                        <div className="flex items-center gap-2">
                                            <MessageSquare className="h-4 w-4 text-emerald-500" />
                                            <span className="font-semibold text-sm">{t.name}</span>
                                            {t.buttonsType === 'interactive' && (
                                                <span className="text-[10px] px-1.5 py-0.5 bg-emerald-100 text-emerald-700 rounded-full font-medium">Interativo</span>
                                            )}
                                        </div>
                                        <Button 
                                            size="sm" 
                                            variant="outline"
                                            className="h-8 gap-1 opacity-0 group-hover:opacity-100 transition-opacity bg-white hover:bg-emerald-50 text-emerald-600 hover:text-emerald-700 hover:border-emerald-200"
                                            disabled={sending === t.id}
                                            onClick={() => handleSendTemplate(t)}
                                        >
                                            {sending === t.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                                            Enviar
                                        </Button>
                                    </div>
                                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{t.bodyContent}</p>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="ghost" onClick={() => setTemplateModalOpen(false)}>Cancelar</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
