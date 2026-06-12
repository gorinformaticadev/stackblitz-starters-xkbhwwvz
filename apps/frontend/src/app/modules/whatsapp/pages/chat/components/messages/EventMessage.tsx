import React from 'react';
import { IMessage } from '../../types/chat.types';
import { TextMessage } from './TextMessage';

interface MessageProps {
    message: IMessage;
}

function formatEventDate(startTime?: string): string {
    if (!startTime) return '';
    try {
        const ts = Number(startTime) * 1000;
        if (isNaN(ts)) return '';
        return new Intl.DateTimeFormat('pt-BR', {
            weekday: 'short',
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
        }).format(new Date(ts));
    } catch {
        return '';
    }
}

function formatReminder(offsetSec?: string | null): string {
    if (!offsetSec) return '';
    const sec = Number(offsetSec);
    if (isNaN(sec)) return '';
    if (sec >= 3600) return `${Math.round(sec / 3600)}h antes`;
    if (sec >= 60) return `${Math.round(sec / 60)}min antes`;
    return `${sec}s antes`;
}

export const EventMessage: React.FC<MessageProps> = ({ message }) => {
    // Resiliência: payload ausente → fallback
    if (!message.payload) {
        return <TextMessage message={message} />;
    }

    const { name, startTime, isCanceled, hasReminder, reminderOffsetSec } = message.payload;
    const isFromMe = message.is_from_me;
    const dateStr = formatEventDate(startTime);
    const reminderStr = hasReminder ? formatReminder(reminderOffsetSec) : null;

    return (
        <div className="flex flex-col gap-2 min-w-[200px]">
            {/* Cabeçalho */}
            <div className={`flex items-center gap-2 ${
                isFromMe ? 'text-white/70' : 'text-slate-500 dark:text-slate-400'
            }`}>
                <span className="text-lg">📅</span>
                <span className="text-xs font-semibold uppercase tracking-wide">Evento</span>
                {isCanceled && (
                    <span className="ml-auto text-xs font-bold px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400">
                        Cancelado
                    </span>
                )}
            </div>

            {/* Nome do evento */}
            {name && (
                <div className={`text-[15px] font-medium break-words ${isCanceled ? 'line-through opacity-60' : ''}`}>
                    {name}
                </div>
            )}

            {/* Data e hora */}
            {dateStr && (
                <div className={`text-sm ${isFromMe ? 'text-white/80' : 'text-slate-600 dark:text-slate-400'}`}>
                    🗓 {dateStr}
                </div>
            )}

            {/* Lembrete */}
            {reminderStr && (
                <div className={`text-xs ${isFromMe ? 'text-white/60' : 'text-slate-400 dark:text-slate-500'}`}>
                    ⏰ Lembrete: {reminderStr}
                </div>
            )}
        </div>
    );
};
