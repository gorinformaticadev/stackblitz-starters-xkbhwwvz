export const MODULE_SLUG = 'whatsapp';
export const MODULE_NAME = 'whatsapp';
export const MODULE_DISPLAY_NAME = 'WhatsApp';
export const MODULE_VERSION = '1.0.0';
export const MODULE_ICON = 'MessageSquare';
export const MODULE_ROUTE_ROOT = '/modules/whatsapp/pages';

export const MODULE_MENU_ENTRIES = [
    { id: 'whatsapp-dashboard', label: 'Dashboard', route: `${MODULE_ROUTE_ROOT}/dashboard`, icon: 'LayoutDashboard', order: 1 },
    { id: 'whatsapp-chat', label: 'Chat', route: `${MODULE_ROUTE_ROOT}/chat`, icon: 'MessageCircle', order: 2 },
    { id: 'whatsapp-campaigns', label: 'Campanhas', route: `${MODULE_ROUTE_ROOT}/campaigns`, icon: 'Megaphone', order: 3 },
    { id: 'whatsapp-templates', label: 'Templates', route: `${MODULE_ROUTE_ROOT}/templates`, icon: 'FileText', order: 4 },
    { id: 'whatsapp-canned', label: 'Respostas Rápidas', route: `${MODULE_ROUTE_ROOT}/canned-replies`, icon: 'Reply', order: 5 },
    { id: 'whatsapp-tags', label: 'Tags', route: `${MODULE_ROUTE_ROOT}/tags`, icon: 'Tags', order: 6 },
    { id: 'whatsapp-bots', label: 'Chatbots', route: `${MODULE_ROUTE_ROOT}/bots`, icon: 'Bot', order: 7 },
    { id: 'whatsapp-contacts', label: 'Contatos', route: `${MODULE_ROUTE_ROOT}/contacts`, icon: 'Contact', order: 8 },
    { id: 'whatsapp-queues', label: 'Filas', route: `${MODULE_ROUTE_ROOT}/queues`, icon: 'Layers', order: 9 },
    { id: 'whatsapp-logs', label: 'Logs', route: `${MODULE_ROUTE_ROOT}/logs`, icon: 'History', order: 10 },
    { id: 'whatsapp-connection', label: 'Conexão', route: `${MODULE_ROUTE_ROOT}/connection`, icon: 'Link', order: 11 },
];
