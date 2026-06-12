import { Module } from '@nestjs/common';
import { AuditModule } from '@core/audit/audit.module';
import { CommonModule } from '@common/common.module';
import { SharedModule } from './shared/shared.module';
import { TagsModule } from './tags/tags.module';
import { NotificationsModule } from '../../notifications/notifications.module';

// Controllers
import { WhatsappSessionsController } from './whatsapp-sessions.controller';
import { InstancesController } from './instances/instances.controller';
import { ConversationsController } from './conversations/conversations.controller';
import { MessagesController } from './messages/messages.controller';
import { CampaignsController } from './campaigns/campaigns.controller';
import { TemplatesController } from './templates/templates.controller';
import { CannedRepliesController } from './canned-replies/canned-replies.controller';
import { BotsController } from './bots/bots.controller';
import { ContactsController } from './contacts/contacts.controller';
import { WhatsappTicketsController } from './tickets/tickets.controller';
import { QueuesController } from './queues/queues.controller';
import { WhatsappPermissionsController, WhatsappConfigController } from './whatsapp-permissions.controller';
import { IdentityGovernanceController } from './identity-governance.controller';
import { GroupsController } from './groups/groups.controller';
import { WhatsappStatusController } from './whatsapp-status.controller';

// Services
import { WhatsappService } from './whatsapp.service';
import { WhatsappService as EvolutionGatewayService } from './whatsapp/src/whatsapp.service';
import { MediaStorageService } from './media-storage.service';
import { InstancesService } from './instances/instances.service';
import { ConversationsService } from './conversations/conversations.service';
import { MessagesService } from './messages/messages.service';
import { CampaignsService } from './campaigns/campaigns.service';
import { TemplatesService } from './templates/templates.service';
import { CannedRepliesService } from './canned-replies/canned-replies.service';
import { BotsService } from './bots/bots.service';
import { ContactsService } from './contacts/contacts.service';
import { WhatsappTicketService } from './tickets/tickets.service';
import { WhatsappTicketMessageService } from './tickets/ticket-messages.service';
import { QueuesService } from './queues/queues.service';
import { IdentityGovernanceTelemetryService } from './shared/identity-governance-telemetry.service';
import { IdentityResolutionService } from './shared/identity/identity-resolution.service';
import { OperationalIdentityStrategy } from './shared/identity/operational-identity.strategy';
import { ReconciliationWorker } from './tickets/reconciliation.worker';
import { GroupsService } from './groups/groups.service';

// Repositories
import { InstancesRepository } from './instances/instances.repository';
import { ConversationsRepository } from './conversations/conversations.repository';
import { MessagesRepository } from './messages/messages.repository';
import { CampaignsRepository } from './campaigns/campaigns.repository';
import { TemplatesRepository } from './templates/templates.repository';
import { CannedRepliesRepository } from './canned-replies/canned-replies.repository';
import { BotsRepository } from './bots/bots.repository';
import { WhatsappTicketRepository } from './tickets/tickets.repository';
import { QueuesRepository } from './queues/queues.repository';

@Module({
    imports: [CommonModule, AuditModule, SharedModule, TagsModule, NotificationsModule],
    controllers: [
        WhatsappSessionsController,
        InstancesController,
        ConversationsController,
        MessagesController,
        CampaignsController,
        TemplatesController,
        CannedRepliesController,
        BotsController,
        ContactsController,
        WhatsappTicketsController,
        QueuesController,
        WhatsappPermissionsController,
        WhatsappConfigController,
        IdentityGovernanceController,
        GroupsController,
        WhatsappStatusController,
    ],
    providers: [
        WhatsappService,
        EvolutionGatewayService,
        MediaStorageService,
        InstancesService,
        ConversationsService,
        MessagesService,
        CampaignsService,
        TemplatesService,
        CannedRepliesService,
        BotsService,
        ContactsService,
        WhatsappTicketService,
        WhatsappTicketMessageService,
        QueuesService,
        IdentityGovernanceTelemetryService,
        IdentityResolutionService,
        OperationalIdentityStrategy,
        ReconciliationWorker,
        GroupsService,
        // Repositories
        InstancesRepository,
        ConversationsRepository,
        MessagesRepository,
        CampaignsRepository,
        TemplatesRepository,
        CannedRepliesRepository,
        BotsRepository,
        WhatsappTicketRepository,
        QueuesRepository,
    ],
    exports: [WhatsappService, GroupsService],
})
export class WhatsappModule {}
