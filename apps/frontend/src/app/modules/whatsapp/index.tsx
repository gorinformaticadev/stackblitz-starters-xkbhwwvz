'use client';

import { MODULE_SLUG, MODULE_DISPLAY_NAME, MODULE_ICON, MODULE_MENU_ENTRIES, MODULE_ROUTE_ROOT, MODULE_VERSION } from './module-manifest';

export const whatsappModuleContribution = {
    id: MODULE_SLUG,
    name: MODULE_DISPLAY_NAME,
    version: MODULE_VERSION,
    enabled: true,
    sidebar: MODULE_MENU_ENTRIES.map((entry) => ({
        id: entry.id,
        name: entry.label,
        href: entry.route,
        icon: entry.icon,
        order: entry.order,
    })),
    dashboard: [
        {
            id: 'whatsapp-status',
            name: 'WhatsApp',
            icon: MODULE_ICON,
            description: 'Status do atendimento WhatsApp.',
            route: `${MODULE_ROUTE_ROOT}/dashboard`,
            actionLabel: 'Ver dashboard',
            kind: 'summary' as const,
            size: 'small' as const,
            order: 5,
            stats: [
                { label: 'Status', value: 'Conectado' },
                { label: 'Fila', value: '0' },
            ],
            items: [],
        },
    ],
};

export default whatsappModuleContribution;
