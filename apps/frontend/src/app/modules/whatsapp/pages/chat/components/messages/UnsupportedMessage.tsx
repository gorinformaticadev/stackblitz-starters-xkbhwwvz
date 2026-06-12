import React from 'react';
import { IMessage } from '../../types/chat.types';

interface MessageProps {
    message: IMessage;
}

export const UnsupportedMessage: React.FC<MessageProps> = ({ message }) => {
    const isFromMe = message.is_from_me;

    return (
        <div className={`flex items-start gap-2.5 px-3 py-2 rounded-lg border ${
            isFromMe
                ? 'bg-white/10 border-white/20 text-white/70'
                : 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-700 text-amber-700 dark:text-amber-300'
        }`}>
            <span className="text-lg leading-none mt-0.5">⚠️</span>
            <div className="flex flex-col min-w-0">
                <span className="text-sm font-medium">Mensagem não suportada</span>
                <span className={`text-xs mt-0.5 ${isFromMe ? 'text-white/50' : 'text-amber-600/70 dark:text-amber-400/70'}`}>
                    Alguns conteúdos desta mensagem não podem ser exibidos.
                </span>
            </div>
        </div>
    );
};
