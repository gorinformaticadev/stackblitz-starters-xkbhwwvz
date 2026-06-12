import { Injectable } from '@nestjs/common';
import { IdentityParser } from './identity-parser';

export type OperationalIdentityCandidate = {
  jid: string;
  jidType: string;
  status?: string | null;
  confidenceScore?: number | string | null;
  lastSeenAt?: Date | string | null;
  lastValidatedAt?: Date | string | null;
  lastSendSuccessAt?: Date | string | null;
  lastSendFailureAt?: Date | string | null;
};

export type OperationalIdentitySelectionContext = {
  candidates: OperationalIdentityCandidate[];
  now?: Date;
};

export type IdentityCapability =
  | 'SEND_MESSAGE'
  | 'PROFILE_LOOKUP'
  | 'BUSINESS_METADATA'
  | 'PRESENCE';

export type CapabilityIdentitySelectionContext = OperationalIdentitySelectionContext & {
  capability: IdentityCapability;
};

@Injectable()
export class OperationalIdentityStrategy {
  private readonly parser = new IdentityParser();

  selectCandidate(context: OperationalIdentitySelectionContext): OperationalIdentityCandidate | null {
    const now = context.now || new Date();
    const scored = (context.candidates || [])
      .map((candidate) => ({
        candidate,
        score: this.scoreCandidate(candidate, now),
      }))
      .filter((entry) => entry.score > Number.NEGATIVE_INFINITY)
      .sort((a, b) => b.score - a.score);

    return scored[0]?.candidate || null;
  }

  selectForCapability(context: CapabilityIdentitySelectionContext): OperationalIdentityCandidate | null {
    if (context.capability === 'SEND_MESSAGE') {
      return this.selectCandidate(context);
    }

    const now = context.now || new Date();
    const scored = (context.candidates || [])
      .map((candidate) => ({
        candidate,
        score: this.scoreCapabilityCandidate(candidate, context.capability, now),
      }))
      .filter((entry) => entry.score > Number.NEGATIVE_INFINITY)
      .sort((a, b) => b.score - a.score);

    return scored[0]?.candidate || null;
  }

  private scoreCandidate(candidate: OperationalIdentityCandidate, now: Date): number {
    const parsed = this.parser.parse(candidate.jid);
    if (!parsed.isOperationalAddress) return Number.NEGATIVE_INFINITY;

    const status = candidate.status || 'active';
    if (status === 'invalid' || status === 'blocked' || status === 'deprecated') {
      return Number.NEGATIVE_INFINITY;
    }

    let score = this.confidence(candidate.confidenceScore) * 100;

    if (status === 'active') score += 30;
    if (status === 'quarantined') score -= 40;
    if (status === 'stale') score -= 20;

    score += this.recencyScore(candidate.lastSendSuccessAt, now, 35);
    score -= this.recencyScore(candidate.lastSendFailureAt, now, 45);
    score += this.recencyScore(candidate.lastValidatedAt, now, 25);
    score += this.recencyScore(candidate.lastSeenAt, now, 20);

    if (parsed.type === 'whatsapp_pn' || candidate.jidType === 'pn') score += 10;
    if (parsed.type === 'whatsapp_lid' || candidate.jidType === 'lid') score += 3;

    return score;
  }

  private scoreCapabilityCandidate(
    candidate: OperationalIdentityCandidate,
    capability: IdentityCapability,
    now: Date,
  ): number {
    const baseScore = this.scoreCandidate(candidate, now);
    if (baseScore === Number.NEGATIVE_INFINITY) return baseScore;

    const parsed = this.parser.parse(candidate.jid);
    let score = baseScore;

    if (
      capability === 'PROFILE_LOOKUP' ||
      capability === 'BUSINESS_METADATA' ||
      capability === 'PRESENCE'
    ) {
      if (parsed.type === 'whatsapp_pn' || candidate.jidType === 'pn') score += 80;
      if (parsed.type === 'whatsapp_lid' || candidate.jidType === 'lid') score -= 35;
    }

    return score;
  }

  private confidence(value: OperationalIdentityCandidate['confidenceScore']): number {
    const parsed = Number(value ?? 1);
    if (!Number.isFinite(parsed)) return 1;
    return Math.max(0, Math.min(parsed, 1));
  }

  private recencyScore(value: Date | string | null | undefined, now: Date, weight: number): number {
    if (!value) return 0;
    const timestamp = new Date(value).getTime();
    if (!Number.isFinite(timestamp)) return 0;

    const ageHours = Math.max(0, (now.getTime() - timestamp) / 36e5);
    return weight / (1 + ageHours / 24);
  }
}
