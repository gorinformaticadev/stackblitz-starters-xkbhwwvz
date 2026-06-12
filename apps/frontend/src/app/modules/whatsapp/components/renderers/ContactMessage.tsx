import React, { useState, useEffect } from 'react';
import api from '@/lib/api';
import { useConversationStore } from '../../pages/chat/stores/conversation.store';
import { Phone, Copy, MessageSquare, UserPlus, Check } from 'lucide-react';

interface ContactMessageProps {
  payload: {
    name: string;
    phone: string;
    email?: string;
    company?: string;
    jobTitle?: string;
    vcard?: string;
  };
}

const extractPhoneFromVcardLocal = (vcardText: string): string => {
  if (!vcardText) return '';
  
  // 1. Tenta extrair o waid com regex
  const waidMatch = /waid=(\d+)/i.exec(vcardText);
  if (waidMatch && waidMatch[1]) {
    return waidMatch[1];
  }
  
  // 2. Fallback TEL scan
  const lines = vcardText.split(/\r?\n/);
  for (const line of lines) {
    const cleanLine = line.trim();
    if (/(?:^|\.)TEL\b/i.test(cleanLine)) {
      const colonIdx = cleanLine.indexOf(':');
      if (colonIdx !== -1) {
        return cleanLine.substring(colonIdx + 1).replace(/\D/g, '');
      }
    }
  }
  return '';
};

export default function ContactMessage({ payload }: { payload: any }) {
  const { name, phone, email, company, jobTitle, vcard } = payload;
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [contactExists, setContactExists] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Extrai o telefone limpo
  const cleanedPhone = phone?.replace(/\D/g, '') || (vcard ? extractPhoneFromVcardLocal(vcard) : '');

  // Verifica se o contato já existe no banco
  useEffect(() => {
    const checkContact = async () => {
      if (!cleanedPhone) return;
      try {
        const res = await api.get('/whatsapp/contacts', { params: { search: cleanedPhone } });
        if (res.data && res.data.length > 0) {
          // Verifica se encontrou match exato de telefone normalizado
          const match = res.data.find((c: any) => c.phone_normalized === cleanedPhone || c.phone?.replace(/\D/g, '') === cleanedPhone);
          if (match) {
            setContactExists(true);
          }
        }
      } catch (err) {
        console.error('Erro ao verificar contato:', err);
      }
    };
    checkContact();
  }, [cleanedPhone]);

  const handleSaveContact = async () => {
    if (!vcard) {
      setError('Dados do contato indisponíveis.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.post('/whatsapp/contacts/from-vcard', { vcard });
      setSaved(true);
      setContactExists(true);
    } catch (err: any) {
      console.error(err);
      setError(err?.response?.data?.message || 'Erro ao salvar contato.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyContact = () => {
    if (cleanedPhone) {
      navigator.clipboard.writeText(`${name || 'Contato'} - ${cleanedPhone}`);
      alert('Informações do contato copiadas!');
    }
  };

  const handleStartChat = () => {
    if (!cleanedPhone) return;
    
    // Tenta achar a conversa correspondente na store local
    const conversations = useConversationStore.getState().conversations;
    const match = conversations.find((c: any) => {
      const cPhone = (c.contact_phone || c.contactPhone || '').replace(/\D/g, '');
      return cPhone === cleanedPhone;
    });

    if (match) {
      useConversationStore.getState().setSelectedConversation(match);
    } else {
      alert('Esta conversa não está ativa na barra lateral. Para iniciar um chat com este contato, acesse a aba "Contatos" e clique no ícone de chat.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: '240px', maxWidth: '300px' }} className="p-1 select-none">
      {/* Contact Profile Header */}
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center border border-slate-200/80 dark:border-slate-700 text-slate-500 font-bold shrink-0">
          👤
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate" title={name}>
            {name || "Contato"}
          </h4>
          <p className="text-xs text-slate-400 dark:text-slate-500 font-medium mt-0.5 flex items-center gap-1">
            <Phone className="h-3 w-3" />
            {cleanedPhone}
          </p>
        </div>
      </div>
      
      {/* Extra Info (Email, Cargo, Empresa) */}
      {(email || company || jobTitle) && (
        <div className="text-[11px] text-slate-400 dark:text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-2 flex flex-col gap-1 font-medium">
          {company && <div className="truncate">🏢 {company}</div>}
          {jobTitle && <div className="truncate">💼 {jobTitle}</div>}
          {email && <div className="truncate">✉️ {email}</div>}
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="text-[11px] text-rose-500 font-semibold mt-1 bg-rose-500/10 p-1.5 rounded-lg border border-rose-500/20">
          ⚠️ {error}
        </div>
      )}
      
      {/* Action Buttons */}
      <div className="flex gap-2 mt-2 border-t border-slate-100 dark:border-slate-800 pt-2.5">
        
        {/* Adicionar Contact Button (Shown only if it does not exist) */}
        {!contactExists && (
          <button 
            onClick={handleSaveContact}
            disabled={saving || saved}
            className="flex-1 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg font-semibold text-xs transition-all duration-200 flex items-center justify-center gap-1 shadow-sm disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {saving ? (
              'Salvando...'
            ) : saved ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Salvo ✓
              </>
            ) : (
              <>
                <UserPlus className="h-3.5 w-3.5" />
                Adicionar
              </>
            )}
          </button>
        )}

        {/* Conversar Button */}
        <button 
          onClick={handleStartChat}
          className="flex-1 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg font-semibold text-xs transition-all duration-200 flex items-center justify-center gap-1 border border-slate-200/50 dark:border-slate-700/50"
        >
          <MessageSquare className="h-3.5 w-3.5 text-emerald-500" />
          Conversar
        </button>

        {/* Copiar Button */}
        <button 
          onClick={handleCopyContact}
          className="px-2 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg font-semibold text-xs transition-all duration-200 flex items-center justify-center border border-slate-200/50 dark:border-slate-700/50"
          title="Copiar informações"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
