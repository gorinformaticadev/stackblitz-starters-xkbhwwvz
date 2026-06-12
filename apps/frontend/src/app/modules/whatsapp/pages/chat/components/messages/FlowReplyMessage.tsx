import React from 'react';
import { IMessage } from '../../types/chat.types';
import { TextMessage } from './TextMessage';

interface MessageProps {
    message: IMessage;
}

export const FlowReplyMessage: React.FC<MessageProps> = ({ message }) => {
    // Resiliência: payload ausente → fallback
    if (!message.payload) {
        return <TextMessage message={{ ...message, content: message.content || '[Formulário respondido]' }} />;
    }

    const isFromMe = message.is_from_me;

    return (
        <div className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border ${
            isFromMe
                ? 'bg-white/10 border-white/20 text-white'
                : 'bg-indigo-50 dark:bg-indigo-900/20 border-indigo-200 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200'
        }`}>
            <span className="text-lg">📋</span>
            <div className="flex flex-col min-w-0">
                <span className="text-sm font-medium">Formulário respondido</span>
                <span className={`text-xs mt-0.5 ${isFromMe ? 'text-white/60' : 'text-indigo-500/80 dark:text-indigo-400/70'}`}>
                    Dados enviados com sucesso
                </span>
            </div>
        </div>
    );
};
