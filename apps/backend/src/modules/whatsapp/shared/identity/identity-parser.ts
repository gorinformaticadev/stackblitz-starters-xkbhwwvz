export type TransportIdentityType = 'whatsapp_pn' | 'whatsapp_lid' | 'whatsapp_group' | 'unknown';

export type ParsedTransportIdentity = {
  raw: string;
  normalized: string;
  type: TransportIdentityType;
  userPart: string;
  domain: string | null;
  isOperationalAddress: boolean;
};

export class IdentityParser {
  parse(input: string): ParsedTransportIdentity {
    const raw = String(input || '').trim();
    const normalized = this.normalize(raw);
    const [userPart, domain = null] = normalized.includes('@')
      ? normalized.split('@', 2)
      : [normalized, null];
    const type = this.detectType(normalized);

    return {
      raw,
      normalized,
      type,
      userPart,
      domain,
      isOperationalAddress: type !== 'unknown',
    };
  }

  normalize(input: string): string {
    const raw = String(input || '').trim();
    if (!raw) {
      return '';
    }

    if (!raw.includes('@')) {
      return raw;
    }

    const [rawUser, domain] = raw.split('@', 2);
    const user = rawUser.includes(':') ? rawUser.split(':', 1)[0] : rawUser;
    return `${user}@${domain}`;
  }

  detectType(identity: string): TransportIdentityType {
    const normalized = this.normalize(identity);
    if (normalized.endsWith('@g.us')) {
      return 'whatsapp_group';
    }
    if (normalized.endsWith('@lid')) {
      return 'whatsapp_lid';
    }
    if (normalized.endsWith('@s.whatsapp.net')) {
      return 'whatsapp_pn';
    }
    return 'unknown';
  }

  isGroup(identity: string): boolean {
    return this.detectType(identity) === 'whatsapp_group';
  }

  isUuid(value: string): boolean {
    return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(
      String(value || '').trim(),
    );
  }
}
