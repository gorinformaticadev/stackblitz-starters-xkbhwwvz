import { useState, useEffect, useRef } from 'react';
import { useMessageStore } from '../../stores/message.store';
import { useConversationStore } from '../../stores/conversation.store';
import { messageService } from '../../services/message.service';
import { MessageRenderer } from '../messages/MessageRenderer';

interface MessageReactionsListProps {
    reactions?: Record<string, string> | null;
    isFromMe: boolean;
    messages: any[];
}

const MessageReactionsList: React.FC<MessageReactionsListProps> = ({ reactions, isFromMe, messages }) => {
    if (!reactions) return null;

    const parsedReactions = typeof reactions === 'string' ? JSON.parse(reactions) : reactions;
    if (!parsedReactions || typeof parsedReactions !== 'object') return null;

    const reactionEntries = Object.entries(parsedReactions);
    if (reactionEntries.length === 0) return null;

    const emojiGroups = new Map<string, string[]>();
    reactionEntries.forEach(([senderJid, emoji]: any) => {
        if (!emoji) return;
        const senders = emojiGroups.get(emoji) || [];
        senders.push(senderJid);
        emojiGroups.set(emoji, senders);
    });

    if (emojiGroups.size === 0) return null;

    const getReactionTooltip = () => {
        return reactionEntries.map(([senderJid, emoji]: any) => {
            let name = 'Contato';
            if (senderJid) {
                const normalizedSender = senderJid.replace(/:\d+(?=@)/, "");
                const senderMsg = messages.find((m: any) => 
                    m.senderJid?.replace(/:\d+(?=@)/, "") === normalizedSender || 
                    m.participant_jid?.replace(/:\d+(?=@)/, "") === normalizedSender
                );
                if (senderMsg) {
                    name = senderMsg.is_from_me ? 'Você' : (senderMsg.participant_name || 'Contato');
                } else if (senderJid.includes('@s.whatsapp.net')) {
                    name = senderJid.split('@')[0];
                }
            }
            return `${name}: ${emoji}`;
        }).join('\n');
    };

    return (
        <div 
            className={`absolute -bottom-2.5 z-10 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full shadow-sm select-none cursor-default text-[12px] leading-none border ${
                isFromMe
                    ? 'bg-emerald-600 border-emerald-500 text-white right-3'
                    : 'bg-white dark:bg-slate-800 border-slate-200/60 dark:border-slate-700/60 text-slate-800 dark:text-slate-100 left-3'
            }`}
            title={getReactionTooltip()}
        >
            {Array.from(emojiGroups.keys()).map(emoji => (
                <span key={emoji}>{emoji}</span>
            ))}
            {reactionEntries.length > 1 && (
                <span className={`text-[9px] font-bold ml-0.5 ${
                    isFromMe ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'
                }`}>{reactionEntries.length}</span>
            )}
        </div>
    );
};

export const MessageList: React.FC = () => {
    const { messages, isLoading } = useMessageStore();
    const { selectedConversation } = useConversationStore();
    const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setActiveMenuId(null);
            }
        };
        if (activeMenuId) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [activeMenuId]);

    const handleReact = async (messageId: string, emoji: string | null) => {
        if (!selectedConversation) return;
        try {
            await messageService.reactToMessage(selectedConversation.id, messageId, emoji);
            setActiveMenuId(null);
        } catch (error) {
            console.error('Failed to react to message:', error);
        }
    };

    const getHasReactions = (reactions: any) => {
        if (!reactions) return false;
        try {
            const parsed = typeof reactions === 'string' ? JSON.parse(reactions) : reactions;
            return parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0;
        } catch {
            return false;
        }
    };

    if (isLoading) {
        return (
            <div className="flex justify-center items-center h-full">
                <span className="text-sm text-slate-500">Carregando mensagens...</span>
            </div>
        );
    }

    if (messages.length === 0) {
        return (
            <div className="flex justify-center p-8">
                <div className="bg-slate-200/50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 px-4 py-2 rounded-lg text-sm text-center max-w-sm">
                    Nenhuma mensagem nesta conversa ainda.
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-2 relative">
            {messages.map(msg => {
                if (msg.type === 'system' || msg.type === 'revoke') {
                    return <MessageRenderer key={msg.id} message={msg} />;
                }
                
                return (
                    <div 
                        key={msg.id} 
                        className={`flex ${msg.is_from_me ? 'justify-end' : 'justify-start'} mb-1 group`}
                    >
                        <div className={`flex items-center gap-2 ${msg.is_from_me ? 'flex-row-reverse' : 'flex-row'}`}>
                            <div className={`relative max-w-[85%] rounded-2xl px-4 py-2 pb-3 shadow-sm ${
                                msg.is_from_me 
                                    ? 'bg-emerald-500 text-white rounded-br-sm' 
                                    : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-bl-sm border border-slate-100 dark:border-slate-700/50'
                            }`}>
                                <MessageRenderer message={msg} />
                                
                                <MessageReactionsList reactions={msg.reactions} isFromMe={msg.is_from_me} messages={messages} />

                                <div className={`text-[10px] mt-1 text-right flex items-center justify-end gap-1 ${
                                    msg.is_from_me ? 'text-emerald-100' : 'text-slate-400'
                                }`}>
                                    {new Date(msg.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                                    {msg.is_from_me && (
                                        <span className="ml-1">✓</span>
                                    )}
                                </div>
                            </div>

                            {/* Hover Reaction Trigger Button */}
                            <div className={`relative ${activeMenuId === msg.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} transition-opacity duration-200 flex items-center`}>
                                <button 
                                    onClick={() => setActiveMenuId(activeMenuId === msg.id ? null : msg.id)}
                                    className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-350 transition-colors shadow-sm bg-white dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800/80"
                                    title="Reagir"
                                >
                                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                </button>

                                {activeMenuId === msg.id && (
                                    <div 
                                        ref={menuRef}
                                        className={`absolute z-[99] flex items-center gap-1.5 p-1.5 rounded-full bg-white dark:bg-slate-900 shadow-xl border border-slate-200/60 dark:border-slate-800/90 top-full mt-1 ${
                                            msg.is_from_me ? 'right-0' : 'left-0'
                                        }`}
                                    >
                                        {['👍', '❤️', '😂', '😮', '😢', '🙏'].map(emoji => (
                                            <button
                                                key={emoji}
                                                onClick={() => handleReact(msg.id, emoji)}
                                                className="hover:scale-125 transition-transform duration-100 text-base p-1"
                                            >
                                                {emoji}
                                            </button>
                                        ))}
                                        {getHasReactions(msg.reactions) && (
                                            <button
                                                onClick={() => handleReact(msg.id, null)}
                                                className="p-1 text-slate-400 hover:text-red-500 dark:text-slate-500 dark:hover:text-red-400 transition-colors text-[11px]"
                                                title="Remover Reação"
                                            >
                                                🗑️
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
};
