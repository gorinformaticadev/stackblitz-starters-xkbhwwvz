import React from 'react';

interface QuickMessage {
    id: string;
    shortcut: string;
    content: string;
}

interface QuickMessagesTriggerProps {
    filtered: QuickMessage[];
    selectedIndex: number;
    term: string;
    onSelect: (content: string) => void;
}

export function QuickMessagesTrigger({ filtered, selectedIndex, term, onSelect }: QuickMessagesTriggerProps) {
    if (filtered.length === 0) return null;

    return (
        <div className="absolute bottom-full left-0 mb-3 w-85 backdrop-blur-md bg-white/90 dark:bg-slate-950/90 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-2xl z-50 overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-200 flex flex-col max-h-[300px]">
            {/* Header info */}
            <div className="px-3 py-2 border-b border-slate-200/50 dark:border-slate-800/50 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Respostas Rápidas</span>
                {term && (
                    <span className="text-[9px] text-slate-400/80 font-mono font-medium">/{term}</span>
                )}
            </div>

            {/* List area */}
            <div className="overflow-y-auto py-1.5 scrollbar-premium flex-1">
                {filtered.map((msg, index) => {
                    const isSelected = index === selectedIndex;
                    return (
                        <button
                            key={msg.id}
                            type="button"
                            onMouseDown={(e) => {
                                e.preventDefault(); // prevents blur of the textarea
                                onSelect(msg.content);
                            }}
                            className={`w-full text-left px-4 py-2.5 transition-all duration-200 flex flex-col gap-0.5 border-l-2 ${
                                isSelected 
                                    ? 'bg-emerald-500/10 dark:bg-emerald-500/20 border-emerald-500' 
                                    : 'border-transparent hover:bg-slate-100/50 dark:hover:bg-slate-900/50'
                            }`}
                        >
                            <div className="flex items-center gap-1.5">
                                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                    /{msg.shortcut}
                                </span>
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5 pr-2 font-medium leading-relaxed">
                                {msg.content}
                            </div>
                        </button>
                    );
                })}
            </div>

            {/* Footer with keyboard instructions */}
            <div className="px-3 py-1.5 border-t border-slate-200/50 dark:border-slate-800/50 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between text-[9px] text-slate-400 font-medium">
                <span>↑↓ para navegar</span>
                <span>Enter para selecionar</span>
            </div>
        </div>
    );
}
