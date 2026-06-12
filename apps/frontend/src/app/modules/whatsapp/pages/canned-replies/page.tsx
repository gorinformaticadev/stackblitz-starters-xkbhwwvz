'use client';

import React, { useState, useEffect } from 'react';
import { Plus, Search, Zap, Trash2, Pencil, Copy, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import api from '@/lib/api';

interface CannedReply { id: string; shortcut?: string; title: string; content: string; usageCount: number; }

export default function CannedRepliesPage() {
    const [replies, setReplies] = useState<CannedReply[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingReply, setEditingReply] = useState<CannedReply | null>(null);
    const [formData, setFormData] = useState({ shortcut: '', title: '', content: '' });
    const [submitting, setSubmitting] = useState(false);
    const { toast } = useToast();

    const load = async () => {
        try {
            const res = await api.get('/whatsapp/canned-replies');
            setReplies(Array.isArray(res.data) ? res.data : []);
        } catch { toast({ title: 'Erro ao carregar respostas', variant: 'destructive' }); }
        finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    const handleOpenModal = (reply?: CannedReply) => {
        if (reply) {
            setEditingReply(reply);
            setFormData({ shortcut: reply.shortcut || '', title: reply.title || '', content: reply.content || '' });
        } else {
            setEditingReply(null);
            setFormData({ shortcut: '', title: '', content: '' });
        }
        setIsModalOpen(true);
    };

    const handleSave = async () => {
        if (!formData.shortcut || !formData.content) {
            toast({ title: 'Preencha o atalho e conteúdo', variant: 'destructive' });
            return;
        }
        setSubmitting(true);
        try {
            if (editingReply) {
                await api.patch(`/whatsapp/canned-replies/${editingReply.id}`, formData);
                toast({ title: 'Atualizado com sucesso!' });
            } else {
                await api.post('/whatsapp/canned-replies', formData);
                toast({ title: 'Criado com sucesso!' });
            }
            setIsModalOpen(false);
            load();
        } catch (err) {
            toast({ title: 'Erro ao salvar', variant: 'destructive' });
        } finally {
            setSubmitting(false);
        }
    };

    const remove = async (id: string) => {
        if (!confirm('Excluir resposta rápida?')) return;
        await api.delete(`/whatsapp/canned-replies/${id}`).catch(() => null);
        load();
    };

    const copy = (content: string) => {
        navigator.clipboard.writeText(content);
        toast({ title: 'Copiado!' });
    };

    const filtered = replies.filter(r =>
        (r.shortcut || '').toLowerCase().includes(search.toLowerCase()) ||
        r.content.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            <div className="flex items-end justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-skin-text">Respostas Rápidas</h1>
                    <p className="text-skin-text-muted text-sm mt-1">Atalhos para agilizar o atendimento.</p>
                </div>
                <Button size="sm" onClick={() => handleOpenModal()}><Plus className="h-4 w-4 mr-1.5" /> Nova Resposta</Button>
            </div>

            <div className="relative w-full max-w-sm">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-skin-text-muted" />
                <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar atalho ou conteúdo..." className="pl-8" />
            </div>

            <Card className="border-skin-border overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b border-skin-border bg-skin-surface-hover">
                            <tr>
                                {['Atalho', 'Conteúdo', 'Uso', ''].map(h => (
                                    <th key={h} className="px-4 py-3 text-xs font-semibold text-skin-text-muted uppercase tracking-wide">{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-skin-border/50">
                            {loading ? (
                                <tr><td colSpan={4} className="px-4 py-12 text-center"><Loader2 className="h-6 w-6 animate-spin text-skin-text-muted mx-auto" /></td></tr>
                            ) : filtered.length === 0 ? (
                                <tr><td colSpan={4} className="px-4 py-12 text-center text-skin-text-muted opacity-40">
                                    <Zap className="h-10 w-10 mx-auto mb-2" /><p className="text-xs">Nenhuma resposta rápida</p>
                                </td></tr>
                            ) : filtered.map(r => (
                                <tr key={r.id} className="hover:bg-skin-surface-hover/50 transition-colors group">
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-2">
                                            <div className="h-7 w-7 rounded-lg bg-primary/10 flex items-center justify-center">
                                                <Zap className="h-3.5 w-3.5 text-primary" />
                                            </div>
                                            <span className="font-mono font-semibold text-primary text-sm">/{r.shortcut || r.title}</span>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3 max-w-md">
                                        <p className="text-skin-text-muted text-xs line-clamp-2">{r.content}</p>
                                    </td>
                                    <td className="px-4 py-3 text-center">
                                        <span className="text-sm font-semibold text-skin-text">{r.usageCount || 0}</span>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => copy(r.content)}><Copy className="h-3.5 w-3.5" /></Button>
                                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleOpenModal(r)}><Pencil className="h-3.5 w-3.5" /></Button>
                                            <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500 hover:text-red-600" onClick={() => remove(r.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>

            <div className="flex items-center gap-4 p-4 rounded-xl bg-primary/5 border border-primary/10">
                <div className="h-10 w-10 rounded-xl bg-primary flex items-center justify-center text-white flex-shrink-0">
                    <Zap className="h-5 w-5" />
                </div>
                <p className="text-sm text-skin-text-muted">
                    Use <span className="font-mono font-semibold text-primary">/</span> seguido do atalho no chat para inserir respostas rápidas.
                </p>
            </div>

            {/* Modal de Criação/Edição */}
            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent className="sm:max-w-[500px]">
                    <DialogHeader>
                        <DialogTitle>{editingReply ? 'Editar Resposta' : 'Nova Resposta'}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Atalho (sem a barra)</label>
                            <Input 
                                placeholder="ex: bomdia" 
                                value={formData.shortcut} 
                                onChange={e => setFormData({ ...formData, shortcut: e.target.value })} 
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Título (Opcional)</label>
                            <Input 
                                placeholder="ex: Saudação de Bom Dia" 
                                value={formData.title} 
                                onChange={e => setFormData({ ...formData, title: e.target.value })} 
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Conteúdo da Mensagem</label>
                            <textarea
                                className="w-full flex min-h-[120px] rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                placeholder="Escreva a resposta completa aqui..."
                                value={formData.content}
                                onChange={e => setFormData({ ...formData, content: e.target.value })}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsModalOpen(false)}>Cancelar</Button>
                        <Button onClick={handleSave} disabled={submitting}>
                            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Salvar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
