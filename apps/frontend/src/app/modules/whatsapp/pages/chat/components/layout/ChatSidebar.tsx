import React from 'react';
import { useConversationStore } from '../../stores/conversation.store';
import { useUiStore } from '../../stores/ui.store';

import { ConversationList } from '../conversation/ConversationList';

export const ChatSidebar: React.FC = () => {
    const { searchQuery, setSearchQuery, activeFilter, setActiveFilter } = useUiStore();
    const { conversations, isLoading } = useConversationStore();

    return (
        <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
            {/* Header / Search Area */}
            <div className="p-4 border-b border-slate-200/60 dark:border-slate-800/60 space-y-4">
                <div className="flex items-center justify-between">
                    <h2 className="text-xl font-semibold bg-gradient-to-r from-slate-900 to-slate-700 dark:from-white dark:to-slate-300 bg-clip-text text-transparent">
                        Conversas
                    </h2>
                </div>
                
                <div className="relative group">
                    <input 
                        type="text" 
                        placeholder="Pesquisar conversas..." 
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-10 pl-10 pr-4 bg-slate-100/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500/50 transition-all placeholder:text-slate-400"
                    />
                    <div className="absolute left-3 top-2.5 text-slate-400 group-focus-within:text-emerald-500 transition-colors">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                    </div>
                </div>

                {/* Filters */}
                <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
                    {['all', 'unread', 'groups', 'waiting', 'closed'].map(filter => (
                        <button
                            key={filter}
                            onClick={() => setActiveFilter(filter as any)}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all ${
                                activeFilter === filter 
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400' 
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
                            }`}
                        >
                            {filter.charAt(0).toUpperCase() + filter.slice(1)}
                        </button>
                    ))}
                </div>
            </div>

            {/* Conversation List Area */}
            <div className="flex-1 overflow-y-auto">
                {isLoading ? (
                    <div className="flex justify-center items-center h-full">
                        <span className="text-sm text-slate-400">Carregando conversas...</span>
                    </div>
                ) : (
                    <div className="p-2">
                        <ConversationList />
                    </div>
                )}
            </div>
        </div>
    );
};
