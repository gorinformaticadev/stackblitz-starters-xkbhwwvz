import { IdentityParser } from './identity-parser';

describe('IdentityParser', () => {
  const parser = new IdentityParser();

  it('detects WhatsApp transport identity types by explicit domain', () => {
    expect(parser.parse('5511999999999@s.whatsapp.net').type).toBe('whatsapp_pn');
    expect(parser.parse('18392019238123@lid').type).toBe('whatsapp_lid');
    expect(parser.parse('120363000000000000@g.us').type).toBe('whatsapp_group');
  });

  it('does not infer LID from long numeric values without a transport domain', () => {
    const parsed = parser.parse('18392019238123');

    expect(parsed.type).toBe('unknown');
    expect(parsed.isOperationalAddress).toBe(false);
  });

  it('strips device suffixes while preserving explicit transport domain', () => {
    const parsed = parser.parse('5511999999999:2@s.whatsapp.net');

    expect(parsed.normalized).toBe('5511999999999@s.whatsapp.net');
    expect(parsed.type).toBe('whatsapp_pn');
  });
});
