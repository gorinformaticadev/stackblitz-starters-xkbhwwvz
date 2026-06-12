import * as fs from 'fs';
import * as path from 'path';
import { StatusParser } from './status-parser';

describe('WhatsApp Status Parser', () => {
    const getFixturePath = (filename: string) => {
        return path.join(__dirname, '../../../../test/fixtures/status', filename);
    };

    const loadFixture = (filename: string) => {
        const filePath = getFixturePath(filename);
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    };

    it('should parse a text status post (STATUS_POST)', () => {
        const payload = loadFixture('status-text.json');
        const result = StatusParser.parse(payload);

        expect(result.isStatus).toBe(true);
        expect(result.eventType).toBe('POST');
        expect(result.msgId).toBe('A5CB15FB175FBFD1B6141FAD7ED51C98');
        expect(result.text).toBe('Texto trst');
        expect(result.senderJid).toBe('218416753426583@lid');
    });

    it('should parse a text status reply (STATUS_REPLY)', () => {
        const payload = loadFixture('status-reply-text.json');
        const result = StatusParser.parse(payload);

        expect(result.isStatus).toBe(true);
        expect(result.eventType).toBe('REPLY');
        expect(result.msgId).toBe('ACEA2ABA3E63B8206E099514369FAF65');
        expect(result.text).toBe('Resposta texto');
        expect(result.quotedMsgId).toBe('A5CB15FB175FBFD1B6141FAD7ED51C98');
        expect(result.quotedContent).toBe('Texto trst');
        expect(result.senderJid).toBe('253381679567046@lid');
    });

    it('should parse a status reaction / like (STATUS_REACTION)', () => {
        const payload = loadFixture('status-reaction.json');
        const result = StatusParser.parse(payload);

        expect(result.isStatus).toBe(true);
        expect(result.eventType).toBe('REACTION');
        expect(result.msgId).toBe('AC8BEB49908D0CAC37DD6E037F4EBD81');
        expect(result.reactionEmoji).toBe('💚');
        expect(result.targetMsgId).toBe('A5CB15FB175FBFD1B6141FAD7ED51C98');
        expect(result.senderJid).toBe('253381679567046@lid');
    });

    it('should parse a sticker status reply (STATUS_REPLY)', () => {
        const payload = loadFixture('status-reply-sticker.json');
        const result = StatusParser.parse(payload);

        expect(result.isStatus).toBe(true);
        expect(result.eventType).toBe('REPLY');
        expect(result.msgId).toBe('AC5826DCACE7D6B532115F7079D1C02E');
        expect(result.mediaMimetype).toBe('image/webp');
        expect(result.quotedMsgId).toBe('A5CB15FB175FBFD1B6141FAD7ED51C98');
        expect(result.quotedContent).toBe('Texto trst');
        expect(result.senderJid).toBe('253381679567046@lid');
    });

    it('should parse an image status post (STATUS_POST)', () => {
        const payload = loadFixture('status-image.json');
        const result = StatusParser.parse(payload);

        expect(result.isStatus).toBe(true);
        expect(result.eventType).toBe('POST');
        expect(result.msgId).toBe('A5B74D5CBCBF553E60D8F8B0D6A0E8C2');
        expect(result.mediaMimetype).toBe('image/jpeg');
    });

    it('should parse a reply to an image status (STATUS_REPLY)', () => {
        const payload = loadFixture('status-reply-image.json');
        const result = StatusParser.parse(payload);

        expect(result.isStatus).toBe(true);
        expect(result.eventType).toBe('REPLY');
        expect(result.msgId).toBe('AC384EBB0402B3F50C565460F4D86C39');
        expect(result.text).toBe('😂');
        expect(result.quotedMsgId).toBe('A5B74D5CBCBF553E60D8F8B0D6A0E8C2');
        expect(result.quotedContent).toBe('');
    });

    it('should parse a video status post (STATUS_POST)', () => {
        const payload = loadFixture('status-video.json');
        const result = StatusParser.parse(payload);

        expect(result.isStatus).toBe(true);
        expect(result.eventType).toBe('POST');
        expect(result.msgId).toBe('A5073DEF58963EAD9F2CB9CF16701B56');
        expect(result.mediaMimetype).toBe('video/mp4');
    });

    it('should parse a reply to a video status (STATUS_REPLY)', () => {
        const payload = loadFixture('status-reply-video.json');
        const result = StatusParser.parse(payload);

        expect(result.isStatus).toBe(true);
        expect(result.eventType).toBe('REPLY');
        expect(result.msgId).toBe('AC415CA21E89BAD5F74AC6CEDF8F4C16');
        expect(result.text).toBe('Status com vídeos resposta');
        expect(result.quotedMsgId).toBe('A5073DEF58963EAD9F2CB9CF16701B56');
        expect(result.quotedContent).toBe('');
    });

    it('should parse a GIF status post (STATUS_POST)', () => {
        const payload = loadFixture('status-gif.json');
        const result = StatusParser.parse(payload);

        expect(result.isStatus).toBe(true);
        expect(result.eventType).toBe('POST');
        expect(result.msgId).toBe('A59332017E8CCBB3AC175CC9E2C2BA34');
        expect(result.mediaMimetype).toBe('video/mp4');
    });

    it('should parse a reply to a GIF status (STATUS_REPLY)', () => {
        const payload = loadFixture('status-reply-gif.json');
        const result = StatusParser.parse(payload);

        expect(result.isStatus).toBe(true);
        expect(result.eventType).toBe('REPLY');
        expect(result.msgId).toBe('AC44E017B4B7CED0F28421D0C24A5F0B');
        expect(result.text).toBe('Status com Gif resposta');
        expect(result.quotedMsgId).toBe('A59332017E8CCBB3AC175CC9E2C2BA34');
    });

    it('should parse a Web status reply (STATUS_REPLY)', () => {
        const payload = loadFixture('status-reply-web.json');
        const result = StatusParser.parse(payload);

        expect(result.isStatus).toBe(true);
        expect(result.eventType).toBe('REPLY');
        expect(result.msgId).toBe('3EB02B9EC6D26B5D3F37FD');
        expect(result.text).toBe('Respondendo status de contato pelo whatsapp web');
        expect(result.quotedMsgId).toBe('ACEEBD2465E472E3FC8AA39AF866967D');
    });
});


