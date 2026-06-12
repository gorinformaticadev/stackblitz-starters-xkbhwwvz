import { TemplateMapper } from './templates.mapper';

describe('TemplateMapper', () => {
    describe('toDto', () => {
        it('should correctly map dbRecord to DTO with camelCase properties', () => {
            const dbRecord = {
                id: '1',
                tenantId: 'tenant-123',
                name: 'saudacao',
                category: 'Geral',
                language: 'pt_BR',
                headerType: 'text',
                headerContent: 'Cabeçalho',
                bodyContent: 'Olá',
                footerContent: 'Rodapé',
                buttonsType: 'interactive',
                buttonsData: [{ type: 'reply', text: 'Sim', id: 'btn-yes' }],
                mediaFile: 'file.png',
                isActive: true,
                addedBy: 'user-1',
                createdAt: new Date('2026-06-05T12:00:00Z'),
                updatedAt: new Date('2026-06-05T12:30:00Z'),
            };

            const dto = TemplateMapper.toDto(dbRecord);

            expect(dto).toEqual({
                id: '1',
                tenantId: 'tenant-123',
                name: 'saudacao',
                category: 'Geral',
                language: 'pt_BR',
                headerType: 'text',
                headerContent: 'Cabeçalho',
                bodyContent: 'Olá',
                footerContent: 'Rodapé',
                buttonsType: 'interactive',
                buttonsData: [{ type: 'reply', text: 'Sim', id: 'btn-yes' }],
                mediaFile: 'file.png',
                isActive: true,
                addedBy: 'user-1',
                createdAt: new Date('2026-06-05T12:00:00Z'),
                updatedAt: new Date('2026-06-05T12:30:00Z'),
            });
        });

        it('should fall back to default values when fields are nullish', () => {
            const dbRecord = {
                id: '1',
                tenantId: 'tenant-123',
                name: 'saudacao',
                bodyContent: 'Olá',
            };

            const dto = TemplateMapper.toDto(dbRecord);

            expect(dto.language).toBe('pt_BR');
            expect(dto.headerType).toBe('none');
            expect(dto.buttonsType).toBe('none');
            expect(dto.buttonsData).toEqual([]);
            expect(dto.isActive).toBe(true);
            expect(dto.footerContent).toBeUndefined();
        });

        it('should preserve empty string for optional fields (?? nullish coalescing check)', () => {
            const dbRecord = {
                id: '1',
                tenantId: 'tenant-123',
                name: 'saudacao',
                bodyContent: 'Olá',
                footerContent: '',
            };

            const dto = TemplateMapper.toDto(dbRecord);

            expect(dto.footerContent).toBe('');
        });
    });

    describe('toDb', () => {
        it('should map DTO properties directly to Prisma input layout', () => {
            const dto = {
                name: 'saudacao',
                category: 'Geral',
                language: 'pt_BR',
                headerType: 'text',
                headerContent: 'Cabeçalho',
                bodyContent: 'Olá',
                footerContent: 'Rodapé',
                buttonsType: 'interactive',
                buttonsData: [{ type: 'reply', text: 'Sim', id: 'btn-yes' }],
                mediaFile: 'file.png',
                isActive: true,
                addedBy: 'user-1',
            };

            const dbData = TemplateMapper.toDb(dto);

            expect(dbData).toEqual({
                name: 'saudacao',
                category: 'Geral',
                language: 'pt_BR',
                headerType: 'text',
                headerContent: 'Cabeçalho',
                bodyContent: 'Olá',
                footerContent: 'Rodapé',
                buttonsType: 'interactive',
                buttonsData: [{ type: 'reply', text: 'Sim', id: 'btn-yes' }],
                mediaFile: 'file.png',
                isActive: true,
                addedBy: 'user-1',
            });
        });

        it('should keep null values to allow clearing fields in the database', () => {
            const dto = {
                footerContent: null,
                buttonsData: null,
            };

            const dbData = TemplateMapper.toDb(dto);

            expect(dbData.footerContent).toBeNull();
            expect(dbData.buttonsData).toBeNull();
        });

        it('should ignore undefined fields', () => {
            const dto = {
                name: 'saudacao',
                footerContent: undefined,
            };

            const dbData = TemplateMapper.toDb(dto);

            expect(dbData.name).toBe('saudacao');
            expect(dbData).not.toHaveProperty('footerContent');
        });
    });
});
