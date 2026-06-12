import React from 'react';
import { MODULE_ROUTE_ROOT } from './module-manifest';

const Dashboard = React.lazy(() => import('./pages/dashboard/page'));
const Chat = React.lazy(() => import('./pages/chat/page'));
const Campaigns = React.lazy(() => import('./pages/campaigns/page'));
const Templates = React.lazy(() => import('./pages/templates/page'));
const CannedReplies = React.lazy(() => import('./pages/canned-replies/page'));
const Tags = React.lazy(() => import('./pages/tags/page'));
const Bots = React.lazy(() => import('./pages/bots/page'));
const Contacts = React.lazy(() => import('./pages/contacts/page'));
const Queues = React.lazy(() => import('./pages/queues/page'));
const Logs = React.lazy(() => import('./pages/logs/page'));
const Connection = React.lazy(() => import('./pages/connection/page'));

export const ModuleRoutes = [
    { path: `${MODULE_ROUTE_ROOT}/dashboard`, component: Dashboard },
    { path: `${MODULE_ROUTE_ROOT}/chat`, component: Chat },
    { path: `${MODULE_ROUTE_ROOT}/campaigns`, component: Campaigns },
    { path: `${MODULE_ROUTE_ROOT}/templates`, component: Templates },
    { path: `${MODULE_ROUTE_ROOT}/canned-replies`, component: CannedReplies },
    { path: `${MODULE_ROUTE_ROOT}/tags`, component: Tags },
    { path: `${MODULE_ROUTE_ROOT}/bots`, component: Bots },
    { path: `${MODULE_ROUTE_ROOT}/contacts`, component: Contacts },
    { path: `${MODULE_ROUTE_ROOT}/queues`, component: Queues },
    { path: `${MODULE_ROUTE_ROOT}/logs`, component: Logs },
    { path: `${MODULE_ROUTE_ROOT}/connection`, component: Connection },
];

export default ModuleRoutes;
