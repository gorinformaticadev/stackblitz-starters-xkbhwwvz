import React from 'react';
import { IMessage } from '../../types/chat.types';

interface MessageProps {
    message: IMessage;
}

export const AudioMessage: React.FC<MessageProps> = ({ message }) => {
    return (
        <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-100 dark:bg-slate-800">
            <div className="h-8 w-8 rounded-full bg-emerald-500 flex items-center justify-center text-white shrink-0">
                ▶
            </div>
            <div className="flex-1 h-1 bg-slate-300 dark:bg-slate-600 rounded-full w-24"></div>
            <span className="text-xs text-slate-500">0:00</span>
        </div>
    );
};

export const SystemMessage: React.FC<MessageProps> = ({ message }) => {
    return (
        <div className="text-center my-2">
            <span className="text-xs bg-slate-200/50 dark:bg-slate-800 text-slate-500 px-3 py-1 rounded-full">
                {message.content}
            </span>
        </div>
    );
};
