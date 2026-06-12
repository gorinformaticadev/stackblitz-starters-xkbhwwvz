export interface IConversation {
    id: string; // Ticket ID
    contact_id?: string;
    contact_name?: string;
    contact_phone?: string;
    unreadCount: number;
    last_message?: string;
    last_message_time?: string;
    botActive?: boolean;
    bot_paused: boolean;
    assigned_staff?: string;
    assigned_name?: string;
    status: string;
    ticket_number?: number;
    conversation_id: string; // Database Conversation ID
    session_id?: string;
    department_id?: string;
    profile_picture?: string;
    is_group: boolean;
    alt_jid?: string | null;
    _ticket?: any;
    logicalTime?: number;
}

export interface IParticipantContact {
    id: string;
    nome_exibicao: string | null;
    phone: string;
    phone_normalized: string | null;
    phone_formatted: string | null;
    profile_picture: string | null;
}

export interface IMessagePayload {
    // Auditoria (presente em todos os payloads ricos)
    rawType?: string;

    // Discriminador de subtipo para 'interactive'
    interactiveType?: 'template_buttons' | 'flow' | 'native_flow' | 'list';

    // Template Buttons
    buttons?: Array<{ name: string; buttonParamsJson?: string }>;
    footer?: string | null;

    // Flow
    flowId?: string | null;
    screen?: string | null;
    cta?: string | null;

    // Interactive Reply (resposta a botão)
    selectedId?: string | null;
    displayText?: string | null;

    // Poll
    name?: string;
    options?: string[];
    selectableOptionsCount?: number;

    // Event
    startTime?: string;
    isCanceled?: boolean;
    hasReminder?: boolean;
    reminderOffsetSec?: string | null;

    // Flow Reply
    responseJson?: string | null;

    // Extensível para tipos futuros
    [key: string]: any;
}

export interface IMessage {
    id: string; // externalMessageId or messageId
    content: string;
    is_from_me: boolean;
    created_at: string;
    media_url?: string;
    media_mime_type?: string;
    media_filename?: string;
    media_filesize?: number;
    type: string; // 'text', 'imageMessage', 'audioMessage', 'interactive', 'poll', 'event', etc.
    status?: string;
    isUnreadByCurrentUser?: boolean;
    quoted_message_id?: string;
    quoted_content?: string;
    quoted_type?: string | null;
    quoted_sender?: string | null;
    is_forwarded?: boolean;
    locationData?: any;
    payload?: IMessagePayload | null;   // dados estruturados para mensagens ricas

    // Group Metadata
    senderParticipant?: string;
    participant_jid?: string | null;
    participant_name?: string | null;
    participant_phone?: string | null;
    participant_profile_picture?: string | null;
    participant_contact?: IParticipantContact | null;

    // Mutability and State tracking
    is_deleted?: boolean;
    deleted_at?: string;
    is_edited?: boolean;
    edit_history?: any;
    updatedAt?: string;
    updated_at?: string;
    reactions?: Record<string, string> | null;
}

export type ChatTimelineItem =
    | { kind: 'date'; id: string; label: string }
    | { kind: 'ticket'; id: string; label: string }
    | { kind: 'message'; data: IMessage };
