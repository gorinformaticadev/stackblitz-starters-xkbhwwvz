import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@core/prisma/prisma.service';
import { ContactsService } from '../../contacts/contacts.service';
import {
  recordIdentityTraceEvent,
  recordIdentityRuntimeWarning,
  recordOperationalJidFallback,
} from '../identity-governance.runtime';
import { IdentityParser } from './identity-parser';
import {
  IdentityCapability,
  OperationalIdentityCandidate,
  OperationalIdentityStrategy,
} from './operational-identity.strategy';

type ContactWithIdentities = {
  id: string;
  identities?: Array<{
    jid: string;
    jidType: string;
    status?: string | null;
    confidenceScore?: number | string | null;
    lastSeenAt?: Date | string | null;
    lastValidatedAt?: Date | string | null;
    lastSendSuccessAt?: Date | string | null;
    lastSendFailureAt?: Date | string | null;
  }>;
};

export type ResolveContactIdentityInput = {
  tenantId: string;
  identity: string;
  initialData?: {
    name?: string | null;
    profilePicture?: string | null;
  };
};

export type ResolveOperationalIdentityInput = {
  tenantId: string;
  target: string;
  scope: string;
};

export type ResolveOperationalIdentityResult = {
  jid: string;
  contactId: string | null;
  source: 'contact_id' | 'transport_identity' | 'fallback';
};

export type ResolveIdentityForCapabilityInput = {
  tenantId: string;
  contactId: string;
  capability: IdentityCapability;
  scope: string;
};

export type ResolveIdentityForCapabilityResult = ResolveOperationalIdentityResult & {
  capability: IdentityCapability;
};

export type RecordOperationalSendResultInput = {
  tenantId: string;
  jid: string;
  success: boolean;
  scope: string;
};

@Injectable()
export class IdentityResolutionService {
  private readonly logger = new Logger(IdentityResolutionService.name);
  private readonly parser = new IdentityParser();

  constructor(
    private readonly contactsService: ContactsService,
    private readonly operationalIdentityStrategy: OperationalIdentityStrategy,
    private readonly prisma: PrismaService,
  ) {}

  parse(identity: string) {
    return this.parser.parse(identity);
  }

  isGroupIdentity(identity: string): boolean {
    return this.parser.isGroup(identity);
  }

  async resolveContact(input: ResolveContactIdentityInput) {
    return this.contactsService.resolveContactIdentity(input.tenantId, input.identity, input.initialData);
  }

  async resolveOperationalIdentity(
    input: ResolveOperationalIdentityInput,
  ): Promise<ResolveOperationalIdentityResult> {
    try {
      const target = String(input.target || '').trim();
      let contact: ContactWithIdentities | null = null;
      let source: ResolveOperationalIdentityResult['source'] = 'transport_identity';

      if (this.parser.isUuid(target)) {
        contact = await this.contactsService.findOne(target, input.tenantId);
        source = 'contact_id';
      } else {
        const parsed = this.parser.parse(target);
        if (parsed.isOperationalAddress) {
          contact = await this.contactsService.resolveContactIdentity(input.tenantId, parsed.normalized);
        }
      }

      if (contact?.identities?.length > 0) {
        const identities = contact.identities.map((identity) => ({
          jid: identity.jid,
          jidType: identity.jidType,
          status: identity.status,
          confidenceScore: identity.confidenceScore,
          lastSeenAt: identity.lastSeenAt ? new Date(identity.lastSeenAt) : null,
          lastValidatedAt: identity.lastValidatedAt ? new Date(identity.lastValidatedAt) : null,
          lastSendSuccessAt: identity.lastSendSuccessAt ? new Date(identity.lastSendSuccessAt) : null,
          lastSendFailureAt: identity.lastSendFailureAt ? new Date(identity.lastSendFailureAt) : null,
        }));
        const selected = this.operationalIdentityStrategy.selectCandidate({ candidates: identities });
        if (selected?.jid) {
          return {
            jid: this.parser.parse(selected.jid).normalized,
            contactId: contact.id,
            source,
          };
        }
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to resolve governed operational identity: ${message}`);
    }

    const fallbackJid = this.resolveLegacyFallbackJid(input.target);
    recordOperationalJidFallback({
      tenantId: input.tenantId,
      attemptedTarget: input.target,
      resolvedFallback: fallbackJid,
      scope: input.scope,
      reason: 'no_governed_identity_candidate',
    });

    return {
      jid: fallbackJid,
      contactId: null,
      source: 'fallback',
    };
  }

  async resolveIdentityForCapability(
    input: ResolveIdentityForCapabilityInput,
  ): Promise<ResolveIdentityForCapabilityResult> {
    try {
      const contact = await this.contactsService.findOne(input.contactId, input.tenantId) as ContactWithIdentities | null;
      const candidates = this.mapIdentityCandidates(contact);
      const selected = this.operationalIdentityStrategy.selectForCapability({
        capability: input.capability,
        candidates,
      });

      if (selected?.jid) {
        recordIdentityTraceEvent({
          event: 'capability_resolution',
          scope: input.scope,
          tenantId: input.tenantId,
          metadata: {
            contactId: input.contactId,
            capability: input.capability,
            selectedJid: selected.jid,
            selectedJidType: selected.jidType,
            source: 'contact_id',
          },
        });
        return {
          jid: this.parser.parse(selected.jid).normalized,
          contactId: contact?.id || input.contactId,
          source: 'contact_id',
          capability: input.capability,
        };
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to resolve identity capability ${input.capability}: ${message}`);
    }

    recordOperationalJidFallback({
      tenantId: input.tenantId,
      attemptedTarget: input.contactId,
      resolvedFallback: '',
      scope: input.scope,
      reason: `no_${input.capability.toLowerCase()}_candidate`,
    });
    recordIdentityTraceEvent({
      event: 'capability_resolution',
      scope: input.scope,
      tenantId: input.tenantId,
      metadata: {
        contactId: input.contactId,
        capability: input.capability,
        selectedJid: null,
        source: 'fallback',
      },
    });

    return {
      jid: '',
      contactId: input.contactId,
      source: 'fallback',
      capability: input.capability,
    };
  }

  async recordOperationalSendResult(input: RecordOperationalSendResultInput) {
    const parsed = this.parser.parse(input.jid);
    if (!parsed.isOperationalAddress || this.parser.isGroup(parsed.normalized)) return;

    const now = new Date();
    const data = input.success
      ? {
          lastSendSuccessAt: now,
          lastValidatedAt: now,
          status: 'active',
        }
      : {
          lastSendFailureAt: now,
        };

    try {
      await (this.prisma as any).mod_pluggor_whatsapp_contact_identities.updateMany({
        where: {
          tenantId: input.tenantId,
          jid: parsed.normalized,
        },
        data,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to record operational send result for ${input.scope}: ${message}`);
    }
  }

  private resolveLegacyFallbackJid(target: string): string {
    const parsed = this.parser.parse(target);
    if (parsed.isOperationalAddress) {
      return parsed.normalized;
    }

    const clean = String(target || '').replace(/\D/g, '');
    if (!clean) {
      return parsed.normalized;
    }

    const phone = clean.startsWith('55') || clean.length <= 9 ? clean : `55${clean}`;
    const fallback = `${phone}@s.whatsapp.net`;
    recordIdentityRuntimeWarning({
      code: 'manual_capability_inference_by_jid_type',
      message: 'Legacy operational fallback inferred WhatsApp PN capability from a phone-shaped target.',
      scope: 'IdentityResolutionService.resolveLegacyFallbackJid',
      featureFlag: 'capability_resolution_shadow_mode',
      metadata: {
        target,
        fallback,
      },
    });
    return fallback;
  }

  private mapIdentityCandidates(contact: ContactWithIdentities | null): OperationalIdentityCandidate[] {
    return (contact?.identities || []).map((identity) => ({
      jid: identity.jid,
      jidType: identity.jidType,
      status: identity.status,
      confidenceScore: identity.confidenceScore,
      lastSeenAt: identity.lastSeenAt ? new Date(identity.lastSeenAt) : null,
      lastValidatedAt: identity.lastValidatedAt ? new Date(identity.lastValidatedAt) : null,
      lastSendSuccessAt: identity.lastSendSuccessAt ? new Date(identity.lastSendSuccessAt) : null,
      lastSendFailureAt: identity.lastSendFailureAt ? new Date(identity.lastSendFailureAt) : null,
    }));
  }
}
