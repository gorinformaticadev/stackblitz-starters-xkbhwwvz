'use client';

import React, { useState, useEffect } from 'react';
import { Plus, Search, MessageSquare, Pencil, Trash2, Globe, Clock, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import api from '@/lib/api';
import { TemplateBuilderModal } from './components/TemplateBuilderModal';

interface Template {
    id: string; name: string; category?: string; language?: string;
    bodyContent: string; isActive: boolean; createdAt: string;
    footerContent?: string; buttonsType?: string; buttonsData?: any;
}

export default function TemplatesPage() {
    const [templates, setTemplates] = useState<Template[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const { toast } = useToast();

    // Estado do modal
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);

    const load = async () => {
        try {
            const res = await api.get('/whatsapp/templates');
            setTemplates(Array.isArray(res.data) ? res.data : []);
        } catch { toast({ title: 'Erro ao carregar templates', variant: 'destructive' }); }
        finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    const remove = async (id: string) => {
        if (!confirm('Excluir template?')) return;
        await api.delete(`/whatsapp/templates/${id}`).catch(() => null);
        load();
    };

    const handleCreateNew = () => {
        setEditingTemplate(null);
        setIsModalOpen(true);
    };

    const handleEdit = (t: Template) => {
        setEditingTemplate(t);
        setIsModalOpen(true);
    };

    const filtered = templates.filter(t => t.name.toLowerCase().includes(search.toLowerCase()));

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            <div className="flex items-end justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-skin-text">Templates (HSM)</h1>
                    <p className="text-skin-text-muted text-sm mt-1">Modelos de mensagens pré-aprovados ou interativos.</p>
                </div>
                <Button size="sm" onClick={handleCreateNew}><Plus className="h-4 w-4 mr-1.5" /> Novo Template</Button>
            </div>

            <div className="relative w-full max-w-sm">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-skin-text-muted" />
                <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar template..." className="pl-8" />
            </div>

            {loading ? (
                <div className="flex items-center justify-center py-16"><Loader2 className="h-7 w-7 animate-spin text-skin-text-muted" /></div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filtered.map(t => (
                        <Card key={t.id} className="border-skin-border hover:shadow-md transition-shadow">
                            <CardHeader className="pb-3 border-b border-skin-border/50">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                                            <MessageSquare className="h-4 w-4 text-primary" />
                                        </div>
                                        <span className="text-xs font-medium text-skin-text-muted uppercase">{t.category || 'Geral'}</span>
                                    </div>
                                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${t.isActive ? 'bg-green-100 text-green-700' : 'bg-zinc-100 text-zinc-500'}`}>
                                        {t.buttonsType === 'interactive' ? 'Interativo' : 'Padrão'}
                                    </span>
                                </div>
                            </CardHeader>
                            <CardContent className="pt-3 space-y-3">
                                <div>
                                    <h3 className="font-semibold text-skin-text truncate">{t.name}</h3>
                                    <div className="flex items-center gap-3 mt-1 text-xs text-skin-text-muted">
                                        <span className="flex items-center gap-1"><Globe className="h-3 w-3" />{t.language || 'pt_BR'}</span>
                                        <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{new Date(t.createdAt).toLocaleDateString()}</span>
                                    </div>
                                </div>
                                <div className="bg-skin-surface-hover rounded-lg p-3 border border-skin-border/50">
                                    <p className="text-xs text-skin-text-muted line-clamp-3 leading-relaxed">{t.bodyContent || '—'}</p>
                                </div>
                                <div className="flex justify-end gap-1">
                                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleEdit(t)}><Pencil className="h-3.5 w-3.5" /></Button>
                                    <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500 hover:text-red-600" onClick={() => remove(t.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                                </div>
                            </CardContent>
                        </Card>
                    ))}

                    <button onClick={handleCreateNew} className="rounded-xl border-2 border-dashed border-skin-border hover:border-primary/50 transition-colors flex flex-col items-center justify-center p-8 gap-3 min-h-[200px] group">
                        <div className="h-10 w-10 rounded-xl bg-skin-surface-hover flex items-center justify-center group-hover:bg-primary group-hover:text-white transition-colors">
                            <Plus className="h-5 w-5" />
                        </div>
                        <p className="text-sm font-medium text-skin-text-muted group-hover:text-skin-text">Criar novo template</p>
                    </button>
                </div>
            )}

            {isModalOpen && (
                <TemplateBuilderModal 
                    open={isModalOpen} 
                    onClose={() => setIsModalOpen(false)} 
                    onSaved={() => load()} 
                    editingTemplate={editingTemplate} 
                />
            )}
        </div>
    );
}
