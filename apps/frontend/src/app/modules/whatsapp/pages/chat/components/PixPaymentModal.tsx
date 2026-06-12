import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useUiStore } from '../stores/ui.store';
import { useConversationStore } from '../stores/conversation.store';
import api from '@/lib/api';
import { Loader2, QrCode } from 'lucide-react';

export function PixPaymentModal() {
    const { pixModalOpen, setPixModalOpen } = useUiStore();
    const selected = useConversationStore(s => s.selectedConversation);
    const [pixKey, setPixKey] = useState('');
    const [keyType, setKeyType] = useState('CPF');
    const [merchantName, setMerchantName] = useState('');
    const [amount, setAmount] = useState('');
    const [messageText, setMessageText] = useState('Olá! Efetue o pagamento através do botão abaixo.');
    const [loading, setLoading] = useState(false);

    const handleClose = () => {
        setPixModalOpen(false);
        setPixKey('');
        setMerchantName('');
        setAmount('');
    };

    const handleSendPix = async () => {
        if (!selected || !pixKey.trim() || !merchantName.trim() || !amount.trim()) return;
        setLoading(true);
        try {
            await api.post(`/whatsapp/tickets/${selected.id}/messages`, {
                content: messageText,
                options: {
                    pixPayment: {
                        pixKey: pixKey.trim(),
                        keyType: keyType,
                        merchantName: merchantName.trim(),
                        amount: parseFloat(amount.replace(',', '.'))
                    }
                }
            });
            handleClose();
        } catch (err) {
            console.error('Erro ao enviar cobrança PIX', err);
            alert('Erro ao enviar cobrança PIX.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={pixModalOpen} onOpenChange={handleClose}>
            <DialogContent className="sm:max-w-[400px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
                        <QrCode className="h-5 w-5 text-emerald-500" />
                        Enviar Cobrança Nativa Pix
                    </DialogTitle>
                </DialogHeader>

                <div className="py-4 space-y-4 max-h-[70vh] overflow-y-auto custom-scrollbar px-1">
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Mensagem Inicial</label>
                        <textarea 
                            value={messageText}
                            onChange={e => setMessageText(e.target.value)}
                            placeholder="Mensagem a ser enviada..."
                            rows={2}
                            className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none text-slate-800 dark:text-slate-200 resize-none"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Valor (R$)</label>
                            <input 
                                type="number"
                                step="0.01"
                                value={amount}
                                onChange={e => setAmount(e.target.value)}
                                placeholder="0.00"
                                className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none text-slate-800 dark:text-slate-200"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Tipo da Chave</label>
                            <select 
                                value={keyType}
                                onChange={e => setKeyType(e.target.value)}
                                className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none text-slate-800 dark:text-slate-200"
                            >
                                <option value="CPF">CPF</option>
                                <option value="CNPJ">CNPJ</option>
                                <option value="EMAIL">E-mail</option>
                                <option value="PHONE">Telefone</option>
                                <option value="EVP">Chave Aleatória (EVP)</option>
                            </select>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Chave PIX</label>
                        <input 
                            type="text"
                            value={pixKey}
                            onChange={e => setPixKey(e.target.value)}
                            placeholder="Chave..."
                            className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none text-slate-800 dark:text-slate-200"
                        />
                    </div>

                    <div className="space-y-2">
                        <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Nome do Beneficiário</label>
                        <input 
                            type="text"
                            value={merchantName}
                            onChange={e => setMerchantName(e.target.value)}
                            placeholder="Ex: João da Silva..."
                            className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none text-slate-800 dark:text-slate-200"
                        />
                    </div>

                    <button
                        onClick={handleSendPix}
                        disabled={loading || !pixKey.trim() || !merchantName.trim() || !amount}
                        className="w-full mt-2 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white rounded-xl font-medium shadow-sm transition-all flex items-center justify-center disabled:opacity-50"
                    >
                        {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Enviar Pagamento Nativo'}
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
