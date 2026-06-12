import React from 'react';
import { IConversation } from '../../types/chat.types';
import { useConversationStore } from '../../stores/conversation.store';
import { useUiStore } from '../../stores/ui.store';
import { normalizePhoneNumber } from '../../utils/formatters';
import { Image as ImageIcon, Video, Mic, FileText } from 'lucide-react';

const renderLastMessage = (lastMsg?: string) => {
    if (!lastMsg) return <span className="italic text-slate-400">Nenhuma mensagem</span>;
    
    const match = lastMsg.match(/^\[(Imagem|Vídeo|Áudio|Documento|Arquivo)\]\s*(.*)$/i);
    if (!match) {
        return <span>{lastMsg}</span>;
    }
    
    const type = match[1].toLowerCase();
    const cleanText = match[2].trim();
    
    if (type === 'imagem') {
        return (
            <span className="flex items-center gap-1">
                <ImageIcon className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                <span className="truncate">{cleanText || 'Foto'}</span>
            </span>
        );
    }
    if (type === 'vídeo' || type === 'video') {
        return (
            <span className="flex items-center gap-1">
                <Video className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                <span className="truncate">{cleanText || 'Vídeo'}</span>
            </span>
        );
    }
    if (type === 'áudio' || type === 'audio') {
        return (
            <span className="flex items-center gap-1">
                <Mic className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                <span className="truncate">{cleanText || 'Áudio'}</span>
            </span>
        );
    }
    if (type === 'documento' || type === 'arquivo') {
        return (
            <span className="flex items-center gap-1">
                <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                <span className="truncate">{cleanText || 'Documento'}</span>
            </span>
        );
    }
    
    return <span>{lastMsg}</span>;
};

interface ConversationItemProps {
    conversation: IConversation;
}

export const ConversationItem: React.FC<ConversationItemProps> = ({ conversation }) => {
    const { selectedConversation, setSelectedConversation } = useConversationStore();
    const isSelected = selectedConversation?.id === conversation.id;

    // Use current functions from page.tsx logic
    const displayName = conversation.contact_name || normalizePhoneNumber(conversation.contact_phone) || 'Sem nome';
    const displayPhone = normalizePhoneNumber(conversation.contact_phone);
    const initial = displayName.charAt(0).toUpperCase();

    return (
        <div 
            onClick={() => setSelectedConversation(conversation)}
            className={`
                group flex items-center p-3 sm:p-4 mb-1.5 sm:mb-2 rounded-2xl cursor-pointer transition-all duration-300 relative border overflow-hidden
                ${isSelected 
                    ? 'bg-gradient-to-br from-emerald-500/10 to-teal-500/5 dark:from-emerald-500/15 dark:to-teal-500/5 border-emerald-500/20 dark:border-emerald-500/30 shadow-sm' 
                    : 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/40 hover:border-emerald-500/10 dark:hover:border-emerald-500/20 hover:shadow-sm'
                }
            `}
        >
            <div className={`h-11 w-11 rounded-full flex items-center justify-center border transition-transform duration-300 font-bold text-white text-sm shrink-0 ${
                isSelected ? 'border-emerald-400 scale-105' : 'border-slate-200 dark:border-slate-800'
            } bg-slate-500 dark:bg-slate-700 overflow-hidden shadow-sm`}>
                {conversation.profile_picture ? (
                    <img 
                        src={conversation.profile_picture} 
                        className="h-full w-full object-cover" 
                        alt="" 
                        onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            target.onerror = null;
                            target.style.display = 'none';
                            if (target.nextElementSibling) {
                                (target.nextElementSibling as HTMLElement).style.display = 'flex';
                            }
                        }}
                    />
                ) : (
                    <span className="text-sm font-semibold">{initial}</span>
                )}
            </div>

            <div className="ml-3 flex-1 min-w-0">
                <div className="flex justify-between items-start mb-0.5">
                    <span className={`font-semibold truncate text-sm transition-colors duration-300 ${
                        isSelected 
                            ? 'text-emerald-700 dark:text-emerald-400' 
                            : 'text-slate-700 dark:text-slate-200 group-hover:text-emerald-600 dark:group-hover:text-emerald-400'
                    }`}>
                        {displayName}
                    </span>
                    <span className={`text-[10px] sm:text-xs whitespace-nowrap ml-2 font-medium ${
                        conversation.unreadCount > 0 
                            ? 'text-emerald-600 dark:text-emerald-400' 
                            : 'text-slate-400/80 dark:text-slate-500'
                    }`}>
                        {conversation.last_message_time ? new Date(conversation.last_message_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : ''}
                    </span>
                </div>
                
                <div className="flex justify-between items-center mt-1">
                    <p className={`text-xs truncate flex-1 leading-relaxed ${
                        isSelected ? 'text-emerald-600/80 dark:text-emerald-400/80 font-medium' : 'text-slate-500 dark:text-slate-400'
                    }`}>
                        {renderLastMessage(conversation.last_message)}
                    </p>
                    {conversation.unreadCount > 0 && (
                        <div className="bg-emerald-500 dark:bg-emerald-400 text-white dark:text-emerald-950 rounded-full h-5 w-5 sm:h-5 sm:w-5 flex items-center justify-center text-[10px] sm:text-xs font-bold shadow-sm ml-2 shrink-0 animate-in zoom-in">
                            {conversation.unreadCount}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
