import React from 'react';
import { IMessage } from '../../types/chat.types';

interface MessageProps {
    message: IMessage;
}

export const SystemMessage: React.FC<MessageProps> = ({ message }) => {
    return (
        <div className="text-center my-2 w-full flex justify-center">
            <span className="text-xs bg-slate-200/50 dark:bg-slate-800 text-slate-500 px-3 py-1 rounded-full">
                {message.content}
            </span>
        </div>
    );
};
