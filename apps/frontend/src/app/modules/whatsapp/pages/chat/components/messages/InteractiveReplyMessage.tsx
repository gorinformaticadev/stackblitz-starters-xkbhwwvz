import React from 'react';
import { IMessage } from '../../types/chat.types';
import { TextMessage } from './TextMessage';

interface MessageProps {
    message: IMessage;
}

export const InteractiveReplyMessage: React.FC<MessageProps> = ({ message }) => {
    // Resiliência: payload ausente → fallback
    if (!message.payload) {
        return <TextMessage message={message} />;
    }

    const { displayText, selectedId } = message.payload;
    const label = displayText || selectedId || message.content || '[Resposta]';
    const isFromMe = message.is_from_me;

    return (
        <div className={`flex items-start gap-2.5 px-3 py-2 rounded-lg border ${
            isFromMe
                ? 'bg-white/10 border-white/20 text-white'
                : 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
        }`}>
            <span className="text-lg leading-none mt-0.5">✓</span>
            <div className="flex flex-col min-w-0">
                <span className="text-sm font-medium break-words">{label}</span>
                <span className={`text-xs mt-0.5 ${isFromMe ? 'text-white/60' : 'text-emerald-600/70 dark:text-emerald-400/70'}`}>
                    Resposta ao botão
                </span>
            </div>
        </div>
    );
};
