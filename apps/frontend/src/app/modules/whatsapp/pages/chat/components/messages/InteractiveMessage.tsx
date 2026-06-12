import React from 'react';
import { IMessage } from '../../types/chat.types';
import { TextMessage } from './TextMessage';

interface MessageProps {
    message: IMessage;
}

function parseButtonParams(json?: string): Record<string, any> {
    if (!json) return {};
    try { return JSON.parse(json); } catch { return {}; }
}

function ButtonItem({ btn, isFromMe }: { btn: { name: string; buttonParamsJson?: string }; isFromMe: boolean }) {
    const params = parseButtonParams(btn.buttonParamsJson);
    const baseClass = `flex items-center justify-center gap-2 w-full px-3 py-2 rounded-lg text-sm font-medium border transition-colors select-none`;

    if (btn.name === 'payment_info') {
        return (
            <div className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-sm font-medium bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300">
                <span>💰</span>
                <span>Pagamento via Pix</span>
                {params.total_amount?.value != null && (
                    <span className="ml-auto font-bold">
                        R$ {(params.total_amount.value / (params.total_amount.offset || 100)).toFixed(2)}
                    </span>
                )}
            </div>
        );
    }

    if (btn.name === 'galaxy_message') {
        return (
            <div className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-sm font-medium bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300">
                <span>📋</span>
                <span>{params.flow_cta || 'Abrir formulário'}</span>
            </div>
        );
    }

    if (btn.name === 'cta_url') {
        const url = params.url || params.display_text;
        return (
            <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className={`${baseClass} ${isFromMe ? 'border-white/30 text-white hover:bg-white/10' : 'border-slate-200 dark:border-slate-600 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20'}`}
            >
                <span>🔗</span>
                <span>{params.display_text || 'Abrir link'}</span>
            </a>
        );
    }

    if (btn.name === 'cta_call') {
        return (
            <a
                href={`tel:${params.phone_number}`}
                className={`${baseClass} ${isFromMe ? 'border-white/30 text-white hover:bg-white/10' : 'border-slate-200 dark:border-slate-600 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20'}`}
            >
                <span>📞</span>
                <span>{params.display_text || 'Ligar'}</span>
            </a>
        );
    }

    if (btn.name === 'cta_copy') {
        return (
            <button
                type="button"
                onClick={() => { navigator.clipboard.writeText(params.copy_code || ''); }}
                className={`${baseClass} cursor-pointer ${isFromMe ? 'border-white/30 text-white hover:bg-white/10' : 'border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/30'}`}
            >
                <span>📋</span>
                <span>{params.display_text || 'Copiar código'}</span>
            </button>
        );
    }

    // quick_reply e fallback
    return (
        <div className={`${baseClass} ${isFromMe ? 'border-white/30 text-white/80' : 'border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-400'}`}>
            <span>↩</span>
            <span>{params.display_text || btn.name}</span>
        </div>
    );
}

export const InteractiveMessage: React.FC<MessageProps> = ({ message }) => {
    // Resiliência: payload ausente (legado) → renderizar como texto
    if (!message.payload) {
        return <TextMessage message={message} />;
    }

    const { interactiveType, buttons = [], footer, cta, flowId } = message.payload;
    const isFromMe = message.is_from_me;

    // Flow sem botões mapeados
    if (interactiveType === 'flow') {
        return (
            <div className="flex flex-col gap-2">
                {message.content && (
                    <div className="text-[15px] break-words whitespace-pre-wrap">{message.content}</div>
                )}
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300">
                    <span>📋</span>
                    <span>{cta || 'Abrir formulário'}</span>
                </div>
                {footer && (
                    <div className={`text-xs ${isFromMe ? 'text-white/60' : 'text-slate-400 dark:text-slate-500'}`}>
                        {footer}
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-2">
            {/* Corpo da mensagem */}
            {message.content && (
                <div className="text-[15px] break-words whitespace-pre-wrap">{message.content}</div>
            )}

            {/* Rodapé */}
            {footer && (
                <div className={`text-xs ${isFromMe ? 'text-white/60' : 'text-slate-400 dark:text-slate-500'}`}>
                    {footer}
                </div>
            )}

            {/* Botões */}
            {buttons.length > 0 && (
                <div className={`flex flex-col gap-1.5 pt-1 mt-1 border-t ${isFromMe ? 'border-white/20' : 'border-slate-200 dark:border-slate-600'}`}>
                    {buttons.map((btn, i) => (
                        <ButtonItem key={i} btn={btn} isFromMe={isFromMe} />
                    ))}
                </div>
            )}
        </div>
    );
};
