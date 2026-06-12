import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import api from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';

interface ButtonDef {
    id: string;
    type: 'reply' | 'url' | 'call' | 'copy' | 'pix';
    text: string;
    url?: string;
    phone?: string;
    copyCode?: string;
    pixKey?: string;
    merchantName?: string;
    amount?: string;
    keyType?: string;
}

export function TemplateBuilderModal({ 
    open, 
    onClose, 
    onSaved,
    editingTemplate = null
}: { 
    open: boolean; 
    onClose: () => void;
    onSaved: () => void;
    editingTemplate?: any;
}) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);

    const [name, setName] = useState('');
    const [category, setCategory] = useState('Geral');
    const [bodyContent, setBodyContent] = useState('');
    const [footerContent, setFooterContent] = useState('');
    const [buttonsType, setButtonsType] = useState('none');
    const [buttons, setButtons] = useState<ButtonDef[]>([]);

    useEffect(() => {
        if (open && editingTemplate) {
            setName(editingTemplate.name || '');
            setCategory(editingTemplate.category || 'Geral');
            setBodyContent(editingTemplate.bodyContent || '');
            setFooterContent(editingTemplate.footerContent || '');
            setButtonsType(editingTemplate.buttonsType || 'none');
            
            if (editingTemplate.buttonsData && Array.isArray(editingTemplate.buttonsData)) {
                setButtons(editingTemplate.buttonsData);
            } else {
                setButtons([]);
            }
        } else if (open) {
            setName('');
            setCategory('Geral');
            setBodyContent('');
            setFooterContent('');
            setButtonsType('none');
            setButtons([]);
        }
    }, [open, editingTemplate]);

    const handleAddButton = () => {
        if (buttons.length >= 3 && buttonsType === 'interactive') {
            toast({ title: 'Limite atingido', description: 'O WhatsApp permite no máximo 3 botões em mensagens interativas.', variant: 'destructive' });
            return;
        }
        setButtons([...buttons, { id: Math.random().toString(), type: 'reply', text: 'Novo Botão' }]);
    };

    const handleRemoveButton = (id: string) => {
        setButtons(buttons.filter(b => b.id !== id));
    };

    const updateButton = (id: string, field: keyof ButtonDef, value: any) => {
        setButtons(buttons.map(b => b.id === id ? { ...b, [field]: value } : b));
    };

    const handleSave = async () => {
        if (!name.trim() || !bodyContent.trim()) {
            toast({ title: 'Campos obrigatórios', description: 'Preencha o nome e o corpo da mensagem.', variant: 'destructive' });
            return;
        }

        setLoading(true);
        try {
            const payload = {
                name,
                category,
                language: 'pt_BR',
                bodyContent,
                footerContent,
                buttonsType,
                buttonsData: buttonsType !== 'none' ? buttons : null
            };

            if (editingTemplate?.id) {
                await api.patch(`/whatsapp/templates/${editingTemplate.id}`, payload);
                toast({ title: 'Template atualizado!' });
            } else {
                await api.post('/whatsapp/templates', payload);
                toast({ title: 'Template criado!' });
            }
            onSaved();
            onClose();
        } catch (err) {
            toast({ title: 'Erro ao salvar template', variant: 'destructive' });
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="max-w-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl max-h-[90vh] overflow-y-auto custom-scrollbar">
                <DialogHeader>
                    <DialogTitle>{editingTemplate ? 'Editar Template' : 'Novo Template'}</DialogTitle>
                </DialogHeader>

                <div className="py-4 space-y-5">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Nome do Template</label>
                            <Input value={name} onChange={e => setName(e.target.value)} placeholder="Ex: saudacao_inicial" />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Categoria</label>
                            <Input value={category} onChange={e => setCategory(e.target.value)} placeholder="Ex: Vendas" />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-sm font-medium">Corpo da Mensagem (Texto)</label>
                        <textarea 
                            value={bodyContent} 
                            onChange={e => setBodyContent(e.target.value)} 
                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border rounded-xl text-sm min-h-[100px] resize-none" 
                            placeholder="Olá, como podemos ajudar?" 
                        />
                    </div>

                    <div className="space-y-2">
                        <label className="text-sm font-medium">Rodapé (Opcional)</label>
                        <Input value={footerContent} onChange={e => setFooterContent(e.target.value)} placeholder="Texto pequeno embaixo da mensagem..." />
                    </div>

                    <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center justify-between">
                            <label className="text-sm font-medium">Botões Interativos</label>
                            <select 
                                value={buttonsType} 
                                onChange={e => {
                                    setButtonsType(e.target.value);
                                    if (e.target.value === 'none') setButtons([]);
                                }}
                                className="px-2 py-1 bg-slate-100 dark:bg-slate-900 border-none rounded-lg text-sm outline-none"
                            >
                                <option value="none">Nenhum</option>
                                <option value="interactive">Lista de Botões</option>
                            </select>
                        </div>

                        {buttonsType === 'interactive' && (
                            <div className="space-y-3">
                                {buttons.map((btn, index) => (
                                    <div key={btn.id} className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-3">
                                        <div className="flex items-start gap-3">
                                            <div className="flex-1 grid grid-cols-2 gap-3">
                                                <div className="space-y-1">
                                                    <label className="text-xs text-slate-500">Tipo de Botão</label>
                                                    <select 
                                                        value={btn.type} 
                                                        onChange={e => updateButton(btn.id, 'type', e.target.value)}
                                                        className="w-full px-2 py-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-sm"
                                                    >
                                                        <option value="reply">Resposta Rápida</option>
                                                        <option value="url">Link (URL)</option>
                                                        <option value="call">Ligar</option>
                                                        <option value="copy">Copiar Código</option>
                                                        <option value="pix">Pix (Nativo)</option>
                                                    </select>
                                                </div>
                                                <div className="space-y-1">
                                                    <label className="text-xs text-slate-500">Texto do Botão</label>
                                                    <Input value={btn.text} onChange={e => updateButton(btn.id, 'text', e.target.value)} placeholder="Ex: Sim" className="h-8" />
                                                </div>
                                            </div>
                                            <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500" onClick={() => handleRemoveButton(btn.id)}>
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </div>

                                        {btn.type === 'url' && (
                                            <Input value={btn.url || ''} onChange={e => updateButton(btn.id, 'url', e.target.value)} placeholder="URL: https://..." className="h-8" />
                                        )}
                                        {btn.type === 'call' && (
                                            <Input value={btn.phone || ''} onChange={e => updateButton(btn.id, 'phone', e.target.value)} placeholder="Telefone: +551199999999" className="h-8" />
                                        )}
                                        {btn.type === 'copy' && (
                                            <Input value={btn.copyCode || ''} onChange={e => updateButton(btn.id, 'copyCode', e.target.value)} placeholder="Texto para ser copiado..." className="h-8" />
                                        )}
                                        {btn.type === 'pix' && (
                                            <div className="grid grid-cols-2 gap-2">
                                                <Input value={btn.pixKey || ''} onChange={e => updateButton(btn.id, 'pixKey', e.target.value)} placeholder="Chave PIX..." className="h-8" />
                                                <Input value={btn.merchantName || ''} onChange={e => updateButton(btn.id, 'merchantName', e.target.value)} placeholder="Beneficiário..." className="h-8" />
                                                <Input value={btn.amount || ''} onChange={e => updateButton(btn.id, 'amount', e.target.value)} placeholder="Valor (R$)" type="number" step="0.01" className="h-8" />
                                                <select 
                                                    value={btn.keyType || 'CPF'} 
                                                    onChange={e => updateButton(btn.id, 'keyType', e.target.value)}
                                                    className="w-full px-2 py-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-sm h-8"
                                                >
                                                    <option value="CPF">CPF</option>
                                                    <option value="CNPJ">CNPJ</option>
                                                    <option value="EMAIL">E-mail</option>
                                                    <option value="PHONE">Telefone</option>
                                                    <option value="EVP">Aleatória</option>
                                                </select>
                                            </div>
                                        )}
                                    </div>
                                ))}

                                {buttons.length < 10 && (
                                    <Button type="button" variant="outline" size="sm" onClick={handleAddButton} className="w-full border-dashed">
                                        <Plus className="h-4 w-4 mr-2" /> Adicionar Botão
                                    </Button>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="ghost" onClick={onClose} disabled={loading}>Cancelar</Button>
                    <Button onClick={handleSave} disabled={loading} className="bg-primary text-white">
                        {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Salvar Template
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
