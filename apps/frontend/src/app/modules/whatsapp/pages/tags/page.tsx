'use client';

import React, { useState, useEffect } from 'react';
import { Plus, Search, Tags, Trash2, Pencil, Copy, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import api from '@/lib/api';

interface Tag { id: string; name?: string; title: string; color: string; usageCount: number; }

export default function TagsPage() {
    const [replies, setReplies] = useState<Tag[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingReply, setEditingReply] = useState<Tag | null>(null);
    const [formData, setFormData] = useState({ name: '', title: '', color: '' });
    const [submitting, setSubmitting] = useState(false);
    const { toast } = useToast();

    const load = async () => {
        try {
            const res = await api.get('/whatsapp/tags');
            setReplies(Array.isArray(res.data) ? res.data : []);
        } catch { toast({ title: 'Erro ao carregar respostas', variant: 'destructive' }); }
        finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    const handleOpenModal = (reply?: Tag) => {
        if (reply) {
            setEditingReply(reply);
            setFormData({ name: reply.name || '', title: reply.title || '', color: reply.color || '' });
        } else {
            setEditingReply(null);
            setFormData({ name: '', title: '', color: '' });
        }
        setIsModalOpen(true);
    };

    const handleSave = async () => {
        if (!formData.name || !formData.color) {
            toast({ title: 'Preencha o atalho e conteúdo', variant: 'destructive' });
            return;
        }
        setSubmitting(true);
        try {
            if (editingReply) {
                await api.put(`/whatsapp/tags/${editingReply.id}`, formData);
                toast({ title: 'Atualizado com sucesso!' });
            } else {
                await api.post('/whatsapp/tags', formData);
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
        await api.delete(`/whatsapp/tags/${id}`).catch(() => null);
        load();
    };

    const copy = (color: string) => {
        navigator.clipboard.writeText(color);
        toast({ title: 'Copiado!' });
    };

    const filtered = replies.filter(r =>
        (r.name || '').toLowerCase().includes(search.toLowerCase()) ||
        r.color.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            <div className="flex items-end justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-skin-text">Tags</h1>
                    <p className="text-skin-text-muted text-sm mt-1">Gerencie as tags das conversas.</p>
                </div>
                <Button size="sm" onClick={() => handleOpenModal()}><Plus className="h-4 w-4 mr-1.5" /> Nova Tag</Button>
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
                                {['Nome', 'Cor', ''].map(h => (
                                    <th key={h} className="px-4 py-3 text-xs font-semibold text-skin-text-muted uppercase tracking-wide">{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-skin-border/50">
                            {loading ? (
                                <tr><td colSpan={3} className="px-4 py-12 text-center"><Loader2 className="h-6 w-6 animate-spin text-skin-text-muted mx-auto" /></td></tr>
                            ) : filtered.length === 0 ? (
                                <tr><td colSpan={3} className="px-4 py-12 text-center text-skin-text-muted opacity-40">
                                    <Tags className="h-10 w-10 mx-auto mb-2" /><p className="text-xs">Nenhuma tag cadastrada</p>
                                </td></tr>
                            ) : filtered.map(r => (
                                <tr key={r.id} className="hover:bg-skin-surface-hover/50 transition-colors group">
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-2">
                                            <div className="h-7 w-7 rounded-lg bg-primary/10 flex items-center justify-center">
                                                <Tags className="h-3.5 w-3.5 text-primary" />
                                            </div>
                                            <span className="font-semibold text-skin-text text-sm">{r.name}</span>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3 max-w-md">
                                        <div className="w-6 h-6 rounded-full border border-slate-200" style={{backgroundColor: r.color}}></div>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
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

            {/* Modal de Criação/Edição */}
            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent className="sm:max-w-[400px]">
                    <DialogHeader>
                        <DialogTitle>{editingReply ? 'Editar Tag' : 'Nova Tag'}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Nome da Tag</label>
                            <Input 
                                placeholder="ex: Cliente VIP" 
                                value={formData.name} 
                                onChange={e => setFormData({ ...formData, name: e.target.value })} 
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Cor</label>
                            <div className="flex items-center gap-3">
                                <Input
                                    type="color"
                                    className="w-12 h-12 p-1 rounded cursor-pointer"
                                    value={formData.color || '#10b981'}
                                    onChange={e => setFormData({ ...formData, color: e.target.value })}
                                />
                                <span className="text-sm text-slate-500">{formData.color || '#10b981'}</span>
                            </div>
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
