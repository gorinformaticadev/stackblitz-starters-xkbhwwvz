'use client';
import React, { useState, useCallback } from 'react';
import {
    Bot,
    Plus,
    Save,
    Pencil,
    Trash2,
    Play,
    MessageSquare,
    GitBranch,
    Flag,
    GripVertical,
    X,
    ChevronRight,
    Loader2,
    Zap,
    ArrowRight,
} from 'lucide-react';
import { ModulePageGuard } from '../../components/ModulePageGuard';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';

// ─── Types ────────────────────────────────────────────────────────────────────

type NodeType = 'start' | 'message' | 'menu' | 'end' | 'condition' | 'action';

interface FlowNode {
    id: string;
    type: NodeType;
    label: string;
    content?: string;
}

// ─── Node type config ─────────────────────────────────────────────────────────

const NODE_TYPES: Record<
    NodeType,
    { label: string; icon: React.ElementType; color: string; bg: string; border: string }
> = {
    start: {
        label: 'Início',
        icon: Play,
        color: 'text-emerald-600 dark:text-emerald-400',
        bg: 'bg-emerald-50 dark:bg-emerald-900/20',
        border: 'border-emerald-200 dark:border-emerald-800',
    },
    message: {
        label: 'Mensagem',
        icon: MessageSquare,
        color: 'text-primary',
        bg: 'bg-primary/5',
        border: 'border-primary/20',
    },
    menu: {
        label: 'Menu',
        icon: GitBranch,
        color: 'text-violet-600 dark:text-violet-400',
        bg: 'bg-violet-50 dark:bg-violet-900/20',
        border: 'border-violet-200 dark:border-violet-800',
    },
    condition: {
        label: 'Condição',
        icon: Zap,
        color: 'text-amber-600 dark:text-amber-400',
        bg: 'bg-amber-50 dark:bg-amber-900/20',
        border: 'border-amber-200 dark:border-amber-800',
    },
    action: {
        label: 'Ação',
        icon: ArrowRight,
        color: 'text-sky-600 dark:text-sky-400',
        bg: 'bg-sky-50 dark:bg-sky-900/20',
        border: 'border-sky-200 dark:border-sky-800',
    },
    end: {
        label: 'Fim',
        icon: Flag,
        color: 'text-rose-600 dark:text-rose-400',
        bg: 'bg-rose-50 dark:bg-rose-900/20',
        border: 'border-rose-200 dark:border-rose-800',
    },
};

const INITIAL_NODES: FlowNode[] = [
    { id: '1', type: 'start', label: 'Start', content: 'Início do fluxo' },
    { id: '2', type: 'message', label: 'Mensagem de Boas-Vindas', content: 'Olá! Bem-vindo ao nosso atendimento. Como posso te ajudar?' },
    { id: '3', type: 'menu', label: 'Menu Principal', content: '1 - Suporte\n2 - Vendas\n3 - Financeiro\n0 - Sair' },
    { id: '4', type: 'end', label: 'Fim', content: 'Fluxo encerrado.' },
];

const NODE_TYPE_OPTIONS: NodeType[] = ['message', 'menu', 'condition', 'action', 'end'];

// ─── Add Node Modal ───────────────────────────────────────────────────────────

function AddNodeModal({
    onAdd,
    onClose,
}: {
    onAdd: (node: Omit<FlowNode, 'id'>) => void;
    onClose: () => void;
}) {
    const [type, setType] = useState<NodeType>('message');
    const [label, setLabel] = useState('');
    const [content, setContent] = useState('');

    const handleSubmit = () => {
        if (!label.trim()) return;
        onAdd({ type, label: label.trim(), content: content.trim() });
        onClose();
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
            <Card className="w-full max-w-md rounded-2xl border-zinc-100 dark:border-zinc-800 shadow-2xl bg-white dark:bg-zinc-950">
                <CardHeader className="border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 rounded-t-2xl">
                    <div className="flex items-center justify-between">
                        <CardTitle className="text-base font-bold">Adicionar Nó</CardTitle>
                        <Button variant="ghost" size="icon" onClick={onClose} className="h-8 w-8 rounded-lg">
                            <X className="h-4 w-4" />
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="p-6 space-y-4">
                    <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Tipo</label>
                        <div className="grid grid-cols-3 gap-2">
                            {NODE_TYPE_OPTIONS.map((t) => {
                                const cfg = NODE_TYPES[t];
                                const Icon = cfg.icon;
                                return (
                                    <button
                                        key={t}
                                        type="button"
                                        onClick={() => setType(t)}
                                        className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all text-[10px] font-black uppercase tracking-wide ${
                                            type === t
                                                ? `${cfg.bg} ${cfg.border} ${cfg.color}`
                                                : 'border-zinc-100 dark:border-zinc-800 text-zinc-400 hover:border-zinc-200'
                                        }`}
                                    >
                                        <Icon className="h-4 w-4" />
                                        {cfg.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Label do Nó</label>
                        <Input
                            value={label}
                            onChange={(e) => setLabel(e.target.value)}
                            placeholder="Ex: Pergunta de triagem"
                            className="rounded-xl bg-white dark:bg-zinc-900 border-zinc-100 dark:border-zinc-800 h-10"
                            autoFocus
                        />
                    </div>

                    <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Conteúdo</label>
                        <textarea
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            rows={3}
                            placeholder="Texto da mensagem ou opções..."
                            className="w-full rounded-xl bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/30"
                        />
                    </div>

                    <div className="flex gap-2 pt-2">
                        <Button variant="outline" onClick={onClose} className="flex-1 rounded-xl h-10 border-zinc-100 dark:border-zinc-800">
                            Cancelar
                        </Button>
                        <Button
                            onClick={handleSubmit}
                            disabled={!label.trim()}
                            className="flex-1 rounded-xl h-10 bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20"
                        >
                            <Plus className="h-4 w-4 mr-2" />
                            Adicionar
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

// ─── Node Card ────────────────────────────────────────────────────────────────

function NodeCard({
    node,
    index,
    onDelete,
    onEdit,
}: {
    node: FlowNode;
    index: number;
    onDelete: (id: string) => void;
    onEdit: (id: string) => void;
}) {
    const cfg = NODE_TYPES[node.type];
    const Icon = cfg.icon;
    const isStart = node.type === 'start';
    const isEnd = node.type === 'end';

    return (
        <div className="group flex items-stretch gap-3 animate-in slide-in-from-left duration-300">
            {/* Connection line */}
            <div className="flex flex-col items-center">
                <div className={`h-10 w-10 rounded-2xl ${cfg.bg} border ${cfg.border} flex items-center justify-center shrink-0`}>
                    <Icon className={`h-5 w-5 ${cfg.color}`} />
                </div>
                {!isEnd && (
                    <div className="flex-1 w-px bg-zinc-100 dark:bg-zinc-800 my-1 min-h-[24px]" />
                )}
            </div>

            {/* Card */}
            <Card className="flex-1 mb-1 rounded-2xl border-zinc-100 dark:border-zinc-800 shadow-sm bg-white dark:bg-zinc-950 hover:shadow-md transition-all group-hover:border-zinc-200 dark:group-hover:border-zinc-700">
                <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2 cursor-grab active:cursor-grabbing text-zinc-200 dark:text-zinc-700">
                            <GripVertical className="h-4 w-4 shrink-0" />
                        </div>

                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                                <span className={`text-[9px] font-black uppercase tracking-widest ${cfg.color} bg-${cfg.bg} rounded-md px-1.5 py-0.5 border ${cfg.border}`}>
                                    {cfg.label}
                                </span>
                                <span className="text-[9px] font-bold text-zinc-300 dark:text-zinc-700">Nó #{index + 1}</span>
                            </div>
                            <h3 className="font-bold text-sm text-zinc-800 dark:text-zinc-100 truncate">{node.label}</h3>
                            {node.content && (
                                <p className="text-xs text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                                    {node.content}
                                </p>
                            )}
                        </div>

                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                            {!isStart && !isEnd && (
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => onEdit(node.id)}
                                    className="h-8 w-8 rounded-lg text-zinc-400 hover:text-primary hover:bg-primary/5"
                                >
                                    <Pencil className="h-3.5 w-3.5" />
                                </Button>
                            )}
                            {!isStart && !isEnd && (
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => onDelete(node.id)}
                                    className="h-8 w-8 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                            )}
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ChatbotEditorPage() {
    const { toast } = useToast();
    const [botName, setBotName] = useState('Novo Chatbot');
    const [editingName, setEditingName] = useState(false);
    const [nodes, setNodes] = useState<FlowNode[]>(INITIAL_NODES);
    const [saving, setSaving] = useState(false);
    const [showAddModal, setShowAddModal] = useState(false);

    const handleSave = useCallback(async () => {
        try {
            setSaving(true);
            await new Promise((r) => setTimeout(r, 800)); // Simulated save
            toast({ title: 'Fluxo salvo!', description: `"${botName}" foi atualizado com ${nodes.length} nós.` });
        } finally {
            setSaving(false);
        }
    }, [botName, nodes, toast]);

    const handleAddNode = (newNode: Omit<FlowNode, 'id'>) => {
        const id = Date.now().toString();
        // Insert before the last "end" node if exists
        const endIdx = nodes.findLastIndex((n) => n.type === 'end');
        const insertAt = endIdx > 0 ? endIdx : nodes.length;
        const updated = [...nodes];
        updated.splice(insertAt, 0, { id, ...newNode });
        setNodes(updated);
        toast({ title: 'Nó adicionado!' });
    };

    const handleDelete = (id: string) => {
        setNodes((prev) => prev.filter((n) => n.id !== id));
        toast({ title: 'Nó removido' });
    };

    const handleEdit = (id: string) => {
        toast({ title: 'Editor de nó em breve', description: 'Funcionalidade de edição inline em desenvolvimento.' });
    };

    return (
        <ModulePageGuard resource="whatsapp" action="view_bots">
            {showAddModal && (
                <AddNodeModal onAdd={handleAddNode} onClose={() => setShowAddModal(false)} />
            )}

            <div className="flex flex-col h-full min-h-screen bg-zinc-50/30 dark:bg-zinc-900/10">
                {/* ── Top Header Bar ─────────────────────────────────── */}
                <header className="sticky top-0 z-30 bg-white dark:bg-zinc-950 border-b border-zinc-100 dark:border-zinc-800 shadow-sm">
                    <div className="max-w-7xl mx-auto px-8 h-16 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                                <Bot className="h-5 w-5 text-primary" />
                            </div>
                            {editingName ? (
                                <Input
                                    value={botName}
                                    onChange={(e) => setBotName(e.target.value)}
                                    onBlur={() => setEditingName(false)}
                                    onKeyDown={(e) => e.key === 'Enter' && setEditingName(false)}
                                    autoFocus
                                    className="h-9 rounded-xl w-64 text-sm font-bold border-zinc-200 dark:border-zinc-700"
                                />
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setEditingName(true)}
                                    className="flex items-center gap-2 group text-left"
                                >
                                    <span className="text-lg font-black text-zinc-800 dark:text-zinc-100 truncate max-w-xs">
                                        {botName}
                                    </span>
                                    <Pencil className="h-3.5 w-3.5 text-zinc-300 group-hover:text-zinc-500 transition-colors" />
                                </button>
                            )}
                            <ChevronRight className="h-4 w-4 text-zinc-300 shrink-0" />
                            <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400 shrink-0">
                                Editor de Fluxo
                            </span>
                        </div>

                        <div className="flex items-center gap-2">
                            <div className="hidden sm:flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-zinc-400 bg-zinc-50 dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 rounded-xl px-3 h-9">
                                <GitBranch className="h-3.5 w-3.5" />
                                {nodes.length} nós
                            </div>
                            <Button
                                variant="outline"
                                onClick={() => setShowAddModal(true)}
                                className="rounded-xl h-9 px-4 border-zinc-100 dark:border-zinc-800 text-[10px] font-black uppercase tracking-widest"
                            >
                                <Plus className="h-4 w-4 mr-2" />
                                Adicionar Nó
                            </Button>
                            <Button
                                onClick={handleSave}
                                disabled={saving}
                                className="rounded-xl h-9 px-5 bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20 text-[10px] font-black uppercase tracking-widest transition-all hover:scale-105 active:scale-95"
                            >
                                {saving ? (
                                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                ) : (
                                    <Save className="h-4 w-4 mr-2" />
                                )}
                                Salvar Fluxo
                            </Button>
                        </div>
                    </div>
                </header>

                {/* ── Main Content ──────────────────────────────────────── */}
                <div className="flex-1 max-w-7xl mx-auto w-full px-8 py-8">
                    <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8">

                        {/* Flow area */}
                        <div className="space-y-0">
                            {/* Flow canvas placeholder */}
                            <div className="mb-6 rounded-2xl border-2 border-dashed border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 h-48 flex flex-col items-center justify-center gap-3 text-zinc-200 dark:text-zinc-800 relative overflow-hidden">
                                {/* Background grid pattern */}
                                <div
                                    className="absolute inset-0 opacity-40"
                                    style={{
                                        backgroundImage: 'radial-gradient(circle, #d4d4d8 1px, transparent 1px)',
                                        backgroundSize: '24px 24px',
                                    }}
                                />
                                <Bot className="h-12 w-12 relative" />
                                <div className="text-center relative">
                                    <p className="text-[10px] font-black uppercase tracking-widest">Editor Visual de Fluxo</p>
                                    <p className="text-xs text-zinc-300 dark:text-zinc-700 mt-1">
                                        Canvas interativo em desenvolvimento
                                    </p>
                                </div>
                            </div>

                            {/* Nodes list */}
                            <div className="space-y-0">
                                {nodes.map((node, i) => (
                                    <NodeCard
                                        key={node.id}
                                        node={node}
                                        index={i}
                                        onDelete={handleDelete}
                                        onEdit={handleEdit}
                                    />
                                ))}
                            </div>

                            {/* Add node button inline */}
                            <button
                                type="button"
                                onClick={() => setShowAddModal(true)}
                                className="mt-3 w-full rounded-2xl border-2 border-dashed border-zinc-100 dark:border-zinc-800 h-12 flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest text-zinc-300 dark:text-zinc-700 hover:border-primary/30 hover:text-primary transition-all"
                            >
                                <Plus className="h-4 w-4" />
                                Adicionar Nó
                            </button>
                        </div>

                        {/* Sidebar */}
                        <aside className="space-y-4">
                            {/* Node type legend */}
                            <Card className="rounded-2xl border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-950">
                                <CardHeader className="pb-3 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 rounded-t-2xl">
                                    <CardTitle className="text-xs font-black uppercase tracking-widest text-zinc-500">
                                        Tipos de Nó
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="p-4 space-y-2">
                                    {Object.entries(NODE_TYPES).map(([key, cfg]) => {
                                        const Icon = cfg.icon;
                                        return (
                                            <div key={key} className="flex items-center gap-3">
                                                <div className={`h-7 w-7 rounded-lg ${cfg.bg} border ${cfg.border} flex items-center justify-center shrink-0`}>
                                                    <Icon className={`h-3.5 w-3.5 ${cfg.color}`} />
                                                </div>
                                                <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                                                    {cfg.label}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </CardContent>
                            </Card>

                            {/* Stats */}
                            <Card className="rounded-2xl border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-950">
                                <CardHeader className="pb-3 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 rounded-t-2xl">
                                    <CardTitle className="text-xs font-black uppercase tracking-widest text-zinc-500">
                                        Resumo do Fluxo
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="p-4 grid grid-cols-2 gap-3">
                                    {[
                                        { label: 'Total de Nós', value: nodes.length },
                                        { label: 'Mensagens', value: nodes.filter((n) => n.type === 'message').length },
                                        { label: 'Menus', value: nodes.filter((n) => n.type === 'menu').length },
                                        { label: 'Condições', value: nodes.filter((n) => n.type === 'condition').length },
                                    ].map((s) => (
                                        <div
                                            key={s.label}
                                            className="bg-zinc-50 dark:bg-zinc-900 rounded-xl p-3 border border-zinc-100 dark:border-zinc-800"
                                        >
                                            <p className="text-2xl font-black text-zinc-800 dark:text-zinc-100">{s.value}</p>
                                            <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400 mt-0.5">
                                                {s.label}
                                            </p>
                                        </div>
                                    ))}
                                </CardContent>
                            </Card>

                            {/* Save button */}
                            <Button
                                onClick={handleSave}
                                disabled={saving}
                                className="w-full rounded-xl h-11 bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20 text-[10px] font-black uppercase tracking-widest transition-all hover:scale-105 active:scale-95"
                            >
                                {saving ? (
                                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                ) : (
                                    <Save className="h-4 w-4 mr-2" />
                                )}
                                Salvar Fluxo
                            </Button>
                        </aside>
                    </div>
                </div>
            </div>
        </ModulePageGuard>
    );
}
