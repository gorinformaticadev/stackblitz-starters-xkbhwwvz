import React from 'react';
import { useUiStore } from '../../stores/ui.store';
import { useConversationStore } from '../../stores/conversation.store';
import { normalizePhoneNumber } from '../../utils/formatters';

export const ContactDrawer: React.FC = () => {
    const { isContactDrawerOpen, setContactDrawerOpen } = useUiStore();
    const { selectedConversation } = useConversationStore();

    if (!isContactDrawerOpen || !selectedConversation) return null;

    const displayName = selectedConversation.contact_name || normalizePhoneNumber(selectedConversation.contact_phone) || 'Sem nome';
    const initial = displayName.charAt(0).toUpperCase();

    return (
        <div className="h-full flex flex-col bg-slate-50 dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 absolute right-0 top-0 bottom-0 w-[320px] z-30 shadow-2xl transition-transform duration-300">
            <div className="flex items-center p-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 sticky top-0 z-10 h-16">
                <button 
                    onClick={() => setContactDrawerOpen(false)}
                    className="p-2 mr-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                </button>
                <h3 className="font-semibold flex-1">Dados do Contato</h3>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center">
                <div className="h-24 w-24 rounded-full border-4 border-white dark:border-slate-800 shadow-lg bg-slate-200 dark:bg-slate-700 flex items-center justify-center overflow-hidden mb-4">
                    {selectedConversation.profile_picture ? (
                        <img 
                            src={selectedConversation.profile_picture} 
                            className="h-full w-full object-cover" 
                            alt="" 
                        />
                    ) : (
                        <span className="text-3xl font-bold text-slate-500">{initial}</span>
                    )}
                </div>
                <h2 className="text-xl font-bold text-center mb-1">{displayName}</h2>
                <p className="text-slate-500 mb-6">{normalizePhoneNumber(selectedConversation.contact_phone)}</p>
                
                <div className="w-full bg-white dark:bg-slate-950 rounded-xl p-4 shadow-sm border border-slate-100 dark:border-slate-800 mb-4">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Informações</h4>
                    <div className="space-y-3">
                        <div>
                            <span className="text-xs text-slate-400 block mb-0.5">Atendente Atual</span>
                            <span className="text-sm font-medium">{selectedConversation.assigned_name || 'Nenhum'}</span>
                        </div>
                        <div>
                            <span className="text-xs text-slate-400 block mb-0.5">Status</span>
                            <span className="text-sm font-medium">{selectedConversation.status}</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
