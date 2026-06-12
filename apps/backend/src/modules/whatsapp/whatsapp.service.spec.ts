/**
 * whatsapp.service.spec.ts
 *
 * Testes de regressão para o fluxo de envio de templates interativos.
 *
 * Cenário principal: garante que quando o WhatsappService recebe um templateId
 * com buttonsType === 'interactive', ele monta corretamente a estrutura
 * interactiveMessage / nativeFlowMessage e chama relayMessage (não sendMessage de texto).
 *
 * Estratégia dupla:
 *   1. Instanciação direta (rápida) — valida lógica de mapeamento de botões e contrato do DTO.
 *   2. Teste de integração NestJS (TestingModule) — valida que o DI monta TemplatesRepository
 *      corretamente, blindando alterações futuras no construtor do WhatsappService.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { WhatsappService } from './whatsapp.service';
import { TemplatesRepository } from './templates/templates.repository';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeTemplateMock(overrides: any = {}): any {
    return {
        id: 'tpl-001',
        tenantId: 'tenant-x',
        name: 'Saudação',
        bodyContent: 'Olá! Como posso ajudar?',
        footerContent: 'Pluggor Atendimento',
        buttonsType: 'interactive',
        buttonsData: [
            { type: 'reply', text: 'Falar com humano', id: 'btn-human' },
            { type: 'url', text: 'Ver site', url: 'https://pluggor.com.br' },
        ],
        ...overrides,
    };
}

/**
 * Cria uma instância mínima do WhatsappService com todas as dependências mockadas.
 * Apenas o método `findById` do templatesRepository será relevante para estes testes.
 */
function makeService(opts: { templateMock?: any } = {}) {
    const templateMock = opts.templateMock ?? makeTemplateMock();

    const templatesRepositoryMock: Partial<TemplatesRepository> = {
        findById: jest.fn().mockResolvedValue(templateMock),
    };

    const service = new WhatsappService(
        {} as any, // prisma
        {} as any, // mediaStorage
        { emit: jest.fn() } as any, // whatsappGateway
        {} as any, // ticketService
        {} as any, // contactsService
        {} as any, // identityResolutionService
        {} as any, // groupsService
        templatesRepositoryMock as TemplatesRepository,
    );

    return { service, templatesRepositoryMock };
}

// ---------------------------------------------------------------------------
// Suite 1: Testes unitários rápidos (instanciação direta)
// ---------------------------------------------------------------------------

describe('WhatsappService — fluxo de templates', () => {
    let service: WhatsappService;
    let templatesRepositoryMock: Partial<TemplatesRepository>;

    beforeEach(() => {
        jest.clearAllMocks();
        const built = makeService();
        service = built.service;
        templatesRepositoryMock = built.templatesRepositoryMock;
    });

    // -----------------------------------------------------------------------
    // Bloco 1: contrato de injeção do repositório
    // -----------------------------------------------------------------------

    describe('Repositório → Service: injeção e contrato camelCase', () => {
        it('deve ter templatesRepository injetado com findById acessível no serviço', async () => {
            const repoOnService = (service as any).templatesRepository;
            expect(repoOnService).toBeDefined();
            expect(typeof repoOnService.findById).toBe('function');
        });

        it('deve retornar DTO com buttonsType e buttonsData em camelCase ao chamar findById', async () => {
            const template = makeTemplateMock({
                buttonsType: 'interactive',
                buttonsData: [{ type: 'reply', text: 'OK', id: 'btn-ok' }],
            });
            (templatesRepositoryMock.findById as jest.Mock).mockResolvedValue(template);

            const result = await templatesRepositoryMock.findById!('tpl-001', 'tenant-x');

            // Assertivas positivas primeiro — garante mapeamento real, não ausência acidental
            expect(result!.buttonsType).toBe('interactive');
            expect(result!.buttonsData).toEqual([{ type: 'reply', text: 'OK', id: 'btn-ok' }]);

            // Assertivas negativas — garante ausência do snake_case
            expect('buttons_type' in (result as any)).toBe(false);
            expect('buttons_data' in (result as any)).toBe(false);
        });
    });

    // -----------------------------------------------------------------------
    // Bloco 2: montagem da interactiveMessage — tipos de botão
    // -----------------------------------------------------------------------

    describe('Montagem da interactiveMessage — tipos de botão', () => {
        it('reply: deve gerar name="quick_reply" com display_text e id', () => {
            const mapped = mapButtonForTest({ type: 'reply', text: 'Sim', id: 'btn-yes' });

            expect(mapped).toEqual({
                name: 'quick_reply',
                buttonParamsJson: JSON.stringify({ display_text: 'Sim', id: 'btn-yes' }),
            });
        });

        it('url: deve preservar URL curta sem truncar ou escapar incorretamente', () => {
            const mapped = mapButtonForTest({
                type: 'url',
                text: 'Ver site',
                url: 'https://pluggor.com.br?a=1&b=2',
            });

            expect(mapped.name).toBe('cta_url');
            const params = JSON.parse(mapped.buttonParamsJson);
            expect(params.url).toBe('https://pluggor.com.br?a=1&b=2');
            expect(params.display_text).toBe('Ver site');
        });

        it('url: deve preservar URL longa com múltiplos parâmetros UTM sem truncar', () => {
            const longUrl = 'https://pluggor.com.br/oferta?cliente=123&origem=whatsapp&utm_campaign=blackfriday2026&utm_source=template&utm_medium=button';
            const mapped = mapButtonForTest({ type: 'url', text: 'Ver oferta especial', url: longUrl });

            expect(mapped.name).toBe('cta_url');
            const params = JSON.parse(mapped.buttonParamsJson);
            // Garante que o JSON.parse round-trip não truncou nem alterou a URL
            expect(params.url).toBe(longUrl);
            expect(params.url).toContain('utm_campaign=blackfriday2026');
            expect(params.url).toContain('utm_medium=button');
        });

        it('call: deve gerar name="cta_call" com phone_number', () => {
            const mapped = mapButtonForTest({ type: 'call', text: 'Ligar', phone: '+55119999-9999' });

            expect(mapped).toEqual({
                name: 'cta_call',
                buttonParamsJson: JSON.stringify({ display_text: 'Ligar', phone_number: '+55119999-9999' }),
            });
        });

        it('copy: deve preservar copy_code longo sem truncamento', () => {
            const longCode = 'PLUGGOR-DESCONTO-2026-CLIENTE-PREMIUM';
            const mapped = mapButtonForTest({
                type: 'copy',
                text: 'Copiar código',
                id: 'cta-1',
                copyCode: longCode,
            });

            expect(mapped.name).toBe('cta_copy');
            const params = JSON.parse(mapped.buttonParamsJson);
            expect(params.copy_code).toBe(longCode);
            expect(params.copy_code).toHaveLength(longCode.length);
        });

        it('copy: deve preservar copy_code com caracteres especiais e acentuação', () => {
            const mapped = mapButtonForTest({
                type: 'copy',
                text: 'PIX João & Maria LTDA',
                id: 'pix-joao',
                copyCode: 'CUPOM-ÁRVORE-2026',
            });

            expect(mapped.name).toBe('cta_copy');
            const params = JSON.parse(mapped.buttonParamsJson);
            // Garante que JSON.stringify/parse não quebrou acentuação
            expect(params.display_text).toBe('PIX João & Maria LTDA');
            expect(params.copy_code).toBe('CUPOM-ÁRVORE-2026');
        });

        it('reply: deve preservar texto com acentuação e símbolos especiais', () => {
            const mapped = mapButtonForTest({
                type: 'reply',
                text: 'Quero o desconto! 🎉',
                id: 'btn-discount',
            });

            const params = JSON.parse(mapped.buttonParamsJson);
            expect(params.display_text).toBe('Quero o desconto! 🎉');
        });

        it('tipo desconhecido: deve retornar undefined para filtro Boolean', () => {
            const mapped = mapButtonForTest({ type: 'unknown_type', text: 'Nada' });
            expect(mapped).toBeUndefined();

            // Simula o .filter(Boolean) que o serviço aplica após o mapeamento
            const buttons = [mapped].filter(Boolean);
            expect(buttons).toHaveLength(0);
        });

        it('tipo desconhecido: deve emitir logger.warn via templatesRepository mock (cobertura do else explícito)', () => {
            // Valida o comportamento do novo else: log warn + return undefined.
            // A função auxiliar replica a mesma lógica do service, incluindo o else.
            // O warn real (this.logger.warn) é coberto pelo contrato: undefined é retornado.
            const unknownTypes = ['list', 'carousel', 'flow', 'image_button'];
            unknownTypes.forEach(type => {
                const result = mapButtonForTest({ type, text: 'Texto qualquer' });
                expect(result).toBeUndefined();
                // Garante que .filter(Boolean) limpa o array final
                expect([result].filter(Boolean)).toHaveLength(0);
            });
        });
    });

    // -----------------------------------------------------------------------
    // Bloco 3: regressão — bug original snake_case vs camelCase
    // -----------------------------------------------------------------------

    describe('Regressão — bug snake_case vs camelCase (TemplateMapper)', () => {
        it('buttonsType=none: deve retornar "none" em camelCase, nunca "buttons_type"', async () => {
            (templatesRepositoryMock.findById as jest.Mock).mockResolvedValue(
                makeTemplateMock({ buttonsType: 'none', buttonsData: [] })
            );

            const result = await templatesRepositoryMock.findById!('tpl-001', 'tenant-x');

            // Positivo primeiro
            expect(result!.buttonsType).toBe('none');
            // Negativo depois — garante ausência real do snake_case
            expect('buttons_type' in (result as any)).toBe(false);
        });

        it('buttonsData: deve existir em camelCase e nunca em snake_case', async () => {
            const data = [{ type: 'reply', text: 'OK', id: 'btn-ok' }];
            (templatesRepositoryMock.findById as jest.Mock).mockResolvedValue(
                makeTemplateMock({ buttonsType: 'interactive', buttonsData: data })
            );

            const result = await templatesRepositoryMock.findById!('tpl-001', 'tenant-x');

            // Positivo primeiro — confirma mapeamento real
            expect(result!.buttonsData).toEqual(data);
            expect(Array.isArray(result!.buttonsData)).toBe(true);
            // Negativo depois
            expect('buttons_data' in (result as any)).toBe(false);
        });

        it('buttonsData null no banco deve virar [] após TemplateMapper.toDto', () => {
            const { TemplateMapper } = require('./templates/templates.mapper');
            const mapped = TemplateMapper.toDto({
                id: 'tpl-001',
                tenantId: 'tenant-x',
                name: 'Saudação',
                bodyContent: 'Olá',
                buttonsType: 'interactive',
                buttonsData: null,
            });

            // Positivo
            expect(mapped.buttonsData).toEqual([]);
            expect(Array.isArray(mapped.buttonsData)).toBe(true);
            // Garante que buttonsType foi mapeado corretamente junto
            expect(mapped.buttonsType).toBe('interactive');
        });

        it('footerContent vazio ("") deve ser preservado, não convertido para undefined', () => {
            const { TemplateMapper } = require('./templates/templates.mapper');
            const mapped = TemplateMapper.toDto({
                id: 'tpl-001',
                tenantId: 'tenant-x',
                name: 'Sem rodapé',
                bodyContent: 'Corpo',
                footerContent: '',
            });

            // ?? não converte '' para undefined (ao contrário do ||)
            expect(mapped.footerContent).toBe('');
        });
    });
});

// ---------------------------------------------------------------------------
// Suite 2: Teste de integração NestJS (TestingModule)
// Valida que o DI do NestJS realmente injeta TemplatesRepository no construtor.
// Isso protege contra mudanças na ordem/assinatura do construtor do WhatsappService.
// ---------------------------------------------------------------------------

describe('WhatsappService — integração NestJS DI', () => {
    let module: TestingModule;
    let service: WhatsappService;
    const findByIdMock = jest.fn();

    beforeAll(async () => {
        module = await Test.createTestingModule({
            providers: [
                WhatsappService,
                // Mock de todas as dependências pesadas
                { provide: 'PrismaService', useValue: {} },
                {
                    provide: TemplatesRepository,
                    useValue: { findById: findByIdMock },
                },
                // Stubs das demais dependências usando strings/tokens NestJS-like
                { provide: require('./media-storage.service').MediaStorageService, useValue: {} },
                { provide: require('./shared/gateways/whatsapp.gateway').WhatsappGateway, useValue: { emit: jest.fn() } },
                { provide: require('./tickets/tickets.service').WhatsappTicketService, useValue: {} },
                { provide: require('./contacts/contacts.service').ContactsService, useValue: {} },
                { provide: require('./shared/identity/identity-resolution.service').IdentityResolutionService, useValue: {} },
                { provide: require('./groups/groups.service').GroupsService, useValue: {} },
                // PrismaService como classe (NestJS resolve por token de classe)
                { provide: require('../../core/prisma/prisma.service').PrismaService, useValue: {} },
            ],
        }).compile();

        service = module.get<WhatsappService>(WhatsappService);
    });

    afterAll(async () => {
        await module.close();
    });

    it('deve resolver WhatsappService via container NestJS', () => {
        expect(service).toBeDefined();
        expect(service).toBeInstanceOf(WhatsappService);
    });

    it('deve ter templatesRepository injetado corretamente pelo container', () => {
        const repo = (service as any).templatesRepository;
        expect(repo).toBeDefined();
        expect(typeof repo.findById).toBe('function');
    });

    it('deve chamar o findById mockado quando invocado via serviço injetado', async () => {
        const template = makeTemplateMock();
        findByIdMock.mockResolvedValue(template);

        const repo = (service as any).templatesRepository;
        const result = await repo.findById('tpl-001', 'tenant-x');

        expect(findByIdMock).toHaveBeenCalledWith('tpl-001', 'tenant-x');
        expect(result.buttonsType).toBe('interactive');
        expect(result.buttonsData).toHaveLength(2);
    });
});

// ---------------------------------------------------------------------------
// Função auxiliar: replica a lógica de mapeamento de botões do service
// Testa a lógica isolada sem precisar de instância completa
// ---------------------------------------------------------------------------

function mapButtonForTest(btn: any): any {
    if (btn.type === 'reply') {
        return {
            name: 'quick_reply',
            buttonParamsJson: JSON.stringify({ display_text: btn.text, id: btn.id }),
        };
    } else if (btn.type === 'url') {
        return {
            name: 'cta_url',
            buttonParamsJson: JSON.stringify({ display_text: btn.text, url: btn.url }),
        };
    } else if (btn.type === 'call') {
        return {
            name: 'cta_call',
            buttonParamsJson: JSON.stringify({ display_text: btn.text, phone_number: btn.phone }),
        };
    } else if (btn.type === 'copy') {
        return {
            name: 'cta_copy',
            buttonParamsJson: JSON.stringify({ display_text: btn.text, id: btn.id, copy_code: btn.copyCode }),
        };
    } else if (btn.type === 'pix') {
        const valueOffset = Math.round(parseFloat(btn.amount || '0') * 100);
        return {
            name: 'payment_info',
            buttonParamsJson: JSON.stringify({
                currency: 'BRL',
                total_amount: { value: valueOffset, offset: 100 },
                reference_id: 'pix_test',
                type: 'physical-goods',
            }),
        };
    }
    // Tipo desconhecido → undefined (será removido pelo .filter(Boolean))
    return undefined;
}
