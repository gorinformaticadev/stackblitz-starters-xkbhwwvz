import React from 'react';
import { useUiStore } from '../../stores/ui.store';

interface ChatLayoutProps {
    sidebar: React.ReactNode;
    messageArea: React.ReactNode;
    contactDrawer?: React.ReactNode;
}

export const ChatLayout: React.FC<ChatLayoutProps> = ({ 
    sidebar, 
    messageArea, 
    contactDrawer 
}) => {
    const isContactDrawerOpen = useUiStore((state) => state.isContactDrawerOpen);

    return (
        <div className="flex-1 flex overflow-hidden bg-slate-50/50 dark:bg-slate-900/50 relative">
            {/* Sidebar - Conversas */}
            <div className="w-[380px] min-w-[380px] max-w-[380px] bg-white/80 dark:bg-slate-950/80 backdrop-blur-md border-r border-slate-200/60 dark:border-slate-800/60 flex flex-col z-10 transition-all duration-300 shadow-[2px_0_15px_-3px_rgba(0,0,0,0.05)] dark:shadow-[2px_0_15px_-3px_rgba(0,0,0,0.2)]">
                {sidebar}
            </div>

            {/* Área Principal - Mensagens */}
            <div className="flex-1 flex flex-col min-w-0 bg-slate-50/30 dark:bg-slate-900/30 relative overflow-hidden transition-all duration-300">
                {messageArea}
            </div>

            {/* Drawer Lateral Direito - Detalhes do Contato */}
            {isContactDrawerOpen && (
                <div className="w-[320px] min-w-[320px] bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border-l border-slate-200/50 dark:border-slate-800/50 flex flex-col shadow-[-10px_0_30px_-10px_rgba(0,0,0,0.05)] dark:shadow-[-10px_0_30px_-10px_rgba(0,0,0,0.2)] z-20 animate-in slide-in-from-right duration-300">
                    {contactDrawer}
                </div>
            )}
        </div>
    );
};
