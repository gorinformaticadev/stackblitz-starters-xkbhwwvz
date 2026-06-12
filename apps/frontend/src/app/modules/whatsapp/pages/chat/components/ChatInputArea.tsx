import React, { useRef, useState, useEffect } from 'react';
import { Paperclip, Send, Loader2, Bold, Italic, Strikethrough, X, Code, List, ListOrdered, Quote, QrCode, Signature } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { QuickMessagesTrigger } from '../../../components/QuickMessagesTrigger';
import { EmojiPickerPopover } from '../../../components/EmojiPickerPopover';
import { useUiStore } from '../stores/ui.store';

export function ChatInputArea({
    fileInputRef,
    handleFileChange,
    handleTriggerAttachment,
    sending,
    input,
    setInput,
    inputResetKey,
    handleSend,
    isReadOnly,
    cannedReplies = [],
    isSignatureEnabled,
    toggleSignature,
    onPresenceUpdate,
    isDragOver = false,
    onDragOver,
    onDragLeave,
    onDrop,
    dragOverCaption,
    setDragOverCaption,
}: any) {
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const [hasSelection, setHasSelection] = useState(false);
    const [attachMenuOpen, setAttachMenuOpen] = useState(false);
    const replyingToMessage = useUiStore(s => s.replyingToMessage);
    const setReplyingToMessage = useUiStore(s => s.setReplyingToMessage);

    const [filteredReplies, setFilteredReplies] = useState<any[]>([]);
    const [selectedIndex, setSelectedIndex] = useState(0);

    // Fechar menu de anexo ao clicar fora ou ao tocar fora em mobile
    useEffect(() => {
        if (!attachMenuOpen) return;
        const handleTouchOutside = () => setAttachMenuOpen(false);
        const timeout = setTimeout(() => {
            document.addEventListener('touchstart', handleTouchOutside, { passive: true });
        }, 50);
        return () => {
            clearTimeout(timeout);
            document.removeEventListener('touchstart', handleTouchOutside);
        };
    }, [attachMenuOpen]);

    const getActiveCommand = (text: string, cursorPos: number) => {
        if (textareaRef.current && textareaRef.current.selectionStart !== textareaRef.current.selectionEnd) {
            return null;
        }
        const textBeforeCursor = text.substring(0, cursorPos);
        const match = textBeforeCursor.match(/(^|\s)\/([^\s]*)$/);
        if (!match) return null;
        return {
            fullMatch: match[0],
            precedingSpace: match[1],
            commandText: match[2],
            startIndex: (match.index ?? 0) + match[1].length,
            endIndex: cursorPos
        };
    };

    const updateSuggestions = (text: string, cursorPos: number) => {
        const activeCmd = getActiveCommand(text, cursorPos);
        if (!activeCmd) {
            setFilteredReplies([]);
            return;
        }

        const term = activeCmd.commandText.toLowerCase();
        const matches = (cannedReplies || []).filter((reply: any) => {
            const shortcut = (reply.shortcut || '').toLowerCase();
            const content = (reply.content || '').toLowerCase();
            return shortcut.includes(term) || content.includes(term);
        });

        matches.sort((a: any, b: any) => {
            const aShortcut = (a.shortcut || '').toLowerCase();
            const bShortcut = (b.shortcut || '').toLowerCase();
            const aContent = (a.content || '').toLowerCase();
            const bContent = (b.content || '').toLowerCase();
            
            const aShortStarts = aShortcut.startsWith(term);
            const bShortStarts = bShortcut.startsWith(term);
            if (aShortStarts && !bShortStarts) return -1;
            if (!aShortStarts && bShortStarts) return 1;
            
            const aContentStarts = aContent.startsWith(term);
            const bContentStarts = bContent.startsWith(term);
            if (aContentStarts && !bContentStarts) return -1;
            if (!aContentStarts && bContentStarts) return 1;
            
            return aShortcut.localeCompare(bShortcut);
        });

        setFilteredReplies(matches);
        setSelectedIndex(0);
    };

    const handleSelectReply = (replyContent: string) => {
        if (!textareaRef.current) return;
        const selectionStart = textareaRef.current.selectionStart;
        const text = textareaRef.current.value;
        
        const activeCmd = getActiveCommand(text, selectionStart);
        if (!activeCmd) return;
        
        const beforeText = text.substring(0, activeCmd.startIndex);
        const afterText = text.substring(selectionStart);
        
        const newInput = beforeText + replyContent + afterText;
        setInput(newInput);
        
        setFilteredReplies([]);
        
        const newCursorPos = activeCmd.startIndex + replyContent.length;
        requestAnimationFrame(() => {
            if (textareaRef.current) {
                textareaRef.current.focus();
                textareaRef.current.setSelectionRange(newCursorPos, newCursorPos);
            }
        });
    };

    useEffect(() => {
        if (!sending) {
            // Restaura o foco no cursor do input após o envio terminar
            textareaRef.current?.focus();
        }
    }, [sending, inputResetKey]);

    useEffect(() => {
        if (replyingToMessage) {
            textareaRef.current?.focus();
        }
    }, [replyingToMessage]);

    const checkSelection = () => {
        if (!textareaRef.current) return;
        setHasSelection(textareaRef.current.selectionStart !== textareaRef.current.selectionEnd);
    };

    useEffect(() => {
        const handleMouseUp = () => checkSelection();
        const handleKeyUp = () => checkSelection();
        
        document.addEventListener('mouseup', handleMouseUp);
        document.addEventListener('keyup', handleKeyUp);
        return () => {
            document.removeEventListener('mouseup', handleMouseUp);
            document.removeEventListener('keyup', handleKeyUp);
        };
    }, []);

    const applyFormatting = (char: string, wrapText: boolean = true) => {
        if (!textareaRef.current) return;
        
        const start = textareaRef.current.selectionStart;
        const end = textareaRef.current.selectionEnd;
        
        let selectedText = input.substring(start, end);
        let before = input.substring(0, start);
        let after = input.substring(end);
        
        if (wrapText) {
            // Trim whitespace from selection and move it outside
            const leadingMatch = selectedText.match(/^(\s+)/);
            const trailingMatch = selectedText.match(/(\s+)$/);
            
            const leadingWhitespace = leadingMatch ? leadingMatch[1] : '';
            const trailingWhitespace = trailingMatch ? trailingMatch[1] : '';
            
            selectedText = selectedText.trim();
            
            before = before + leadingWhitespace;
            after = trailingWhitespace + after;

            setInput(`${before}${char}${selectedText}${char}${after}`);
        } else {
            // For block level formats like lists or quotes, we prepend the char to the beginning of the selection or the current line.
            const linesBefore = before.split('\n');
            const currentLine = linesBefore.pop() || '';
            const newBefore = linesBefore.join('\n') + (linesBefore.length > 0 ? '\n' : '');
            setInput(`${newBefore}${char}${currentLine}${selectedText}${after}`);
        }
        
        // Timeout needed to allow React state to update the DOM before changing selection
        setTimeout(() => {
            if (textareaRef.current) {
                textareaRef.current.focus();
                // Select the text inside the formatting chars or place cursor in the middle
                const newPos = selectedText.length > 0 ? end + char.length : start + char.length;
                textareaRef.current.setSelectionRange(newPos, newPos);
            }
        }, 10);
    };

    if (isReadOnly) {
        return (
            <div className="flex flex-col relative w-full">
                <div className="p-6 border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/30 backdrop-blur-md flex items-center justify-center relative shadow-inner">
                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                        Este atendimento foi resolvido. Histórico em modo somente leitura.
                    </span>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col relative w-full">
            {/* Replying To Indicator Block */}
            {replyingToMessage && (
                <div className="absolute bottom-full left-0 right-0 p-3 mx-4 mb-2 bg-slate-50 dark:bg-slate-900/90 border-l-4 border-l-emerald-500 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm flex items-start justify-between z-10 animate-in slide-in-from-bottom-2 fade-in duration-200">
                    <div className="flex flex-col gap-1 pr-6 overflow-hidden">
                        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            {replyingToMessage.is_from_me ? 'Você' : replyingToMessage.participant_name || 'Contato'}
                        </span>
                        <p className="text-xs text-slate-600 dark:text-slate-300 truncate w-full">
                            {replyingToMessage.content || '[Mídia]'}
                        </p>
                    </div>
                    <button 
                        onClick={() => setReplyingToMessage(null)}
                        className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
            )}

            {/* Footer Input Area */}
            <div className="p-2 md:p-3 border-t border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-slate-950/40 backdrop-blur-md flex flex-col gap-2 relative shadow-inner flex-shrink-0">
                {/* Formatação Toolbar (Small icons) */}
                {hasSelection && (
                    <div className="flex items-center gap-1 px-1 -mt-2 animate-in fade-in slide-in-from-bottom-2 duration-150">
                        <button onClick={() => applyFormatting('*')} className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors" title="Negrito (*texto*)">
                            <Bold className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => applyFormatting('_')} className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors" title="Itálico (_texto_)">
                            <Italic className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => applyFormatting('~')} className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors" title="Riscado (~texto~)">
                            <Strikethrough className="h-3.5 w-3.5" />
                        </button>
                        <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-1"></div>
                        <button onClick={() => applyFormatting('```')} className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors" title="Código (```texto```)">
                            <Code className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => applyFormatting('- ', false)} className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors" title="Lista com Marcadores (- )">
                            <List className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => applyFormatting('1. ', false)} className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors" title="Lista Numerada (1. )">
                            <ListOrdered className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => applyFormatting('> ', false)} className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors" title="Citação (> )">
                            <Quote className="h-3.5 w-3.5" />
                        </button>
                    </div>
                )}

                <div className="flex items-center gap-2">
                    {/* Custom File Upload Hidden Field */}
                    <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileChange}
                        className="hidden"
                        multiple
                    />

                    {/* Mobile: botão único que agrupa Anexo + Assinatura */}
                    <div className="relative md:hidden">
                        <button 
                            onClick={() => setAttachMenuOpen(!attachMenuOpen)}
                            disabled={sending}
                            className={`h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-900 border flex items-center justify-center transition-colors shadow-sm ${attachMenuOpen ? 'border-emerald-500 text-emerald-500' : 'border-slate-200/40 dark:border-slate-800 text-slate-500'}`}
                        >
                            <Paperclip className="h-4 w-4" />
                        </button>
                        {attachMenuOpen && (
                            <>
                                <div className="fixed inset-0 z-40" onClick={() => setAttachMenuOpen(false)}></div>
                                <div className="absolute bottom-full left-0 mb-2 w-52 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50 flex flex-col py-1 animate-in fade-in zoom-in-95 duration-150">
                                    <button onClick={() => { setAttachMenuOpen(false); handleTriggerAttachment(); }} className="flex items-center gap-3 px-3 py-2.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 w-full text-left">
                                        <Paperclip className="h-4 w-4 text-emerald-500" /> Documento / Imagem
                                    </button>
                                    <button onClick={() => { setAttachMenuOpen(false); useUiStore.getState().setPixModalOpen(true); }} className="flex items-center gap-3 px-3 py-2.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 w-full text-left">
                                        <QrCode className="h-4 w-4 text-emerald-500" /> Cobrança Pix
                                    </button>
                                    <button onClick={() => { setAttachMenuOpen(false); useUiStore.getState().setTemplateModalOpen(true); }} className="flex items-center gap-3 px-3 py-2.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 w-full text-left">
                                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 text-emerald-500"><path d="m3 21 1.9-5.7a8.5 8.5 0 1 1 3.8 3.8z"/><path d="M12 8v4l3 3"/></svg>
                                        Templates
                                    </button>
                                    <div className="mx-3 my-1 border-t border-slate-200 dark:border-slate-800" />
                                    <button onClick={() => { setAttachMenuOpen(false); toggleSignature(); }} className={`flex items-center gap-3 px-3 py-2.5 text-sm w-full text-left ${isSignatureEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900'}`}>
                                        <Signature className="h-4 w-4" /> {isSignatureEnabled ? 'Assinatura: Ativa' : 'Assinatura: Inativa'}
                                    </button>
                                </div>
                            </>
                        )}
                    </div>

                    {/* Desktop: botões separados */}
                    <div className="hidden md:flex items-center gap-2">
                        {/* Attach Menu */}
                        <div className="relative">
                            <button 
                                onClick={() => setAttachMenuOpen(!attachMenuOpen)}
                                disabled={sending}
                                className={`h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-900 border flex items-center justify-center transition-colors shadow-sm ${attachMenuOpen ? 'border-emerald-500 text-emerald-500' : 'border-slate-200/40 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800'}`}
                            >
                                <Paperclip className="h-4 w-4" />
                            </button>
                            {attachMenuOpen && (
                                <>
                                    <div className="fixed inset-0 z-40" onClick={() => setAttachMenuOpen(false)}></div>
                                    <div className="absolute bottom-full left-0 mb-2 w-48 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50 flex flex-col py-1 animate-in fade-in zoom-in-95 duration-150">
                                        <button onClick={() => { setAttachMenuOpen(false); handleTriggerAttachment(); }} className="flex items-center gap-3 px-3 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors w-full text-left">
                                            <Paperclip className="h-4 w-4 text-emerald-500" /> Documento / Imagem
                                        </button>
                                        <button onClick={() => { setAttachMenuOpen(false); useUiStore.getState().setPixModalOpen(true); }} className="flex items-center gap-3 px-3 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors w-full text-left">
                                            <QrCode className="h-4 w-4 text-emerald-500" /> Cobrança Pix
                                        </button>
                                        <button onClick={() => { setAttachMenuOpen(false); useUiStore.getState().setTemplateModalOpen(true); }} className="flex items-center gap-3 px-3 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors w-full text-left">
                                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 text-emerald-500"><path d="m3 21 1.9-5.7a8.5 8.5 0 1 1 3.8 3.8z"/><path d="M12 8v4l3 3"/></svg>
                                            Meus Templates
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                        {/* Signature */}
                        <button onClick={toggleSignature} disabled={sending} title={isSignatureEnabled ? "Desativar assinatura" : "Ativar assinatura"}
                            className={`h-10 w-10 rounded-xl border flex items-center justify-center transition-all duration-300 shadow-sm relative group ${isSignatureEnabled ? 'border-emerald-500 bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400' : 'border-slate-200/40 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800'}`}
                        >
                            <Signature className="h-4 w-4" />
                            <div className="absolute bottom-full mb-2 hidden group-hover:block bg-slate-900/90 text-white text-[10px] font-medium px-2.5 py-1 rounded shadow-lg whitespace-nowrap z-50 pointer-events-none border border-slate-800">
                                {isSignatureEnabled ? "Assinatura: Ativa" : "Assinatura: Inativa"}
                            </div>
                        </button>
                    </div>

                    {/* Text Message Field */}
                    <div className="relative flex-1 flex items-center bg-slate-100 dark:bg-slate-900 border border-slate-200/40 dark:border-slate-800 rounded-xl focus-within:ring-1 focus-within:ring-emerald-500 transition-all duration-300 pl-2 pr-1 shadow-inner">
                        <QuickMessagesTrigger 
                            filtered={filteredReplies}
                            selectedIndex={selectedIndex}
                            term={getActiveCommand(input, textareaRef.current?.selectionStart || 0)?.commandText || ''}
                            onSelect={handleSelectReply}
                        />
                        <textarea
                            ref={textareaRef}
                            key={inputResetKey}
                            value={input}
                            onSelect={(e: any) => {
                                checkSelection();
                                updateSuggestions(e.target.value, e.target.selectionStart);
                            }}
                            onChange={e => {
                                setInput(e.target.value);
                                e.target.style.height = 'auto';
                                e.target.style.height = Math.min(e.target.scrollHeight, 150) + 'px';
                                checkSelection();
                                updateSuggestions(e.target.value, e.target.selectionStart);
                                if (onPresenceUpdate) onPresenceUpdate('composing');
                            }}
                            onKeyDown={e => {
                                if (filteredReplies.length > 0) {
                                    if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIndex(prev => (prev + 1) % filteredReplies.length); return; }
                                    if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedIndex(prev => (prev - 1 + filteredReplies.length) % filteredReplies.length); return; }
                                    if (e.key === 'Enter') { e.preventDefault(); if (filteredReplies[selectedIndex]) { handleSelectReply(filteredReplies[selectedIndex].content); } return; }
                                    if (e.key === 'Escape') { e.preventDefault(); setFilteredReplies([]); return; }
                                }
                                if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    if (onPresenceUpdate) onPresenceUpdate('paused');
                                    handleSend();
                                }
                            }}
                            onBlur={() => { if (onPresenceUpdate) onPresenceUpdate('paused'); }}
                            placeholder="Digite sua mensagem..."
                            className="flex-1 bg-transparent border-0 focus:ring-0 focus-visible:ring-0 focus:outline-none resize-none text-sm min-h-[40px] max-h-[150px] py-[10px] text-slate-800 dark:text-slate-100 overflow-y-auto w-full custom-scrollbar leading-relaxed scroll-smooth"
                            disabled={sending}
                            rows={1}
                            style={{ height: '40px' }}
                        />
                        <EmojiPickerPopover 
                            className="p-1.5 hover:bg-transparent text-slate-400 hover:text-slate-600 transition-colors" 
                            onEmojiSelect={(emoji) => { setInput((prev: string) => prev + emoji); }} 
                        />
                    </div>

                    {/* Submit Send Button */}
                    <Button 
                        size="icon" 
                        onClick={handleSend} 
                        disabled={!input.trim() || sending}
                        className="h-9 w-9 md:h-10 md:w-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md disabled:opacity-40 hover:scale-105 active:scale-95 transition-all duration-300 flex items-center justify-center flex-shrink-0"
                    >
                        {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </Button>
                </div>
            </div>
        </div>
    );
}
