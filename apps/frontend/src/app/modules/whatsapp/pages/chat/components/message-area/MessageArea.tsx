import { useConversationStore } from '../../stores/conversation.store';
import { useMessages } from '../../hooks/useMessages';
import { ChatHeader } from './ChatHeader';
import { MessageList } from './MessageList';
import { MessageInput } from './MessageInput';

export const MessageArea: React.FC = () => {
    const { selectedConversation } = useConversationStore();
    
    // Fetch and listen for messages of the selected conversation
    useMessages();

    if (!selectedConversation) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400/80 p-8 select-none bg-slate-50/20 dark:bg-slate-950/5">
                <div className="p-6 rounded-full bg-gradient-to-br from-emerald-500/10 to-teal-500/5 dark:from-emerald-500/15 dark:to-teal-500/5 mb-4 border border-emerald-500/10 dark:border-emerald-500/20 shadow-inner relative group cursor-default">
                    <svg className="h-16 w-16 text-emerald-500 dark:text-emerald-400" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Painel de Atendimentos Pluggor
                </h3>
                <p className="text-xs text-slate-400 text-center max-w-sm mt-1.5 leading-relaxed font-medium">
                    Selecione uma conversa na lateral para visualizar o histórico de mensagens e interagir com o cliente.
                </p>
            </div>
        );
    }

    return (
        <div className="flex flex-col h-full relative bg-[#efeae2] dark:bg-[#0b141a]">
            {/* Background Pattern */}
            <div className="absolute inset-0 opacity-[0.03] dark:opacity-[0.02] pointer-events-none" 
                 style={{ backgroundImage: 'url("/whatsapp-bg.png")', backgroundRepeat: 'repeat', backgroundSize: '400px' }} />
            
            <div className="z-10 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                <ChatHeader />
            </div>

            <div className="flex-1 overflow-y-auto p-4 z-10 flex flex-col-reverse">
                <MessageList />
            </div>

            <div className="z-10 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-4">
                <MessageInput />
            </div>
        </div>
    );
};
