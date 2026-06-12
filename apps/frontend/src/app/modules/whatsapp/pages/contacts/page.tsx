'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Users, Search, User, Phone, MessageCircle, Loader2, Edit2, Check, Link2, Trash2, X } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import api from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';

interface Contact {
    id: string;
    name: string;
    phone: string;
    phone_normalized: string;
    phone_formatted: string;
    profile_picture?: string;
    observacoes?: string;
    cliente_id?: string;
    last_interaction?: string;
}

interface Session {
    id: string;
    name: string;
    status: string;
}

interface Queue {
    id: string;
    name: string;
    color: string;
}

const toHumanPhone = (value?: string | null) => {
    const raw = String(value || '').trim();
    if (!raw || raw.includes('@lid')) return '';
    return raw.replace(/@s\.whatsapp\.net/g, '').replace(/\D/g, '');
};

export default function ContactsPage() {
    const router = useRouter();
    const [contacts, setContacts] = useState<Contact[]>([]);
    const [sessions, setSessions] = useState<Session[]>([]);
    const [queues, setQueues] = useState<Queue[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editValue, setEditValue] = useState('');
    const [savingId, setSavingId] = useState<string | null>(null);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showStartChatModal, setShowStartChatModal] = useState<Contact | null>(null);
    const [selectedSession, setSelectedSession] = useState('');
    const [selectedQueue, setSelectedQueue] = useState<string | null>(null);
    const [newPhone, setNewPhone] = useState('');
    const [newName, setNewName] = useState('');
    const [creating, setCreating] = useState(false);
    const [starting, setStarting] = useState(false);
    const { toast } = useToast();

    function validatePhone(phone: string): { valid: boolean; error?: string } {
        const cleaned = phone.replace(/\D/g, '');
        
        // Validação para Brasil (DDI 55)
        if (cleaned.startsWith('55')) {
            const withoutDDI = cleaned.slice(2);
            
            if (withoutDDI.length === 10) {
                // Telefone fixo: 10 dígitos (2 DDD + 8 dígitos)
                // Primeiro dígito após DDD deve ser 2, 3, 4, 5 ou 7
                const firstDigit = withoutDDI[2];
                if (['2', '3', '4', '5', '7'].includes(firstDigit)) {
                    return { valid: true };
                } else {
                    return { valid: false, error: 'Número de telefone fixo brasileiro inválido (primeiro dígito deve ser 2, 3, 4, 5 ou 7' };
                }
            } else if (withoutDDI.length === 11) {
                // Telefone móvel: 11 dígitos (2 DDD + 9 dígitos)
                // Primeiro dígito após DDD deve ser 9
                const firstDigit = withoutDDI[2];
                if (firstDigit === '9') {
                    return { valid: true };
                } else {
                    return { valid: false, error: 'Número de telefone móvel brasileiro inválido (primeiro dígito deve ser 9' };
                }
            } else {
                return { valid: false, error: 'Número de telefone brasileiro deve ter 10 (fixo) ou 11 (móvel) dígitos (sem contar o DDI 55' };
            }
        }
        
        // Validação para outros países (mínimo 10 dígitos, máximo 15 dígitos)
        if (cleaned.length >= 10 && cleaned.length <= 15) {
            return { valid: true };
        }
        
        return { valid: false, error: 'Número de telefone inválido' };
    }

    useEffect(() => {
        const t = setTimeout(async () => {
            try {
                const res = await api.get('/whatsapp/contacts', { params: search ? { search } : {} });
                setContacts(Array.isArray(res.data) ? res.data : []);
            } catch { /* silencioso */ }
            finally { setLoading(false); }
        }, 300);
        return () => clearTimeout(t);
    }, [search]);

    useEffect(() => {
        const fetchSessionsAndQueues = async () => {
            try {
                const [sessionsRes, queuesRes] = await Promise.all([
                    api.get('/whatsapp/sessions'),
                    api.get('/whatsapp/queues')
                ]);
                setSessions(Array.isArray(sessionsRes.data) ? sessionsRes.data : []);
                setQueues(Array.isArray(queuesRes.data) ? queuesRes.data : []);
            } catch { /* silencioso */ }
        };
        fetchSessionsAndQueues();
    }, []);

    const handleEditStart = (contact: Contact) => {
        setEditingId(contact.id);
        setEditValue('');
    };

    const handleEditSave = async (contact: Contact) => {
        setSavingId(contact.id);
        try {
            await api.put(`/whatsapp/contacts/${contact.id}/name`, {
                nome_personalizado: editValue.trim() || null
            });
            const res = await api.get('/whatsapp/contacts', { params: search ? { search } : {} });
            setContacts(Array.isArray(res.data) ? res.data : []);
            toast({ title: 'Nome atualizado' });
        } catch {
            toast({ title: 'Erro ao atualizar nome', variant: 'destructive' });
        } finally {
            setEditingId(null);
            setSavingId(null);
        }
    };

    const handleMigrate = async () => {
        try {
            console.log('Starting contact migration...');
            const res = await api.post('/whatsapp/contacts/migrate');
            console.log('Migration response:', res.data);
            const getRes = await api.get('/whatsapp/contacts');
            setContacts(Array.isArray(getRes.data) ? getRes.data : []);
            toast({ title: 'Contatos migrados com sucesso!' });
        } catch (error: any) {
            console.error('Migration error:', error);
            console.error('Error response:', error.response?.data);
            toast({ 
                title: 'Erro ao migrar contatos', 
                variant: 'destructive',
                description: error.response?.data?.message || error.message
            });
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Tem certeza que deseja apagar este contato?')) {
            return;
        }
        try {
            await api.delete(`/whatsapp/contacts/${id}`);
            setContacts(prev => prev.filter(c => c.id !== id));
            toast({ title: 'Contato apagado com sucesso!' });
        } catch {
            toast({ title: 'Erro ao apagar contato', variant: 'destructive' });
        }
    };

    const handleStartChat = (contact: Contact) => {
        console.log('Opening start chat modal for contact:', contact);
        setShowStartChatModal(contact);
        setSelectedSession(sessions.length > 0 ? sessions[0].id : '');
        setSelectedQueue(queues.length > 0 ? queues[0].id : null);
    };

    const handleConfirmStartChat = async () => {
        if (!showStartChatModal || !selectedSession) {
            toast({ title: 'Selecione uma conexão', variant: 'destructive' });
            return;
        }

        const isLid = showStartChatModal.phone?.includes('@lid');
        if (isLid) {
            toast({ title: 'Não é possível iniciar conversa com contatos temporários (LID). Responda a uma mensagem existente.', variant: 'destructive' });
            return;
        }
        
        setStarting(true);
        try {
            console.log('Creating/getting ticket via POST /whatsapp/tickets');
            const createRes = await api.post('/whatsapp/tickets', {
                sessionId: selectedSession,
                contactPhone: showStartChatModal.phone,
                contactName: showStartChatModal.name,
                departmentId: selectedQueue
            });
            
            const ticketId = createRes.data.id;
            console.log('Ticket ID returned from API:', ticketId);
            
            localStorage.setItem('selectTicket', ticketId);
            setShowStartChatModal(null);
            setSelectedSession('');
            setSelectedQueue(null);
            router.push('/modules/whatsapp/pages/chat');
        } catch (error: any) {
            console.error('Error starting chat:', error);
            toast({ 
                title: 'Erro ao iniciar conversa', 
                variant: 'destructive',
                description: error.response?.data?.message || error.message
            });
        } finally {
            setStarting(false);
        }
    };

    const handleCreateContact = async () => {
        if (!newPhone.trim()) {
            toast({ title: 'Digite o número do WhatsApp', variant: 'destructive' });
            return;
        }

        // Valida o número antes de enviar
        let cleanedPhone = newPhone.replace(/\D/g, '');
        if (cleanedPhone.length === 10 || cleanedPhone.length === 11) {
            cleanedPhone = '55' + cleanedPhone;
        }
        
        const validation = validatePhone(cleanedPhone);
        if (!validation.valid) {
            toast({ 
                title: 'Número de telefone inválido', 
                variant: 'destructive',
                description: validation.error 
            });
            return;
        }

        setCreating(true);
        try {
            await api.post('/whatsapp/contacts', {
                phone: newPhone,
                nome_personalizado: newName.trim() || null
            });
            const res = await api.get('/whatsapp/contacts');
            setContacts(Array.isArray(res.data) ? res.data : []);
            setShowCreateModal(false);
            setNewPhone('');
            setNewName('');
            toast({ title: 'Contato criado com sucesso!' });
        } catch (error: any) {
            toast({ 
                title: 'Erro ao criar contato', 
                variant: 'destructive',
                description: error.response?.data?.message || error.message
            });
        } finally {
            setCreating(false);
        }
    };

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-skin-text">Contatos</h1>
                    <p className="text-skin-text-muted text-sm mt-1">Contatos sincronizados das conversas.</p>
                </div>
                <div className="flex items-center gap-2">
                    <Button onClick={handleMigrate}>
                        Migrar Contatos
                    </Button>
                    <Button onClick={() => setShowCreateModal(true)}>
                        Novo Contato
                    </Button>
                </div>
            </div>

            <div className="relative w-full max-w-sm">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-skin-text-muted" />
                <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por nome ou telefone..." className="pl-8" />
            </div>

            <Card className="border-skin-border overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b border-skin-border bg-skin-surface-hover">
                            <tr>
                                {['Contato', 'Telefone', 'Vinculado', 'Última Interação', ''].map(h => (
                                    <th key={h} className="px-4 py-3 text-xs font-semibold text-skin-text-muted uppercase tracking-wide">{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-skin-border/50">
                            {loading ? (
                                <tr><td colSpan={5} className="px-4 py-12 text-center"><Loader2 className="h-6 w-6 animate-spin text-skin-text-muted mx-auto" /></td></tr>
                            ) : contacts.length === 0 ? (
                                <tr><td colSpan={5} className="px-4 py-12 text-center text-skin-text-muted opacity-40">
                                    <Users className="h-10 w-10 mx-auto mb-2" /><p className="text-xs">Nenhum contato encontrado</p>
                                </td></tr>
                            ) : contacts.map(c => (
                                <tr key={c.id} className="hover:bg-skin-surface-hover/50 transition-colors group">
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-3">
                                            <div className="h-9 w-9 rounded-full bg-slate-500 dark:bg-slate-700 border border-skin-border flex items-center justify-center flex-shrink-0 font-bold text-white text-sm">
                                                {(() => {
                                                    const displayPhone = toHumanPhone(c.phone_formatted || c.phone);
                                                    const name = c.name || displayPhone || '';
                                                    const initial = name.charAt(0).toUpperCase();
                                                    
                                                    if (c.profile_picture) {
                                                        return (
                                                            <img 
                                                                src={c.profile_picture} 
                                                                className="h-9 w-9 rounded-full object-cover" 
                                                                alt="" 
                                                                onError={(e) => {
                                                                    const img = e.target as HTMLImageElement;
                                                                    img.style.display = 'none';
                                                                    const parent = img.parentElement;
                                                                    if (parent) {
                                                                        parent.innerHTML = initial;
                                                                    }
                                                                }}
                                                            />
                                                        );
                                                    } else {
                                                        return initial;
                                                    }
                                                })()}
                                            </div>
                                            {editingId === c.id ? (
                                                <div className="flex items-center gap-2">
                                                    <Input
                                                        value={editValue}
                                                        onChange={(e) => setEditValue(e.target.value)}
                                                        placeholder="Nome personalizado..."
                                                        className="max-w-xs"
                                                    />
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        onClick={() => handleEditSave(c)}
                                                        disabled={savingId === c.id}
                                                    >
                                                        {savingId === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                                                    </Button>
                                                </div>
                                            ) : (
                                                <span className="font-medium text-skin-text">{c.name}</span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-1.5 text-skin-text-muted">
                                            <Phone className="h-3.5 w-3.5" />
                                            <span className="text-xs">{toHumanPhone(c.phone_formatted || c.phone)}</span>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3">
                                        {c.cliente_id ? (
                                            <div className="flex items-center gap-1 text-xs text-primary">
                                                <Link2 className="h-3.5 w-3.5" />
                                                <span>Vinculado</span>
                                            </div>
                                        ) : (
                                            <span className="text-xs text-skin-text-muted">—</span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 text-xs text-skin-text-muted">
                                        {c.last_interaction ? new Date(c.last_interaction).toLocaleDateString() : '—'}
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-1">
                                            {editingId !== c.id && (
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity"
                                                    onClick={() => handleEditStart(c)}
                                                >
                                                    <Edit2 className="h-3.5 w-3.5" />
                                                </Button>
                                            )}
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity text-red-600 hover:text-red-700 hover:bg-red-50"
                                                onClick={() => handleDelete(c.id)}
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                            <Button 
                                                variant="ghost" 
                                                size="icon" 
                                                className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity"
                                                onClick={() => handleStartChat(c)}
                                            >
                                                <MessageCircle className="h-3.5 w-3.5 text-primary" />
                                            </Button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>

            {showCreateModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl w-full max-w-md p-6">
                        <h2 className="text-xl font-bold mb-4 text-skin-text">Novo Contato WhatsApp</h2>
                        
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-skin-text mb-1">Número WhatsApp</label>
                                <Input 
                                    value={newPhone}
                                    onChange={(e) => setNewPhone(e.target.value)}
                                    placeholder="Ex: 61999999999"
                                    autoFocus
                                />
                                <p className="text-xs text-skin-text-muted mt-1">O DDI +55 será adicionado automaticamente</p>
                            </div>
                            
                            <div>
                                <label className="block text-sm font-medium text-skin-text mb-1">Nome (opcional)</label>
                                <Input 
                                    value={newName}
                                    onChange={(e) => setNewName(e.target.value)}
                                    placeholder="Nome do contato"
                                />
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 mt-6">
                            <Button 
                                variant="ghost"
                                onClick={() => setShowCreateModal(false)}
                                disabled={creating}
                            >
                                Cancelar
                            </Button>
                            <Button 
                                onClick={handleCreateContact}
                                disabled={creating}
                            >
                                {creating ? (
                                    <div className="flex items-center gap-2">
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Criando...
                                    </div>
                                ) : 'Criar Contato'}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {showStartChatModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl w-full max-w-md p-6">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-xl font-bold text-skin-text">Iniciar Conversa</h2>
                            <Button 
                                variant="ghost" 
                                size="icon" 
                                onClick={() => setShowStartChatModal(null)}
                                className="h-8 w-8"
                            >
                                <X className="h-4 w-4" />
                            </Button>
                        </div>
                        
                        {(() => {
                            const displayPhone = toHumanPhone(showStartChatModal.phone_formatted || showStartChatModal.phone);
                            const name = showStartChatModal.name || displayPhone || '';
                            const initial = name.charAt(0).toUpperCase();

                            return (
                                <div className="mb-4 p-3 bg-skin-surface-hover rounded-lg border border-skin-border">
                                    <div className="flex items-center gap-3">
                                        <div className="h-10 w-10 rounded-full bg-slate-500 dark:bg-slate-700 border border-skin-border flex items-center justify-center font-bold text-white text-base">
                                            {showStartChatModal.profile_picture ? (
                                                <img
                                                    src={showStartChatModal.profile_picture}
                                                    className="h-10 w-10 rounded-full object-cover"
                                                    alt=""
                                                    onError={(e) => {
                                                        const img = e.target as HTMLImageElement;
                                                        img.style.display = 'none';
                                                        const parent = img.parentElement;
                                                        if (parent) {
                                                            parent.innerHTML = initial;
                                                        }
                                                    }}
                                                />
                                            ) : initial}
                                        </div>
                                        <div>
                                            <div className="font-medium text-skin-text">{showStartChatModal.name}</div>
                                            <div className="text-xs text-skin-text-muted">{displayPhone}</div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}
                        
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-skin-text mb-1">Conexão (Sessão)</label>
                                <Select value={selectedSession} onValueChange={setSelectedSession}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Selecione uma conexão" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {sessions.filter(s => s.status === 'connected').map(session => (
                                            <SelectItem key={session.id} value={session.id}>
                                                {session.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {sessions.filter(s => s.status === 'connected').length === 0 && (
                                    <p className="text-xs text-amber-600 mt-1">Nenhuma conexão disponível</p>
                                )}
                            </div>
                            
                            <div>
                                <label className="block text-sm font-medium text-skin-text mb-1">Fila</label>
                                <Select value={selectedQueue || ''} onValueChange={(val) => setSelectedQueue(val || null)}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Selecione uma fila (opcional)" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {queues.map(queue => (
                                            <SelectItem key={queue.id} value={queue.id}>
                                                {queue.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 mt-6">
                            <Button 
                                variant="ghost"
                                onClick={() => setShowStartChatModal(null)}
                                disabled={starting}
                            >
                                Cancelar
                            </Button>
                            <Button 
                                onClick={handleConfirmStartChat}
                                disabled={starting || !selectedSession}
                            >
                                {starting ? (
                                    <div className="flex items-center gap-2">
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Iniciando...
                                    </div>
                                ) : 'Iniciar Conversa'}
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
