import { NormalizedTicket, normalizeTicket } from './ticketNormalizer';

export type TicketTab = 'atendendo' | 'pendentes' | 'resolvidos';
export type AtendendoView =
    | 'geral'
    | 'meus'
    | 'grupos'
    | 'aguardando'
    | 'sem_resposta'
    | 'sla';
export type PendentesView = 'default';
export type ResolvidosView = 'default';
export type TicketView = AtendendoView | PendentesView | ResolvidosView;

export const TAB_STATUS = {
    atendendo: ['EM_ATENDIMENTO', 'AGUARDANDO_CLIENTE'],
    pendentes: ['PENDENTE', 'BOT', 'AGUARDANDO_SETOR'],
    resolvidos: ['FINALIZADO'],
} as const;

export const TICKET_THRESHOLDS = {
    // Valor operacional inicial. Deve migrar para configuracao do sistema.
    semRespostaMinutes: 30,
} as const;

export interface TicketCounts {
    tabs: Record<TicketTab, number>;
    atendendoViews: Record<AtendendoView, number>;
}

export interface TicketViewContext {
    tab: TicketTab;
    atendendoView?: AtendendoView;
    userId?: string | null;
    selectedQueues?: string[];
    now?: Date;
}

export interface VisibleTicketTabs {
    tabs: TicketTab[];
    atendendoViews: AtendendoView[];
}

const asNormalized = (ticket: any): NormalizedTicket => ticket?._normalizedTicket || normalizeTicket(ticket);

const isStatusIn = (ticket: any, statuses: readonly string[]) => statuses.includes(asNormalized(ticket).status);

export const isAtendendoTicket = (ticket: any) => isStatusIn(ticket, TAB_STATUS.atendendo);

export const isPendenteTicket = (ticket: any) => {
    const normalized = asNormalized(ticket);
    return TAB_STATUS.pendentes.includes(normalized.status as any) && !normalized.isGroup;
};

export const isResolvidoTicket = (ticket: any) => isStatusIn(ticket, TAB_STATUS.resolvidos);

const isSemRespostaTicket = (ticket: any, now = new Date()) => {
    const normalized = asNormalized(ticket);
    if (normalized.isGroup) return false;
    if (normalized.status !== 'EM_ATENDIMENTO' || !normalized.lastInteractionAt) return false;

    const lastInteractionTime = new Date(normalized.lastInteractionAt).getTime();
    if (!Number.isFinite(lastInteractionTime)) return false;

    return now.getTime() - lastInteractionTime >= TICKET_THRESHOLDS.semRespostaMinutes * 60000;
};

const isSlaTicket = (ticket: any, now = new Date()) => {
    const normalized = asNormalized(ticket);
    if (normalized.isGroup) return false;
    if (!isAtendendoTicket(ticket) || !normalized.slaDueAt) return false;

    const slaTime = new Date(normalized.slaDueAt).getTime();
    return Number.isFinite(slaTime) && slaTime < now.getTime();
};

export const getTicketCounts = (tickets: any[], options: { userId?: string | null; now?: Date } = {}): TicketCounts => {
    const now = options.now || new Date();
    const counts: TicketCounts = {
        tabs: {
            atendendo: 0,
            pendentes: 0,
            resolvidos: 0,
        },
        atendendoViews: {
            geral: 0,
            meus: 0,
            grupos: 0,
            aguardando: 0,
            sem_resposta: 0,
            sla: 0,
        },
    };

    for (const ticket of tickets) {
        const normalized = asNormalized(ticket);
        const isActiveGroup = normalized.isGroup && normalized.status !== 'FINALIZADO';

        if (isAtendendoTicket(ticket) || isActiveGroup) {
            counts.tabs.atendendo += 1;
            counts.atendendoViews.geral += 1;

            if (!normalized.isGroup && options.userId && normalized.assignedUserId === options.userId) {
                counts.atendendoViews.meus += 1;
            }
            if (normalized.isGroup) {
                counts.atendendoViews.grupos += 1;
            }
            if (isAtendendoTicket(ticket)) {
                if (normalized.status === 'AGUARDANDO_CLIENTE') {
                    counts.atendendoViews.aguardando += 1;
                }
                if (isSemRespostaTicket(ticket, now)) {
                    counts.atendendoViews.sem_resposta += 1;
                }
                if (isSlaTicket(ticket, now)) {
                    counts.atendendoViews.sla += 1;
                }
            }
        }

        if (isPendenteTicket(ticket)) {
            counts.tabs.pendentes += 1;
        }

        if (isResolvidoTicket(ticket)) {
            counts.tabs.resolvidos += 1;
        }
    }

    return counts;
};

export const getVisibleTabs = (counts: TicketCounts): VisibleTicketTabs => ({
    tabs: (['atendendo', 'pendentes', 'resolvidos'] as TicketTab[]).filter((tab) => counts.tabs[tab] > 0),
    atendendoViews: (['geral', 'meus', 'grupos', 'aguardando', 'sem_resposta', 'sla'] as AtendendoView[])
        .filter((view) => counts.atendendoViews[view] > 0),
});

export const getDefaultTab = (visible: VisibleTicketTabs): { tab: TicketTab; view: TicketView } => {
    if (visible.tabs.includes('atendendo')) return { tab: 'atendendo', view: 'geral' };
    if (visible.tabs.includes('pendentes')) return { tab: 'pendentes', view: 'default' };
    return { tab: 'atendendo', view: 'geral' };
};

export const getNextVisibleTab = (
    active: { tab: TicketTab; view: TicketView },
    visible: VisibleTicketTabs,
): { tab: TicketTab; view: TicketView } => {
    if (!visible.tabs.includes(active.tab)) {
        return getDefaultTab(visible);
    }

    if (active.tab === 'atendendo') {
        const view = active.view as AtendendoView;
        if (visible.atendendoViews.includes(view)) {
            return active;
        }
        return { tab: 'atendendo', view: visible.atendendoViews[0] || 'geral' };
    }

    if (active.tab === 'resolvidos') {
        return { tab: 'resolvidos', view: 'default' };
    }

    return { tab: 'pendentes', view: 'default' };
};

export const filterTicketsForView = (tickets: any[], context: TicketViewContext) => {
    const now = context.now || new Date();
    const selectedQueues = context.selectedQueues || [];
    const selectedQueueSet = new Set(selectedQueues.map(String));

    return tickets.filter((ticket) => {
        const normalized = asNormalized(ticket);

        if (context.tab === 'pendentes') {
            if (!isPendenteTicket(ticket)) return false;
        } else if (context.tab === 'resolvidos') {
            if (!isResolvidoTicket(ticket)) return false;
        } else {
            const isActiveGroup = normalized.isGroup && normalized.status !== 'FINALIZADO';
            if (!isAtendendoTicket(ticket) && !isActiveGroup) return false;

            const view = context.atendendoView || 'geral';
            if (view === 'meus' && (normalized.isGroup || normalized.assignedUserId !== context.userId)) return false;
            if (view === 'grupos' && !normalized.isGroup) return false;
            if (view === 'aguardando' && normalized.status !== 'AGUARDANDO_CLIENTE') return false;
            if (view === 'sem_resposta' && !isSemRespostaTicket(ticket, now)) return false;
            if (view === 'sla' && !isSlaTicket(ticket, now)) return false;
        }

        if (selectedQueueSet.size > 0 && !(context.tab === 'atendendo' && context.atendendoView === 'grupos')) {
            if (!normalized.queueId || !selectedQueueSet.has(String(normalized.queueId))) return false;
        }

        return true;
    });
};
