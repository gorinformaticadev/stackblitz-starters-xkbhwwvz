'use client';

import React, { useState, useEffect } from 'react';
import { MessageSquare, Users, Megaphone, LayoutDashboard, Loader2, BarChart3, ArrowUpRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import api from '@/lib/api';
import Link from 'next/link';

export default function WhatsappDashboardPage() {
    const [stats, setStats] = useState<any>(null);
    const [instances, setInstances] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        Promise.all([
            api.get('/whatsapp/stats').catch(() => ({ data: null })),
            api.get('/whatsapp/instances').catch(() => ({ data: [] })),
        ]).then(([statsRes, instRes]) => {
            setStats(statsRes.data);
            setInstances(Array.isArray(instRes.data) ? instRes.data : []);
        }).finally(() => setLoading(false));
    }, []);

    const cards = [
        { label: 'Mensagens Enviadas', value: stats?.sent ?? '—', icon: MessageSquare },
        { label: 'Mensagens Recebidas', value: stats?.received ?? '—', icon: MessageSquare },
        { label: 'Contatos', value: stats?.contacts ?? '—', icon: Users },
        { label: 'Campanhas Ativas', value: stats?.activeCampaigns ?? '—', icon: Megaphone },
    ];
    if (loading) {
        return (
            <div className="flex h-[60vh] items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-skin-text-muted" />
            </div>
        );
    }

    return (
        <div className="p-6 space-y-6 max-w-7xl mx-auto">
            <div>
                <h1 className="text-2xl font-bold text-skin-text">Dashboard WhatsApp</h1>
                <p className="text-skin-text-muted text-sm mt-1">Visão geral do atendimento e marketing.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {cards.map((card, i) => (
                    <Card key={i} className="border-skin-border">
                        <CardContent className="p-5">
                            <div className="flex items-center justify-between">
                                <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                                    <card.icon className="h-5 w-5 text-primary" />
                                </div>
                            </div>
                            <div className="mt-3">
                                <p className="text-2xl font-bold text-skin-text">{card.value}</p>
                                <p className="text-xs text-skin-text-muted mt-0.5 uppercase tracking-wide font-medium">{card.label}</p>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-2 border-skin-border">
                    <CardHeader>
                        <CardTitle className="text-base font-semibold">Fluxo de Mensagens</CardTitle>
                        <CardDescription>Volume nos últimos 7 dias.</CardDescription>
                    </CardHeader>
                    <CardContent className="h-56 flex flex-col items-center justify-center text-skin-text-muted">
                        <BarChart3 className="h-12 w-12 opacity-20" />
                        <span className="text-xs mt-3 uppercase tracking-widest font-medium opacity-40">Gráfico em breve</span>
                    </CardContent>
                </Card>

                <Card className="border-skin-border">
                    <CardHeader>
                        <CardTitle className="text-base font-semibold">Instâncias</CardTitle>
                        <CardDescription>Status das conexões.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {instances.length === 0 ? (
                            <p className="text-sm text-skin-text-muted text-center py-4">Nenhuma instância</p>
                        ) : (
                            instances.map((inst: any, i: number) => (
                                <div key={i} className="flex items-center justify-between p-3 rounded-lg bg-skin-surface-hover border border-skin-border">
                                    <div className="flex items-center gap-2">
                                        <div className={`h-2 w-2 rounded-full ${inst.status === 'connected' ? 'bg-green-500' : 'bg-red-400'}`} />
                                        <span className="text-sm font-medium text-skin-text">{inst.name}</span>
                                    </div>
                                    <span className={`text-xs font-medium ${inst.status === 'connected' ? 'text-green-600' : 'text-red-500'}`}>
                                        {inst.status === 'connected' ? 'Online' : 'Offline'}
                                    </span>
                                </div>
                            ))
                        )}
                        <Link href="/modules/whatsapp/pages/connection">
                            <Button variant="ghost" size="sm" className="w-full text-xs text-skin-text-muted mt-1">
                                <ArrowUpRight className="h-3.5 w-3.5 mr-1" />
                                Gerenciar Conexões
                            </Button>
                        </Link>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
