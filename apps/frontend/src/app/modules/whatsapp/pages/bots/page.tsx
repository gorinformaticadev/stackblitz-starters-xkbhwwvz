'use client';

import React, { useState, useEffect } from 'react';
import { Plus, Search, Bot, Play, Pause, Trash2, Pencil, GitBranch, Zap, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import api from '@/lib/api';

interface BotFlow { id: string; name: string; description?: string; isActive: boolean; triggerKeywords?: string; }

export default function BotsPage() {
    const [flows, setFlows] = useState<BotFlow[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const { toast } = useToast();

    const load = async () => {
        try {
            const res = await api.get('/whatsapp/bots/flows');
            setFlows(Array.isArray(res.data) ? res.data : []);
        } catch { toast({ title: 'Erro ao carregar bots', variant: 'destructive' }); }
        finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    const toggle = async (id: string) => {
        await api.post(`/whatsapp/bots/flows/${id}/toggle`).catch(() => null);
        load();
    };

    const remove = async (id: string) => {
        if (!confirm('Excluir fluxo?')) return;
        await api.delete(`/whatsapp/bots/flows/${id}`).catch(() => null);
        load();
    };

    const filtered = flows.filter(f => f.name.toLowerCase().includes(search.toLowerCase()));

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            <div className="flex items-end justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-skin-text">Chatbots & Automações</h1>
                    <p className="text-skin-text-muted text-sm mt-1">Fluxos inteligentes para atendimento automático.</p>
                </div>
                <Button size="sm"><Plus className="h-4 w-4 mr-1.5" /> Criar Fluxo</Button>
            </div>

            <div className="relative w-full max-w-sm">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-skin-text-muted" />
                <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar fluxos..." className="pl-8" />
            </div>

            {loading ? (
                <div className="flex items-center justify-center py-16"><Loader2 className="h-7 w-7 animate-spin text-skin-text-muted" /></div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filtered.map(flow => (
                        <Card key={flow.id} className="border-skin-border hover:shadow-md transition-shadow">
                            <CardHeader className="pb-3 border-b border-skin-border/50">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <div className={`h-2.5 w-2.5 rounded-full ${flow.isActive ? 'bg-green-500' : 'bg-zinc-300'}`} />
                                        <span className="text-xs font-medium text-skin-text-muted">{flow.isActive ? 'Ativo' : 'Inativo'}</span>
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent className="pt-3 space-y-4">
                                <div>
                                    <h3 className="font-semibold text-skin-text">{flow.name}</h3>
                                    {flow.description && <p className="text-xs text-skin-text-muted mt-0.5">{flow.description}</p>}
                                    <div className="flex items-center gap-1.5 mt-2">
                                        <GitBranch className="h-3 w-3 text-primary" />
                                        <span className="text-xs text-skin-text-muted">Fluxo visual</span>
                                    </div>
                                </div>

                                {flow.triggerKeywords && (
                                    <div>
                                        <p className="text-xs font-medium text-skin-text-muted mb-1">Gatilhos</p>
                                        <div className="flex flex-wrap gap-1">
                                            {flow.triggerKeywords.split(',').map(k => (
                                                <span key={k} className="text-[10px] bg-skin-surface-hover border border-skin-border px-1.5 py-0.5 rounded text-skin-text-muted">{k.trim()}</span>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div className="flex gap-2 pt-1">
                                    <Button size="sm" variant={flow.isActive ? 'outline' : 'default'} className="flex-1" onClick={() => toggle(flow.id)}>
                                        {flow.isActive ? <><Pause className="h-3.5 w-3.5 mr-1.5" />Pausar</> : <><Play className="h-3.5 w-3.5 mr-1.5" />Ativar</>}
                                    </Button>
                                    <Button size="sm" variant="outline" className="px-2.5"><Pencil className="h-3.5 w-3.5" /></Button>
                                    <Button size="sm" variant="outline" className="px-2.5 text-red-500 hover:text-red-600 hover:border-red-200" onClick={() => remove(flow.id)}>
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    ))}

                    {filtered.length === 0 && !loading && (
                        <div className="col-span-full flex flex-col items-center justify-center py-16 text-skin-text-muted opacity-30">
                            <Bot className="h-12 w-12" />
                            <p className="text-sm mt-3">Nenhum fluxo encontrado</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
