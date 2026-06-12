type IdentityGovernanceMetadata = Record<string, unknown>;

const STRICT_MODE = 'strict';
const GOVERNANCE_MODES = ['normal', 'conservative', 'frozen', 'manual_only'] as const;
const FEATURE_FLAGS = [
  'identity_governance_soft_enforcement',
  'capability_resolution_shadow_mode',
  'identity_constraint_readiness',
  'avatar_resolution_governance',
] as const;

export type IdentityGovernanceMode = typeof GOVERNANCE_MODES[number];
export type IdentityGovernanceFeatureFlag = typeof FEATURE_FLAGS[number];
export type IdentityGovernanceSignalKind = 'violation' | 'shadow_validation' | 'runtime_warning' | 'trace';

export type IdentityGovernanceViolation = {
  code: string;
  message: string;
  metadata: IdentityGovernanceMetadata;
  at: Date;
  kind?: IdentityGovernanceSignalKind;
  metric?: string;
  traceEvent?: string;
  featureFlag?: IdentityGovernanceFeatureFlag;
};

type IdentityGovernanceReporter = (violation: IdentityGovernanceViolation) => void;

let reporter: IdentityGovernanceReporter | null = null;

export function setIdentityGovernanceReporter(nextReporter: IdentityGovernanceReporter | null) {
  reporter = nextReporter;
}

function getEnforcementMode() {
  return process.env.IDENTITY_GOVERNANCE_ENFORCEMENT || 'warn';
}

export function getIdentityGovernanceMode(): IdentityGovernanceMode {
  const mode = process.env.IDENTITY_GOVERNANCE_MODE;
  return GOVERNANCE_MODES.includes(mode as IdentityGovernanceMode)
    ? mode as IdentityGovernanceMode
    : 'normal';
}

export function isIdentityGovernanceFeatureEnabled(flag: IdentityGovernanceFeatureFlag): boolean {
  const raw = process.env[flag.toUpperCase()];
  if (raw === undefined) {
    return false;
  }
  return ['1', 'true', 'yes', 'on', 'enabled'].includes(String(raw).trim().toLowerCase());
}

export function getIdentityGovernanceFeatureFlags(): Record<IdentityGovernanceFeatureFlag, boolean> {
  return FEATURE_FLAGS.reduce(
    (acc, flag) => ({
      ...acc,
      [flag]: isIdentityGovernanceFeatureEnabled(flag),
    }),
    {} as Record<IdentityGovernanceFeatureFlag, boolean>,
  );
}

function reportIdentityGovernanceViolation(
  code: string,
  message: string,
  metadata: IdentityGovernanceMetadata = {},
) {
  const violation = {
    code,
    message,
    metadata,
    at: new Date(),
    kind: 'violation' as const,
  };
  const payload = {
    code,
    message,
    metadata,
  };

  reporter?.(violation);

  if (getEnforcementMode() === STRICT_MODE) {
    throw new Error(`IDENTITY_GOVERNANCE_VIOLATION ${JSON.stringify(payload)}`);
  }

  console.warn(`IDENTITY_GOVERNANCE_VIOLATION ${JSON.stringify(payload)}`);
}

function reportSoftIdentityGovernanceSignal(input: {
  code: string;
  message: string;
  metadata?: IdentityGovernanceMetadata;
  kind: Exclude<IdentityGovernanceSignalKind, 'violation'>;
  metric: string;
  traceEvent?: string;
  featureFlag?: IdentityGovernanceFeatureFlag;
}) {
  // Sampling Strategy: Full traces only for anomaly/debug, otherwise emit sample (1%) to avoid IO lock in production.
  if (input.kind === 'trace' && process.env.IDENTITY_GOVERNANCE_DEBUG !== 'true') {
    if (Math.random() > 0.01) {
      return;
    }
  }

  const violation = {
    code: input.code,
    message: input.message,
    metadata: input.metadata || {},
    at: new Date(),
    kind: input.kind,
    metric: input.metric,
    traceEvent: input.traceEvent,
    featureFlag: input.featureFlag,
  };

  reporter?.(violation);

  const payload = {
    code: input.code,
    message: input.message,
    kind: input.kind,
    metric: input.metric,
    traceEvent: input.traceEvent,
    featureFlag: input.featureFlag,
    metadata: input.metadata || {},
  };
  console.warn(`IDENTITY_GOVERNANCE_SOFT_SIGNAL ${JSON.stringify(payload)}`);
}

export function recordIdentityShadowValidation(input: {
  code: string;
  message: string;
  scope: string;
  tenantId?: string | null;
  sessionId?: string | null;
  metadata?: IdentityGovernanceMetadata;
  featureFlag?: IdentityGovernanceFeatureFlag;
}) {
  reportSoftIdentityGovernanceSignal({
    code: input.code,
    message: input.message,
    kind: 'shadow_validation',
    metric: `identity.shadow_validation.${input.code}`,
    traceEvent: `identity.shadow_validation.${input.code}`,
    featureFlag: input.featureFlag,
    metadata: {
      ...input.metadata,
      scope: input.scope,
      tenantId: input.tenantId,
      sessionId: input.sessionId,
      wouldBlockFutureConstraint: true,
    },
  });
}

export function recordIdentityRuntimeWarning(input: {
  code: string;
  message: string;
  scope: string;
  tenantId?: string | null;
  sessionId?: string | null;
  metadata?: IdentityGovernanceMetadata;
  featureFlag?: IdentityGovernanceFeatureFlag;
}) {
  reportSoftIdentityGovernanceSignal({
    code: input.code,
    message: input.message,
    kind: 'runtime_warning',
    metric: `identity.runtime_warning.${input.code}`,
    traceEvent: `identity.runtime_warning.${input.code}`,
    featureFlag: input.featureFlag,
    metadata: {
      ...input.metadata,
      scope: input.scope,
      tenantId: input.tenantId,
      sessionId: input.sessionId,
    },
  });
}

export function recordIdentityTraceEvent(input: {
  event: string;
  scope: string;
  tenantId?: string | null;
  sessionId?: string | null;
  correlationId?: string | null;
  metadata?: IdentityGovernanceMetadata;
}) {
  reportSoftIdentityGovernanceSignal({
    code: input.event,
    message: `Identity governance trace event: ${input.event}`,
    kind: 'trace',
    metric: `identity.trace.${input.event}`,
    traceEvent: input.event,
    metadata: {
      ...input.metadata,
      scope: input.scope,
      tenantId: input.tenantId,
      sessionId: input.sessionId,
      correlationId: input.correlationId,
    },
  });
}

export function isTransportIdentity(value?: string | null): boolean {
  const normalized = String(value || '').trim();
  return normalized.endsWith('@lid') || normalized.endsWith('@s.whatsapp.net');
}

export function isLidTransportIdentity(value?: string | null): boolean {
  return String(value || '').trim().endsWith('@lid');
}

export function assertIndividualConversationHasContactId(input: {
  isGroup: boolean;
  contactId?: string | null;
  tenantId?: string | null;
  sessionId?: string | null;
  scope: string;
}) {
  if (!input.isGroup && !input.contactId) {
    reportIdentityGovernanceViolation(
      'individual_conversation_without_contact_id',
      'Individual conversations must be created through logical contact identity resolution.',
      input,
    );
  }
}

export function recordOperationalJidFallback(input: {
  tenantId?: string | null;
  attemptedTarget: string;
  resolvedFallback: string;
  scope: string;
  reason: string;
}) {
  reportIdentityGovernanceViolation(
    'operational_jid_fallback',
    'Operational JID resolution used fallback instead of a governed identity candidate.',
    input,
  );
}

export function recordLegacyIdentityApiUsage(input: {
  tenantId?: string | null;
  scope: string;
  legacyApi: string;
  replacement: string;
}) {
  reportIdentityGovernanceViolation(
    'legacy_identity_api_usage',
    'Legacy identity API usage must migrate to the canonical identity boundary.',
    input,
  );
}

export function assertAutomatedIdentityGovernanceAllowed(input: {
  tenantId?: string | null;
  scope: string;
  operation: string;
}) {
  const mode = getIdentityGovernanceMode();
  if (mode === 'frozen' || mode === 'manual_only') {
    reportIdentityGovernanceViolation(
      'automated_identity_governance_blocked',
      'Automated identity governance is blocked by the current governance mode.',
      {
        ...input,
        governanceMode: mode,
      },
    );
  }
}

export function toHumanDisplayPhone(value?: string | null): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (isTransportIdentity(trimmed)) return '';
  return trimmed;
}
