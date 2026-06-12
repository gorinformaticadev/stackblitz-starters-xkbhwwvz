'use client';

import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Pencil, Loader2, Layers, AlertCircle } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import api from '@/lib/api';

interface Queue {
    id: string;
    name: string;
    color: string;
    createdAt?: string;
}

const PRESET_COLORS = [
    { name: 'Azul Real', hex: '#2563EB' },
    { name: 'Verde Esmeralda', hex: '#10B981' },
    { name: 'Roxo Ametista', hex: '#8B5CF6' },
    { name: 'Laranja Coral', hex: '#F97316' },
    { name: 'Vermelho Escarlate', hex: '#EF4444' },
    { name: 'Rosa Choque', hex: '#EC4899' },
    { name: 'Indigo Profundo', hex: '#4F46E5' },
    { name: 'Teal Elegante', hex: '#0D9488' },
];

export default function QueuesPage() {
    const [queues, setQueues] = useState<Queue[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    
    // Modal states
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingQueue, setEditingQueue] = useState<Queue | null>(null);
    const [name, setName] = useState('');
    const [color, setColor] = useState('#2563EB');

    const { toast } = useToast();

    const loadQueues = async () => {
        try {
            const res = await api.get('/whatsapp/queues');
            setQueues(Array.isArray(res.data) ? res.data : []);
        } catch {
            toast({ title: 'Erro ao carregar filas de atendimento', variant: 'destructive' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadQueues();
    }, []);

    const handleOpenCreateModal = () => {
        setEditingQueue(null);
        setName('');
        setColor('#2563EB');
        setIsModalOpen(true);
    };

    const handleOpenEditModal = (queue: Queue) => {
        setEditingQueue(queue);
        setName(queue.name);
        setColor(queue.color);
        setIsModalOpen(true);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) {
            toast({ title: 'O nome da fila é obrigatório', variant: 'destructive' });
            return;
        }

        setSaving(true);
        try {
            if (editingQueue) {
                // Update
                await api.patch(`/whatsapp/queues/${editingQueue.id}`, { name, color });
                toast({ title: 'Fila atualizada com sucesso!' });
            } else {
                // Create
                await api.post('/whatsapp/queues', { name, color });
                toast({ title: 'Fila criada com sucesso!' });
            }
            setIsModalOpen(false);
            loadQueues();
        } catch {
            toast({ title: 'Erro ao salvar fila de atendimento', variant: 'destructive' });
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Tem certeza de que deseja excluir esta fila de atendimento?')) return;
        
        try {
            await api.delete(`/whatsapp/queues/${id}`);
            toast({ title: 'Fila excluída com sucesso!' });
            loadQueues();
        } catch {
            toast({ title: 'Erro ao excluir fila de atendimento', variant: 'destructive' });
        }
    };

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            {/* Header Area */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-200/50 dark:border-slate-800/50">
                <div>
                    <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                        <Layers className="h-8 w-8 text-primary animate-pulse" />
                        Filas de Atendimento
                    </h1>
                    <p className="text-slate-400 dark:text-slate-500 text-sm mt-1">
                        Gerencie as filas de atendimento do seu WhatsApp para distribuir melhor suas conversas.
                    </p>
                </div>
                <Button 
                    onClick={handleOpenCreateModal}
                    className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-semibold shadow-md shadow-emerald-500/10 hover:shadow-emerald-500/20 transition-all duration-300 transform hover:scale-[1.02]"
                >
                    <Plus className="h-5 w-5 mr-1.5" /> Nova Fila
                </Button>
            </div>

            {/* List/Grid Area */}
            {loading ? (
                <div className="flex items-center justify-center py-24">
                    <Loader2 className="h-10 w-10 animate-spin text-primary" />
                </div>
            ) : queues.length === 0 ? (
                <Card className="flex flex-col items-center justify-center p-16 text-center border-dashed border-2 border-slate-200/60 dark:border-slate-800/60 bg-slate-50/20 dark:bg-slate-900/10 rounded-2xl">
                    <div className="h-16 w-16 bg-primary/10 rounded-full flex items-center justify-center mb-4">
                        <Layers className="h-8 w-8 text-primary" />
                    </div>
                    <h3 className="font-bold text-slate-800 dark:text-white text-lg">Nenhuma fila cadastrada</h3>
                    <p className="text-slate-400 text-sm max-w-sm mt-1">
                        Crie sua primeira fila de atendimento para segmentar e organizar seus contatos.
                    </p>
                    <Button onClick={handleOpenCreateModal} className="mt-5" variant="outline">
                        Criar Nova Fila
                    </Button>
                </Card>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {queues.map((queue) => (
                        <div 
                            key={queue.id} 
                            className="relative group bg-white/60 dark:bg-slate-950/60 backdrop-blur-md border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 shadow-sm hover:shadow-xl hover:shadow-slate-200/10 dark:hover:shadow-black/20 transition-all duration-300 overflow-hidden flex flex-col justify-between"
                        >
                            {/* Color Accent bar */}
                            <div 
                                className="absolute top-0 left-0 right-0 h-1.5 transition-all duration-300"
                                style={{ backgroundColor: queue.color }}
                            />

                            {/* Content */}
                            <div className="space-y-4">
                                <div className="flex items-center gap-3">
                                    {/* Circle indicator */}
                                    <div 
                                        className="h-6 w-6 rounded-full border-2 border-white dark:border-slate-900 shadow-sm"
                                        style={{ backgroundColor: queue.color }}
                                    />
                                    <span className="font-bold text-slate-800 dark:text-slate-100 text-base truncate pr-6">
                                        {queue.name}
                                    </span>
                                </div>

                                <div className="text-[10px] text-slate-400 font-medium">
                                    Criado em: {queue.createdAt ? new Date(queue.createdAt).toLocaleDateString('pt-BR') : 'Recentemente'}
                                </div>
                            </div>

                            {/* Actions */}
                            <div className="flex items-center justify-end gap-1.5 mt-5 border-t border-slate-200/50 dark:border-slate-800/50 pt-3 opacity-90 group-hover:opacity-100 transition-opacity">
                                <Button 
                                    variant="ghost" 
                                    size="icon" 
                                    onClick={() => handleOpenEditModal(queue)}
                                    className="h-8 w-8 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                                >
                                    <Pencil className="h-4 w-4" />
                                </Button>
                                <Button 
                                    variant="ghost" 
                                    size="icon" 
                                    onClick={() => handleDelete(queue.id)}
                                    className="h-8 w-8 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Modal Dialog */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center">
                    {/* Backdrop */}
                    <div 
                        onClick={() => setIsModalOpen(false)}
                        className="absolute inset-0 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm"
                    />

                    {/* Modal Content container */}
                    <div className="relative w-full max-w-md bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-850/80 shadow-2xl rounded-2xl overflow-hidden transform transition-all p-6 space-y-6">
                        <div>
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <Layers className="h-5 w-5 text-primary" />
                                {editingQueue ? 'Editar Fila de Atendimento' : 'Nova Fila de Atendimento'}
                            </h2>
                            <p className="text-slate-400 dark:text-slate-500 text-xs mt-1">
                                Defina os dados da sua fila de triagem e atendimento.
                            </p>
                        </div>

                        <form onSubmit={handleSave} className="space-y-5">
                            {/* Nome Input */}
                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                    Nome da Fila
                                </label>
                                <Input 
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Ex: Suporte Técnico, Comercial..."
                                    className="rounded-xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 focus-visible:ring-primary"
                                    required
                                    autoFocus
                                />
                            </div>

                            {/* Color Selector */}
                            <div className="space-y-2">
                                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                    Cor Identificadora
                                </label>
                                
                                {/* Preset Grid */}
                                <div className="grid grid-cols-8 gap-2">
                                    {PRESET_COLORS.map((preset) => (
                                        <button
                                            key={preset.hex}
                                            type="button"
                                            onClick={() => setColor(preset.hex)}
                                            className={`h-8 w-8 rounded-full border-2 transition-transform duration-200 relative flex items-center justify-center hover:scale-110 ${
                                                color === preset.hex 
                                                    ? 'border-slate-800 dark:border-slate-100 scale-105 shadow-md shadow-black/10' 
                                                    : 'border-white dark:border-slate-900'
                                            }`}
                                            style={{ backgroundColor: preset.hex }}
                                            title={preset.name}
                                        >
                                            {color === preset.hex && (
                                                <div className="h-2.5 w-2.5 rounded-full bg-white dark:bg-slate-900" />
                                            )}
                                        </button>
                                    ))}
                                </div>

                                {/* Custom Picker input */}
                                <div className="flex items-center gap-3 mt-3 pt-3 border-t border-slate-200/50 dark:border-slate-800/50">
                                    <div 
                                        className="h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden flex-shrink-0"
                                        style={{ backgroundColor: color }}
                                    >
                                        <input 
                                            type="color" 
                                            value={color}
                                            onChange={(e) => setColor(e.target.value)}
                                            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full scale-150"
                                        />
                                    </div>
                                    <div className="flex-1">
                                        <div className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                                            Cor customizada
                                        </div>
                                        <input 
                                            type="text" 
                                            value={color}
                                            onChange={(e) => setColor(e.target.value)}
                                            className="bg-transparent border-0 p-0 text-slate-850 dark:text-slate-100 font-mono text-xs w-full focus:ring-0 uppercase focus:outline-none"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Actions Buttons */}
                            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200/50 dark:border-slate-800/50">
                                <Button 
                                    type="button" 
                                    variant="ghost" 
                                    onClick={() => setIsModalOpen(false)}
                                    className="rounded-xl border border-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                    Cancelar
                                </Button>
                                <Button 
                                    type="submit" 
                                    disabled={saving}
                                    className="bg-primary hover:bg-primary/90 text-white font-semibold rounded-xl px-5 shadow-lg shadow-primary/10 hover:shadow-primary/20 transform active:scale-95 transition-all"
                                >
                                    {saving ? (
                                        <>
                                            <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                                            Salvando...
                                        </>
                                    ) : (
                                        'Salvar'
                                    )}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
