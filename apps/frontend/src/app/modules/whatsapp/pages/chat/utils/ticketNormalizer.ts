export type NormalizedTicketStatus =
    | 'PENDENTE'
    | 'BOT'
    | 'AGUARDANDO_SETOR'
    | 'EM_ATENDIMENTO'
    | 'AGUARDANDO_CLIENTE'
    | 'FINALIZADO'
    | string;

export interface NormalizedTicket {
    id: string;
    status: NormalizedTicketStatus;
    isGroup: boolean;
    queueId: string | null;
    assignedUserId: string | null;
    lastInteractionAt: string | null;
    slaDueAt: string | null;
    raw: any;
}

const firstString = (...values: any[]) => {
    for (const value of values) {
        if (value === null || value === undefined) continue;
        const normalized = String(value);
        if (normalized.length > 0) return normalized;
    }
    return null;
};

const toIsoStringOrNull = (value: any) => {
    if (!value) return null;
    if (value instanceof Date) return value.toISOString();
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const resolveIsGroup = (ticket: any) => {
    const altJid = firstString(
        ticket?.alt_jid,
        ticket?.altJid,
        ticket?.conversation?.alt_jid,
        ticket?.conversation?.altJid,
        ticket?.remote_jid,
        ticket?.remoteJid,
        ticket?.contactPhone,
        ticket?.contact_phone
    );

    return Boolean(
        ticket?.isGroup ??
        ticket?.is_group ??
        ticket?.conversation?.isGroup ??
        ticket?.conversation?.is_group ??
        altJid?.endsWith('@g.us')
    );
};

export const normalizeTicket = (ticket: any): NormalizedTicket => {
    const id = firstString(ticket?.id, ticket?.ticketId, ticket?.ticket_id, ticket?._ticket?.id) || '';
    let status = firstString(ticket?.status, ticket?._ticket?.status) || 'PENDENTE';
    const isGroup = resolveIsGroup(ticket);

    if (isGroup && (status === 'open' || status === 'OPEN')) {
        status = 'EM_ATENDIMENTO';
    }

    return {
        id,
        status,
        isGroup,
        queueId: isGroup ? null : firstString(
            ticket?.queueId,
            ticket?.queue_id,
            ticket?.departmentId,
            ticket?.department_id,
            ticket?._ticket?.departmentId
        ),
        assignedUserId: isGroup ? null : firstString(
            ticket?.assignedUserId,
            ticket?.assigned_user_id,
            ticket?.assigned_staff,
            ticket?.assignedStaff,
            ticket?.assignedTo,
            ticket?._ticket?.assignedUserId
        ),
        lastInteractionAt: toIsoStringOrNull(
            ticket?.lastInteractionAt ??
            ticket?.last_interaction_at ??
            ticket?.last_message_time ??
            ticket?.lastMessageTime ??
            ticket?._ticket?.lastInteractionAt
        ),
        slaDueAt: toIsoStringOrNull(ticket?.slaDueAt ?? ticket?.sla_due_at ?? ticket?._ticket?.slaDueAt),
        raw: ticket,
    };
};

export const normalizeTickets = (tickets: any[]) => tickets.map(normalizeTicket);

export const mergeNormalizedTicketFields = <T extends Record<string, any>>(ticket: T): T & {
    isGroup: boolean;
    is_group: boolean;
    queueId: string | null;
    assignedUserId: string | null;
    assigned_staff: string | null;
    lastInteractionAt: string | null;
    slaDueAt: string | null;
    _normalizedTicket: NormalizedTicket;
} => {
    const normalized = normalizeTicket(ticket);

    return {
        ...ticket,
        status: normalized.status,
        isGroup: normalized.isGroup,
        is_group: normalized.isGroup,
        queueId: normalized.queueId,
        assignedUserId: normalized.assignedUserId,
        assigned_staff: normalized.assignedUserId,
        lastInteractionAt: normalized.lastInteractionAt,
        slaDueAt: normalized.slaDueAt,
        _normalizedTicket: normalized,
    };
};
