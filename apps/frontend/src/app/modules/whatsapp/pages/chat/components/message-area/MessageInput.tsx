import React, { useState } from 'react';
import { useConversationStore } from '../../stores/conversation.store';
import { messageService } from '../../services/message.service';
import { Send, Paperclip } from 'lucide-react';

export const MessageInput: React.FC = () => {
    const { selectedConversation } = useConversationStore();
    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);

    if (!selectedConversation) return null;

    const handleSend = async () => {
        if (!input.trim() || sending) return;

        try {
            setSending(true);
            await messageService.sendMessage(selectedConversation.id, input.trim());
            setInput('');
        } catch (error) {
            console.error('Failed to send message:', error);
        } finally {
            setSending(false);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    return (
        <div className="flex items-end gap-2 bg-white dark:bg-slate-900">
            <button className="p-2 text-slate-400 hover:text-emerald-500 rounded-full transition-colors shrink-0 mb-1">
                <Paperclip className="h-5 w-5" />
            </button>
            
            <div className="flex-1 bg-slate-100 dark:bg-slate-800 rounded-2xl relative min-h-[44px] flex items-center">
                <input 
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Digite uma mensagem..."
                    className="w-full bg-transparent border-none focus:ring-0 px-4 py-3 text-sm text-slate-700 dark:text-slate-200 outline-none placeholder:text-slate-400"
                    disabled={sending}
                />
            </div>
            
            <button 
                onClick={handleSend}
                disabled={!input.trim() || sending}
                className="p-3 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 disabled:hover:bg-emerald-500 text-white rounded-full transition-all shrink-0 mb-0.5 shadow-sm"
            >
                <Send className="h-4 w-4 ml-0.5" />
            </button>
        </div>
    );
};
