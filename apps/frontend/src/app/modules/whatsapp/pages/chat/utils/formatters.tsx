import React from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export const toHumanPhone = (value: any) => {
    const raw = String(value || '').trim();
    if (!raw || raw.includes('@lid')) return '';
    return raw.replace(/@s\.whatsapp\.net/g, '').replace(/\D/g, '');
};

export const normalizePhoneNumber = (phone: string | null | undefined): string => {
    if (!phone) return '';
    const clean = phone.replace(/\D/g, '');
    if (clean.length === 12 || clean.length === 13) {
        return `+${clean.slice(0, 2)} ${clean.slice(2, 4)} ${clean.slice(4, 9)}-${clean.slice(9)}`;
    }
    return `+${clean}`;
};

export const safeFormat = (d: string | null | undefined, fmt: string) => {
    if (!d) return '';
    const dt = new Date(d);
    return isNaN(dt.getTime()) ? '' : format(dt, fmt, { locale: ptBR });
};

export const formatWhatsAppText = (text: string) => {
    if (!text || typeof text !== 'string') return text || null;

    // 1. Extrai blocos de código multi-linhas para não serem quebrados pelas linhas
    const blocks = text.split(/(```[\s\S]*?```)/g);
    
    const parseInline = (inlineText: string, baseKey: string) => {
        const parts = inlineText.split(/(`[^`\n]+`|\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g);
        return parts.map((part, index) => {
            const key = `${baseKey}-${index}`;
            if (part.startsWith('`') && part.endsWith('`')) {
                return <code key={key} className="bg-slate-800/10 dark:bg-slate-200/10 rounded px-1.5 py-0.5 font-mono text-[13px]">{part.slice(1, -1)}</code>;
            }
            if (part.startsWith('*') && part.endsWith('*')) {
                return <strong key={key} className="font-extrabold text-slate-900 dark:text-white drop-shadow-sm">{part.slice(1, -1)}</strong>;
            }
            if (part.startsWith('_') && part.endsWith('_')) {
                return <em key={key} className="italic">{part.slice(1, -1)}</em>;
            }
            if (part.startsWith('~') && part.endsWith('~')) {
                return <s key={key} className="line-through">{part.slice(1, -1)}</s>;
            }
            return <span key={key}>{part}</span>;
        });
    };

    return blocks.map((block, bIndex) => {
        if (block.startsWith('```') && block.endsWith('```')) {
            return (
                <code key={`code-${bIndex}`} className="bg-slate-800/10 dark:bg-slate-200/10 rounded px-2 py-2 font-mono text-[13px] block whitespace-pre-wrap my-1.5 overflow-x-auto">
                    {block.slice(3, -3)}
                </code>
            );
        }

        const lines = block.split('\n');
        const result = [];
        
        let listType = ''; 
        let listItems: React.ReactNode[] = [];

        const flushList = () => {
            if (listItems.length > 0) {
                if (listType === 'ul') {
                    result.push(<ul key={`ul-${bIndex}-${result.length}`} className="list-disc list-inside my-1 space-y-0.5">{[...listItems]}</ul>);
                } else {
                    result.push(<ol key={`ol-${bIndex}-${result.length}`} className="list-decimal list-inside my-1 space-y-0.5">{[...listItems]}</ol>);
                }
                listItems = [];
                listType = '';
            }
        };

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            
            // Pula a última linha se for apenas uma quebra vazia no final do bloco
            if (i === lines.length - 1 && line === '' && lines.length > 1) {
                continue;
            }
            
            // Lista não numerada
            const ulMatch = line.match(/^[-*]\s+(.*)$/);
            if (ulMatch) {
                if (listType !== 'ul') flushList();
                listType = 'ul';
                listItems.push(<li key={`li-${i}`}>{parseInline(ulMatch[1], `li-${i}`)}</li>);
                continue;
            }
            
            // Lista numerada
            const olMatch = line.match(/^\d+\.\s+(.*)$/);
            if (olMatch) {
                if (listType !== 'ol') flushList();
                listType = 'ol';
                listItems.push(<li key={`li-${i}`}>{parseInline(olMatch[1], `li-${i}`)}</li>);
                continue;
            }

            // Citação (Blockquote)
            const quoteMatch = line.match(/^>\s+(.*)$/);
            if (quoteMatch) {
                flushList();
                result.push(
                    <blockquote key={`bq-${i}`} className="border-l-4 border-emerald-500/50 pl-3 italic my-1 py-1 text-slate-700 dark:text-slate-300 bg-emerald-500/5 rounded-r">
                        {parseInline(quoteMatch[1], `bq-${i}`)}
                    </blockquote>
                );
                continue;
            }

            flushList();
            
            // Linha normal
            result.push(
                <div key={`line-${i}`} className="min-h-[1.25rem] break-words">
                    {line.length === 0 ? <br /> : parseInline(line, `line-${i}`)}
                </div>
            );
        }
        
        flushList();
        return <React.Fragment key={`frag-${bIndex}`}>{result}</React.Fragment>;
    });
};
