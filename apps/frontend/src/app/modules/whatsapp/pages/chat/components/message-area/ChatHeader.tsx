import React from 'react';
import { useConversationStore } from '../../stores/conversation.store';
import { useUiStore } from '../../stores/ui.store';
import { normalizePhoneNumber } from '../../utils/formatters';

export const ChatHeader: React.FC = () => {
    const { selectedConversation } = useConversationStore();
    const { setContactDrawerOpen, isContactDrawerOpen } = useUiStore();

    if (!selectedConversation) return null;

    const displayName = selectedConversation.contact_name || normalizePhoneNumber(selectedConversation.contact_phone) || 'Sem nome';
    const displayPhone = normalizePhoneNumber(selectedConversation.contact_phone);
    const initial = displayName.charAt(0).toUpperCase();

    return (
        <div className="flex items-center justify-between p-3 border-b border-slate-200/60 dark:border-slate-800/60 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md sticky top-0 z-20 shadow-sm transition-all duration-300 h-16">
            <div 
                className="flex items-center flex-1 min-w-0 cursor-pointer group"
                onClick={() => setContactDrawerOpen(!isContactDrawerOpen)}
            >
                <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-full flex flex-shrink-0 items-center justify-center border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 group-hover:border-emerald-500/30 group-hover:shadow-sm transition-all overflow-hidden mr-3">
                    {selectedConversation.profile_picture ? (
                        <img 
                            src={selectedConversation.profile_picture} 
                            className="h-full w-full object-cover" 
                            alt="" 
                        />
                    ) : (
                        <span className="text-sm font-semibold">{initial}</span>
                    )}
                </div>
                
                <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-2">
                        <h2 className="text-sm sm:text-base font-semibold truncate text-slate-800 dark:text-slate-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                            {displayName}
                        </h2>
                    </div>
                    {displayName !== displayPhone && (
                        <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {displayPhone}
                        </span>
                    )}
                </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-2 ml-4">
                {/* Add action buttons here like Resolution, Transfer, Tags */}
                <button className="p-2 text-slate-400 hover:text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 rounded-full transition-colors">
                    Menu
                </button>
            </div>
        </div>
    );
};
