import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '@core/prisma/prisma.service';
import {
  getIdentityGovernanceFeatureFlags,
  getIdentityGovernanceMode,
  IdentityGovernanceViolation,
  setIdentityGovernanceReporter,
} from './identity-governance.runtime';

type IdentityGovernanceTelemetryRecord = IdentityGovernanceViolation & {
  atMs: number;
};

export type IdentityGovernanceTelemetrySnapshot = {
  status: 'ok';
  governanceMode: string;
  featureFlags: ReturnType<typeof getIdentityGovernanceFeatureFlags>;
  windowStart: string;
  windowSeconds: number;
  totalSignalsRecent: number;
  totalViolationsRecent: number;
  totalShadowValidationsRecent: number;
  totalRuntimeWarningsRecent: number;
  totalTraceEventsRecent: number;
  byCode: Array<{
    code: string;
    count: number;
    lastSeenAt: string;
  }>;
  byScope: Array<{
    scope: string;
    count: number;
    lastSeenAt: string;
  }>;
  recent: Array<{
    code: string;
    message: string;
    kind: string;
    metric: string | null;
    traceEvent: string | null;
    featureFlag: string | null;
    scope: string | null;
    tenantId: string | null;
    sessionId: string | null;
    correlationId: string | null;
    at: string;
  }>;
};

export type IdentityGovernanceReadinessSnapshot = {
  status: 'ok' | 'unavailable';
  governanceMode: string;
  featureFlags: ReturnType<typeof getIdentityGovernanceFeatureFlags>;
  checkedAt: string;
  database: {
    contactsPhoneContainingLid: number | null;
    contactPhoneContainingLid: number | null;
    legacyContactsPhoneContainingLid: number | null;
    individualConversationsWithoutContactId: number | null;
    ticketsWithoutContactId: number | null;
    messagesWithoutResolvedContactId: number | null;
    endpointsReturningLidAsPhoneCandidates: number | null;
    avatarLookupsOnLidIdentity: number | null;
    pnLidIdentityRows: number | null;
  };
  runtime: {
    lookupByDisplayPhoneWarnings: number;
    profileLookupOutsideResolverWarnings: number;
    manualCapabilityInferenceWarnings: number;
    phoneKeyedCacheWarnings: number;
    lidPersistedInPhoneWarnings: number;
  };
  error?: string;
};

export type IdentityGovernanceDataQualitySnapshot = {
  status: 'ok' | 'unavailable';
  governanceMode: string;
  checkedAt: string;
  conversationsWithoutContactId: number | null;
  duplicateConversationContactScopes: number | null;
  ticketsWithoutContactId: number | null;
  messagesWithoutResolvedContactId: number | null;
  messagesWithoutOriginalJid: number | null;
  knownTransportIdentities: number | null;
  quarantinedIdentities: number | null;
  staleIdentities: number | null;
  pendingReconciliationJobs: number | null;
  recentMergeEvents: number | null;
  contactsWithTransportIdentityPhone: number | null;
  conversationsWithTransportIdentityContactPhone: number | null;
  ticketsWithTransportIdentityContactPhone: number | null;
  avatarsOnTransportIdentityPhoneContacts: number | null;
  conversationsWithAvatarButNoContactId: number | null;
  featureFlags: ReturnType<typeof getIdentityGovernanceFeatureFlags>;
  error?: string;
};

const RETENTION_MS = 6 * 60 * 60 * 1000;
const MAX_RECORDS = 2_000;
const DEFAULT_WINDOW_MS = 60 * 60 * 1000;
const DEFAULT_LIMIT = 20;

@Injectable()
export class IdentityGovernanceTelemetryService implements OnModuleInit {
  private readonly logger = new Logger(IdentityGovernanceTelemetryService.name);
  private readonly records: IdentityGovernanceTelemetryRecord[] = [];

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    setIdentityGovernanceReporter((violation) => this.recordViolation(violation));
  }

  recordViolation(violation: IdentityGovernanceViolation): void {
    const atMs = violation.at.getTime();
    this.prune();
    this.records.push({
      ...violation,
      atMs,
    });
    this.trim();

    this.logger.warn('IDENTITY_GOVERNANCE_TELEMETRY', {
      code: violation.code,
      kind: violation.kind || 'violation',
      metric: violation.metric || null,
      traceEvent: violation.traceEvent || null,
      featureFlag: violation.featureFlag || null,
      scope: this.readMetadataString(violation.metadata, 'scope'),
      tenantId: this.readMetadataString(violation.metadata, 'tenantId'),
      sessionId: this.readMetadataString(violation.metadata, 'sessionId'),
      correlationId: this.readMetadataString(violation.metadata, 'correlationId'),
    });
  }

  getSnapshot(windowMs = DEFAULT_WINDOW_MS, limit = DEFAULT_LIMIT): IdentityGovernanceTelemetrySnapshot {
    const normalizedWindowMs = this.normalizeWindowMs(windowMs);
    const normalizedLimit = this.normalizeLimit(limit);
    const cutoff = Date.now() - normalizedWindowMs;
    this.prune(cutoff);

    const relevant = this.records.filter((record) => record.atMs >= cutoff);

    return {
      status: 'ok',
      governanceMode: getIdentityGovernanceMode(),
      featureFlags: getIdentityGovernanceFeatureFlags(),
      windowStart: new Date(cutoff).toISOString(),
      windowSeconds: Math.floor(normalizedWindowMs / 1000),
      totalSignalsRecent: relevant.length,
      totalViolationsRecent: relevant.filter((record) => this.recordKind(record) === 'violation').length,
      totalShadowValidationsRecent: relevant.filter((record) => this.recordKind(record) === 'shadow_validation').length,
      totalRuntimeWarningsRecent: relevant.filter((record) => this.recordKind(record) === 'runtime_warning').length,
      totalTraceEventsRecent: relevant.filter((record) => this.recordKind(record) === 'trace').length,
      byCode: this.aggregateBy(relevant, (record) => record.code, normalizedLimit),
      byScope: this.aggregateBy(
        relevant,
        (record) => this.readMetadataString(record.metadata, 'scope') || 'unknown',
        normalizedLimit,
      ),
      recent: relevant
        .slice(-normalizedLimit)
        .reverse()
        .map((record) => ({
          code: record.code,
          message: record.message,
          kind: this.recordKind(record),
          metric: record.metric || null,
          traceEvent: record.traceEvent || null,
          featureFlag: record.featureFlag || null,
          scope: this.readMetadataString(record.metadata, 'scope'),
          tenantId: this.readMetadataString(record.metadata, 'tenantId'),
          sessionId: this.readMetadataString(record.metadata, 'sessionId'),
          correlationId: this.readMetadataString(record.metadata, 'correlationId'),
          at: record.at.toISOString(),
        })),
    };
  }

  async getReadinessSnapshot(): Promise<IdentityGovernanceReadinessSnapshot> {
    try {
      const [
        contactsPhoneContainingLid,
        contactPhoneContainingLid,
        legacyContactsPhoneContainingLid,
        individualConversationsWithoutContactId,
        ticketsWithoutContactId,
        messagesWithoutResolvedContactId,
        endpointsReturningLidAsPhoneCandidates,
        avatarLookupsOnLidIdentity,
        pnLidIdentityRows,
      ] = await Promise.all([
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_pluggor_whatsapp_contacts
          WHERE phone_original LIKE '%@lid'
             OR phone_normalized LIKE '%@lid'
             OR phone_formatted LIKE '%@lid'
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_whatsapp_conversations
          WHERE contact_phone LIKE '%@lid'
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM contacts
          WHERE phone LIKE '%@lid'
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_whatsapp_conversations
          WHERE contact_id IS NULL
            AND (alt_jid IS NULL OR alt_jid NOT LIKE '%@g.us')
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM whatsapp_tickets
          WHERE contact_id IS NULL
            AND contact_phone NOT LIKE '%@g.us'
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_whatsapp_messages
          WHERE resolved_contact_id IS NULL
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM (
            SELECT contact_phone AS phone_value FROM mod_whatsapp_conversations WHERE contact_phone LIKE '%@lid'
            UNION ALL
            SELECT contact_phone AS phone_value FROM whatsapp_tickets WHERE contact_phone LIKE '%@lid'
            UNION ALL
            SELECT from_phone AS phone_value FROM mod_whatsapp_messages WHERE from_phone LIKE '%@lid'
            UNION ALL
            SELECT to_phone AS phone_value FROM mod_whatsapp_messages WHERE to_phone LIKE '%@lid'
          ) lid_phone_dto_candidates
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_pluggor_whatsapp_contacts
          WHERE profile_picture_source_capability = 'PROFILE_LOOKUP'
            AND profile_picture_source_identity LIKE '%@lid'
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_pluggor_whatsapp_contact_identities
          WHERE jid LIKE '%@lid'
             OR jid LIKE '%@s.whatsapp.net'
        `),
      ]);

      return {
        status: 'ok',
        governanceMode: getIdentityGovernanceMode(),
        featureFlags: getIdentityGovernanceFeatureFlags(),
        checkedAt: new Date().toISOString(),
        database: {
          contactsPhoneContainingLid,
          contactPhoneContainingLid,
          legacyContactsPhoneContainingLid,
          individualConversationsWithoutContactId,
          ticketsWithoutContactId,
          messagesWithoutResolvedContactId,
          endpointsReturningLidAsPhoneCandidates,
          avatarLookupsOnLidIdentity,
          pnLidIdentityRows,
        },
        runtime: {
          lookupByDisplayPhoneWarnings: this.countRecordsByCode('lookup_relational_by_display_phone'),
          profileLookupOutsideResolverWarnings: this.countRecordsByCode('profile_lookup_outside_capability_resolver'),
          manualCapabilityInferenceWarnings: this.countRecordsByCode('manual_capability_inference_by_jid_type'),
          phoneKeyedCacheWarnings: this.countRecordsByCode('phone_keyed_identity_cache'),
          lidPersistedInPhoneWarnings: this.countRecordsByCode('lid_persisted_in_phone_semantic_field'),
        },
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        status: 'unavailable',
        governanceMode: getIdentityGovernanceMode(),
        featureFlags: getIdentityGovernanceFeatureFlags(),
        checkedAt: new Date().toISOString(),
        database: {
          contactsPhoneContainingLid: null,
          contactPhoneContainingLid: null,
          legacyContactsPhoneContainingLid: null,
          individualConversationsWithoutContactId: null,
          ticketsWithoutContactId: null,
          messagesWithoutResolvedContactId: null,
          endpointsReturningLidAsPhoneCandidates: null,
          avatarLookupsOnLidIdentity: null,
          pnLidIdentityRows: null,
        },
        runtime: {
          lookupByDisplayPhoneWarnings: this.countRecordsByCode('lookup_relational_by_display_phone'),
          profileLookupOutsideResolverWarnings: this.countRecordsByCode('profile_lookup_outside_capability_resolver'),
          manualCapabilityInferenceWarnings: this.countRecordsByCode('manual_capability_inference_by_jid_type'),
          phoneKeyedCacheWarnings: this.countRecordsByCode('phone_keyed_identity_cache'),
          lidPersistedInPhoneWarnings: this.countRecordsByCode('lid_persisted_in_phone_semantic_field'),
        },
        error: message,
      };
    }
  }

  async getDataQualitySnapshot(): Promise<IdentityGovernanceDataQualitySnapshot> {
    try {
      const [
        conversationsWithoutContactId,
        duplicateConversationContactScopes,
        ticketsWithoutContactId,
        messagesWithoutResolvedContactId,
        messagesWithoutOriginalJid,
        knownTransportIdentities,
        quarantinedIdentities,
        staleIdentities,
        pendingReconciliationJobs,
        recentMergeEvents,
        contactsWithTransportIdentityPhone,
        conversationsWithTransportIdentityContactPhone,
        ticketsWithTransportIdentityContactPhone,
        avatarsOnTransportIdentityPhoneContacts,
        conversationsWithAvatarButNoContactId,
      ] = await Promise.all([
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_whatsapp_conversations
          WHERE contact_id IS NULL
            AND (alt_jid IS NULL OR alt_jid NOT LIKE '%@g.us')
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM (
            SELECT tenant_id, session_id, contact_id
            FROM mod_whatsapp_conversations
            WHERE contact_id IS NOT NULL
            GROUP BY tenant_id, session_id, contact_id
            HAVING COUNT(*) > 1
          ) duplicated
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM whatsapp_tickets
          WHERE contact_id IS NULL
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_whatsapp_messages
          WHERE resolved_contact_id IS NULL
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_whatsapp_messages
          WHERE original_jid IS NULL
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_pluggor_whatsapp_contact_identities
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_pluggor_whatsapp_contact_identities
          WHERE status = 'quarantined'
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_pluggor_whatsapp_contact_identities
          WHERE status = 'stale'
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_pluggor_whatsapp_identity_reconciliation_jobs
          WHERE status IN ('pending', 'locked')
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_pluggor_whatsapp_contact_merge_events
          WHERE created_at >= now() - interval '24 hours'
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_pluggor_whatsapp_contacts
          WHERE phone_original LIKE '%@lid'
             OR phone_original LIKE '%@s.whatsapp.net'
             OR phone_normalized LIKE '%@lid'
             OR phone_normalized LIKE '%@s.whatsapp.net'
             OR phone_formatted LIKE '%@lid'
             OR phone_formatted LIKE '%@s.whatsapp.net'
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_whatsapp_conversations
          WHERE contact_phone LIKE '%@lid'
             OR contact_phone LIKE '%@s.whatsapp.net'
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM whatsapp_tickets
          WHERE contact_phone LIKE '%@lid'
             OR contact_phone LIKE '%@s.whatsapp.net'
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_pluggor_whatsapp_contacts
          WHERE profile_picture IS NOT NULL
            AND (
              phone_original LIKE '%@lid'
              OR phone_original LIKE '%@s.whatsapp.net'
              OR phone_normalized LIKE '%@lid'
              OR phone_normalized LIKE '%@s.whatsapp.net'
            )
        `),
        this.queryCount(`
          SELECT COUNT(*)::int AS count
          FROM mod_whatsapp_conversations
          WHERE contact_picture IS NOT NULL
            AND contact_id IS NULL
            AND (alt_jid IS NULL OR alt_jid NOT LIKE '%@g.us')
        `),
      ]);

      return {
        status: 'ok',
        governanceMode: getIdentityGovernanceMode(),
        featureFlags: getIdentityGovernanceFeatureFlags(),
        checkedAt: new Date().toISOString(),
        conversationsWithoutContactId,
        duplicateConversationContactScopes,
        ticketsWithoutContactId,
        messagesWithoutResolvedContactId,
        messagesWithoutOriginalJid,
        knownTransportIdentities,
        quarantinedIdentities,
        staleIdentities,
        pendingReconciliationJobs,
        recentMergeEvents,
        contactsWithTransportIdentityPhone,
        conversationsWithTransportIdentityContactPhone,
        ticketsWithTransportIdentityContactPhone,
        avatarsOnTransportIdentityPhoneContacts,
        conversationsWithAvatarButNoContactId,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        status: 'unavailable',
        governanceMode: getIdentityGovernanceMode(),
        featureFlags: getIdentityGovernanceFeatureFlags(),
        checkedAt: new Date().toISOString(),
        conversationsWithoutContactId: null,
        duplicateConversationContactScopes: null,
        ticketsWithoutContactId: null,
        messagesWithoutResolvedContactId: null,
        messagesWithoutOriginalJid: null,
        knownTransportIdentities: null,
        quarantinedIdentities: null,
        staleIdentities: null,
        pendingReconciliationJobs: null,
        recentMergeEvents: null,
        contactsWithTransportIdentityPhone: null,
        conversationsWithTransportIdentityContactPhone: null,
        ticketsWithTransportIdentityContactPhone: null,
        avatarsOnTransportIdentityPhoneContacts: null,
        conversationsWithAvatarButNoContactId: null,
        error: message,
      };
    }
  }

  private aggregateBy(
    records: IdentityGovernanceTelemetryRecord[],
    keySelector: (record: IdentityGovernanceTelemetryRecord) => string,
    limit: number,
  ) {
    const aggregate = new Map<string, { count: number; lastSeenAt: number }>();

    for (const record of records) {
      const key = keySelector(record);
      const existing = aggregate.get(key);
      if (!existing) {
        aggregate.set(key, { count: 1, lastSeenAt: record.atMs });
        continue;
      }
      existing.count += 1;
      existing.lastSeenAt = Math.max(existing.lastSeenAt, record.atMs);
    }

    return Array.from(aggregate.entries())
      .map(([key, value]) => ({
        code: key,
        scope: key,
        count: value.count,
        lastSeenAt: new Date(value.lastSeenAt).toISOString(),
      }))
      .sort((left, right) => right.count - left.count || right.lastSeenAt.localeCompare(left.lastSeenAt))
      .slice(0, limit)
      .map((entry) => ({
        code: entry.code,
        scope: entry.scope,
        count: entry.count,
        lastSeenAt: entry.lastSeenAt,
      }));
  }

  private async queryCount(sql: string): Promise<number> {
    const result = await this.prisma.$queryRawUnsafe<Array<{ count: number | bigint | string }>>(
      sql,
    );
    const rawCount = result[0]?.count ?? 0;
    const count = Number(rawCount);
    return Number.isFinite(count) ? count : 0;
  }

  private readMetadataString(metadata: Record<string, unknown>, key: string): string | null {
    const value = metadata[key];
    if (typeof value !== 'string') {
      return null;
    }
    const trimmed = value.trim();
    return trimmed || null;
  }

  private recordKind(record: IdentityGovernanceTelemetryRecord): string {
    return record.kind || 'violation';
  }

  private countRecordsByCode(code: string): number {
    return this.records.filter((record) => record.code === code).length;
  }

  private prune(cutoff = Date.now() - RETENTION_MS) {
    while (this.records.length > 0 && this.records[0].atMs < cutoff) {
      this.records.shift();
    }
  }

  private trim() {
    while (this.records.length > MAX_RECORDS) {
      this.records.shift();
    }
  }

  private normalizeWindowMs(windowMs: number): number {
    if (!Number.isFinite(windowMs) || windowMs <= 0) {
      return DEFAULT_WINDOW_MS;
    }
    return Math.max(60_000, Math.min(24 * 60 * 60 * 1000, Math.floor(windowMs)));
  }

  private normalizeLimit(limit: number): number {
    if (!Number.isFinite(limit) || limit <= 0) {
      return DEFAULT_LIMIT;
    }
    return Math.max(1, Math.min(100, Math.floor(limit)));
  }
}
