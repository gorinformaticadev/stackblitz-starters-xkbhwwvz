import React from 'react';
import { IMessage } from '../../types/chat.types';
import { TextMessage } from './TextMessage';

interface MessageProps {
    message: IMessage;
}

export const PollMessage: React.FC<MessageProps> = ({ message }) => {
    // Resiliência: payload ausente → fallback com label
    if (!message.payload) {
        return <TextMessage message={{ ...message, content: message.content || '[Enquete]' }} />;
    }

    const { name, options = [], selectableOptionsCount } = message.payload;
    const isFromMe = message.is_from_me;
    const allowsMultiple = typeof selectableOptionsCount === 'number' && selectableOptionsCount !== 1;

    return (
        <div className="flex flex-col gap-2 min-w-[200px]">
            {/* Cabeçalho */}
            <div className={`flex items-center gap-2 text-xs font-semibold uppercase tracking-wide ${
                isFromMe ? 'text-white/70' : 'text-slate-500 dark:text-slate-400'
            }`}>
                <span>📊</span>
                <span>Enquete{allowsMultiple ? ' · Múltipla escolha' : ''}</span>
            </div>

            {/* Pergunta */}
            {name && (
                <div className="text-[15px] font-medium break-words">{name}</div>
            )}

            {/* Opções (visuais, não interativas — estado real fica no WhatsApp) */}
            <div className={`flex flex-col gap-1.5 pt-1 mt-0.5 border-t ${
                isFromMe ? 'border-white/20' : 'border-slate-200 dark:border-slate-600'
            }`}>
                {options.map((opt, i) => (
                    <div
                        key={i}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm border ${
                            isFromMe
                                ? 'border-white/20 text-white/80'
                                : 'border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-400'
                        }`}
                    >
                        <span className={`w-4 h-4 rounded-full border-2 flex-shrink-0 ${
                            isFromMe ? 'border-white/50' : 'border-slate-400 dark:border-slate-500'
                        }`} />
                        <span className="break-words">{opt}</span>
                    </div>
                ))}
            </div>

            <div className={`text-xs ${isFromMe ? 'text-white/50' : 'text-slate-400 dark:text-slate-500'}`}>
                Vote no WhatsApp
            </div>
        </div>
    );
};
