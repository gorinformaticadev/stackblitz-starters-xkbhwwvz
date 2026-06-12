'use client';

import React, { useState, useEffect } from 'react';
import { FileText, Search, RefreshCw, Clock, User, Database, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import api from '@/lib/api';

interface LogEntry { id: string; timestamp: string; level: 'INFO' | 'WARN' | 'ERROR'; module: string; message: string; user_name?: string; }

const LevelBadge = ({ level }: { level: string }) => {
    const map: Record<string, string> = { INFO: 'bg-blue-100 text-blue-700', WARN: 'bg-amber-100 text-amber-700', ERROR: 'bg-red-100 text-red-700' };
    return <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${map[level] || 'bg-zinc-100 text-zinc-500'}`}>{level}</span>;
};

export default function LogsPage() {
    const [logs, setLogs] = useState<LogEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');

    const load = async () => {
        setLoading(true);
        try {
            const res = await api.get('/whatsapp/logs');
            setLogs(Array.isArray(res.data) ? res.data : []);
        } catch { /* silencioso */ }
        finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    const filtered = logs.filter(l =>
        l.message.toLowerCase().includes(search.toLowerCase()) ||
        l.module.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            <div className="flex items-end justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-skin-text">Logs de Atividade</h1>
                    <p className="text-skin-text-muted text-sm mt-1">Eventos, erros e ações do módulo WhatsApp.</p>
                </div>
                <Button size="sm" variant="outline" onClick={load} disabled={loading}>
                    <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} /> Atualizar
                </Button>
            </div>

            <div className="relative w-full max-w-sm">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-skin-text-muted" />
                <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Filtrar logs..." className="pl-8" />
            </div>

            <Card className="border-skin-border overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b border-skin-border bg-skin-surface-hover">
                            <tr>
                                {['Timestamp', 'Nível', 'Módulo', 'Mensagem', 'Usuário'].map(h => (
                                    <th key={h} className="px-4 py-3 text-xs font-semibold text-skin-text-muted uppercase tracking-wide">{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-skin-border/50">
                            {loading ? (
                                <tr><td colSpan={5} className="px-4 py-12 text-center"><Loader2 className="h-6 w-6 animate-spin text-skin-text-muted mx-auto" /></td></tr>
                            ) : filtered.length === 0 ? (
                                <tr><td colSpan={5} className="px-4 py-12 text-center text-skin-text-muted opacity-40">
                                    <FileText className="h-10 w-10 mx-auto mb-2" /><p className="text-xs">Nenhum log encontrado</p>
                                </td></tr>
                            ) : filtered.map(log => (
                                <tr key={log.id} className="hover:bg-skin-surface-hover/50 transition-colors">
                                    <td className="px-4 py-3 whitespace-nowrap">
                                        <div className="flex items-center gap-1.5 text-xs text-skin-text-muted">
                                            <Clock className="h-3 w-3" />
                                            {new Date(log.timestamp).toLocaleString()}
                                        </div>
                                    </td>
                                    <td className="px-4 py-3"><LevelBadge level={log.level} /></td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-1.5">
                                            <Database className="h-3 w-3 text-skin-text-muted" />
                                            <span className="text-xs text-skin-text-muted uppercase">{log.module}</span>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3 max-w-md">
                                        <p className="text-xs text-skin-text truncate">{log.message}</p>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-1.5">
                                            <User className="h-3 w-3 text-skin-text-muted" />
                                            <span className="text-xs text-skin-text-muted">{log.user_name || 'System'}</span>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>
        </div>
    );
}
