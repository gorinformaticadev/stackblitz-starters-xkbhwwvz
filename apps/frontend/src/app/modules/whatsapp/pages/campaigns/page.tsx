'use client';

import React, { useState, useEffect } from 'react';
import { Plus, Megaphone, Trash2, Play, Pause, CheckCircle2, Clock, AlertCircle, Loader2, Search } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import api from '@/lib/api';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface Campaign {
    id: string; name: string; description?: string;
    totalRecipients: number; sentCount: number;
    status: 'draft' | 'scheduled' | 'sending' | 'completed' | 'failed';
    isPaused: boolean; scheduledAt?: string; createdAt: string;
}

const StatusBadge = ({ status, paused }: { status: Campaign['status']; paused: boolean }) => {
    if (paused) return <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-amber-100 text-amber-700">Pausado</span>;
    const map: Record<string, string> = {
        sending: 'bg-blue-100 text-blue-700', completed: 'bg-green-100 text-green-700',
        draft: 'bg-zinc-100 text-zinc-600', scheduled: 'bg-purple-100 text-purple-700', failed: 'bg-red-100 text-red-700',
    };
    const labels: Record<string, string> = { sending: 'Enviando', completed: 'Concluído', draft: 'Rascunho', scheduled: 'Agendado', failed: 'Falhou' };
    return <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${map[status] || 'bg-zinc-100 text-zinc-600'}`}>{labels[status] || status}</span>;
};

export default function CampaignsPage() {
    const [campaigns, setCampaigns] = useState<Campaign[]>([]);
    const [stats, setStats] = useState({ total: 0, sending: 0, completed: 0, messages_sent: 0 });
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const { toast } = useToast();

    const load = async () => {
        try {
            const [c, s] = await Promise.all([api.get('/whatsapp/campaigns'), api.get('/whatsapp/campaigns/stats')]);
            setCampaigns(Array.isArray(c.data) ? c.data : []);
            setStats(s.data || stats);
        } catch { toast({ title: 'Erro ao carregar campanhas', variant: 'destructive' }); }
        finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    const togglePause = async (id: string) => {
        await api.post(`/whatsapp/campaigns/${id}/toggle-pause`).catch(() => null);
        load();
    };

    const remove = async (id: string) => {
        if (!confirm('Excluir campanha?')) return;
        await api.delete(`/whatsapp/campaigns/${id}`).catch(() => null);
        load();
    };

    const filtered = campaigns.filter(c => c.name.toLowerCase().includes(search.toLowerCase()));

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            <div className="flex items-end justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-skin-text">Campanhas</h1>
                    <p className="text-skin-text-muted text-sm mt-1">Envios em massa e automações de marketing.</p>
                </div>
                <Button size="sm"><Plus className="h-4 w-4 mr-1.5" /> Nova Campanha</Button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                    { label: 'Total', value: stats.total, icon: Megaphone },
                    { label: 'Enviando', value: stats.sending, icon: Clock },
                    { label: 'Concluídas', value: stats.completed, icon: CheckCircle2 },
                    { label: 'Msgs Enviadas', value: stats.messages_sent, icon: Megaphone },
                ].map((s, i) => (
                    <Card key={i} className="border-skin-border">
                        <CardContent className="p-4 flex items-center gap-3">
                            <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center">
                                <s.icon className="h-4 w-4 text-primary" />
                            </div>
                            <div>
                                <p className="text-xl font-bold text-skin-text">{s.value}</p>
                                <p className="text-xs text-skin-text-muted">{s.label}</p>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>

            <div className="relative w-full max-w-sm">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-skin-text-muted" />
                <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar campanha..." className="pl-8" />
            </div>

            <Card className="border-skin-border overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b border-skin-border bg-skin-surface-hover">
                            <tr>
                                {['Campanha', 'Audiência', 'Progresso', 'Status', 'Agendamento', ''].map(h => (
                                    <th key={h} className="px-4 py-3 text-xs font-semibold text-skin-text-muted uppercase tracking-wide">{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-skin-border/50">
                            {loading ? (
                                <tr><td colSpan={6} className="px-4 py-12 text-center"><Loader2 className="h-6 w-6 animate-spin text-skin-text-muted mx-auto" /></td></tr>
                            ) : filtered.length === 0 ? (
                                <tr><td colSpan={6} className="px-4 py-12 text-center text-skin-text-muted opacity-40">
                                    <Megaphone className="h-10 w-10 mx-auto mb-2" /><p className="text-xs">Nenhuma campanha</p>
                                </td></tr>
                            ) : filtered.map(c => {
                                const pct = c.totalRecipients > 0 ? Math.round((c.sentCount / c.totalRecipients) * 100) : 0;
                                return (
                                    <tr key={c.id} className="hover:bg-skin-surface-hover/50 transition-colors group">
                                        <td className="px-4 py-3">
                                            <p className="font-medium text-skin-text">{c.name}</p>
                                            {c.description && <p className="text-xs text-skin-text-muted truncate max-w-xs">{c.description}</p>}
                                        </td>
                                        <td className="px-4 py-3 font-semibold text-skin-text">{c.totalRecipients}</td>
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-2">
                                                <div className="flex-1 h-1.5 bg-skin-border rounded-full overflow-hidden">
                                                    <div className="h-full bg-primary rounded-full" style={{ width: `${pct}%` }} />
                                                </div>
                                                <span className="text-xs text-skin-text-muted w-8">{pct}%</span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3"><StatusBadge status={c.status} paused={c.isPaused} /></td>
                                        <td className="px-4 py-3 text-xs text-skin-text-muted">
                                            {c.scheduledAt ? format(new Date(c.scheduledAt), 'dd/MM/yy HH:mm', { locale: ptBR }) : '—'}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                {c.status === 'sending' && (
                                                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => togglePause(c.id)}>
                                                        {c.isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                                                    </Button>
                                                )}
                                                <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500 hover:text-red-600" onClick={() => remove(c.id)}>
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </Card>
        </div>
    );
}
