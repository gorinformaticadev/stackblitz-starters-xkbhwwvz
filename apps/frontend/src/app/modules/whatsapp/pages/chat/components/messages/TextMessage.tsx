import React from 'react';
import { IMessage } from '../../types/chat.types';
import { useMessageStore } from '../../stores/message.store';

interface MessageProps {
    message: IMessage;
}

export const TextMessage: React.FC<MessageProps> = ({ message }) => {
    const messages = useMessageStore(s => s.messages);
    return (
        <div className="flex flex-col gap-1 text-[15px] break-words whitespace-pre-wrap">
            {message.quoted_message_id && (
                <div 
                    className={`p-2 rounded-lg border-l-4 text-xs cursor-pointer select-none transition-colors mb-1 ${
                        message.is_from_me 
                            ? 'bg-black/10 border-white/40 text-white/95 hover:bg-black/15' 
                            : 'bg-black/[0.04] dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
                    }`}
                    style={message.is_from_me ? undefined : { borderLeftColor: 'var(--color-primary)' }}
                    onClick={() => {
                        const targetEl = document.querySelector(`[data-chat-message-id="${message.quoted_message_id}"]`);
                        if (targetEl) {
                            targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            targetEl.classList.add('bg-amber-100/30', 'dark:bg-amber-500/10');
                            setTimeout(() => {
                                targetEl.classList.remove('bg-amber-100/30', 'dark:bg-amber-500/10');
                            }, 1500);
                        }
                    }}
                >
                    <div className={`font-bold mb-0.5 ${message.is_from_me ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`}>
                        {(() => {
                            const targetMsg = messages.find(m => m.id === message.quoted_message_id);
                            if (targetMsg) {
                                return targetMsg.is_from_me ? 'Você' : (targetMsg.participant_name || 'Contato');
                            }
                            return 'Mensagem Respondida';
                        })()}
                    </div>
                    <div className="line-clamp-2 break-words max-h-[36px] overflow-hidden opacity-95">
                        {message.quoted_content || '[Mensagem]'}
                    </div>
                </div>
            )}
            <div>
                {message.content}
            </div>
        </div>
    );
};
