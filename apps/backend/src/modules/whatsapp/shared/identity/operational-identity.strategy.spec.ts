import { OperationalIdentityStrategy } from './operational-identity.strategy';

describe('OperationalIdentityStrategy', () => {
  const now = new Date('2026-05-27T12:00:00.000Z');

  it('prefers recently successful active identities over stale primary-looking aliases', () => {
    const strategy = new OperationalIdentityStrategy();

    const selected = strategy.selectCandidate({
      now,
      candidates: [
        {
          jid: '551199999999@s.whatsapp.net',
          jidType: 'pn',
          status: 'stale',
          confidenceScore: 0.7,
          lastSendFailureAt: '2026-05-27T11:30:00.000Z',
        },
        {
          jid: '18392019238123@lid',
          jidType: 'lid',
          status: 'active',
          confidenceScore: 0.95,
          lastSendSuccessAt: '2026-05-27T11:45:00.000Z',
        },
      ],
    });

    expect(selected?.jid).toBe('18392019238123@lid');
  });

  it('excludes invalid identities from operational selection', () => {
    const strategy = new OperationalIdentityStrategy();

    const selected = strategy.selectCandidate({
      now,
      candidates: [
        {
          jid: '18392019238123@lid',
          jidType: 'lid',
          status: 'invalid',
          confidenceScore: 1,
          lastSendSuccessAt: '2026-05-27T11:55:00.000Z',
        },
        {
          jid: '551199999999@s.whatsapp.net',
          jidType: 'pn',
          status: 'active',
          confidenceScore: 0.6,
        },
      ],
    });

    expect(selected?.jid).toBe('551199999999@s.whatsapp.net');
  });

  it('prefers PN identities for profile lookup even when LID is stronger for sending', () => {
    const strategy = new OperationalIdentityStrategy();

    const selected = strategy.selectForCapability({
      now,
      capability: 'PROFILE_LOOKUP',
      candidates: [
        {
          jid: '18392019238123@lid',
          jidType: 'lid',
          status: 'active',
          confidenceScore: 1,
          lastSendSuccessAt: '2026-05-27T11:59:00.000Z',
        },
        {
          jid: '551199999999@s.whatsapp.net',
          jidType: 'pn',
          status: 'active',
          confidenceScore: 0.8,
          lastSeenAt: '2026-05-25T12:00:00.000Z',
        },
      ],
    });

    expect(selected?.jid).toBe('551199999999@s.whatsapp.net');
  });
});
