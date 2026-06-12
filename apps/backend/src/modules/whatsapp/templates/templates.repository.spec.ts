import { Test, TestingModule } from '@nestjs/testing';
import { TemplatesRepository } from './templates.repository';
import { PrismaService } from '@core/prisma/prisma.service';

describe('TemplatesRepository', () => {
    let repository: TemplatesRepository;
    let prismaMock: any;

    beforeEach(async () => {
        prismaMock = {
            mod_pluggor_whatsapp_templates: {
                findMany: jest.fn(),
                findFirst: jest.fn(),
                create: jest.fn(),
                update: jest.fn(),
                delete: jest.fn(),
            },
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                TemplatesRepository,
                { provide: PrismaService, useValue: prismaMock },
            ],
        }).compile();

        repository = module.get<TemplatesRepository>(TemplatesRepository);
    });

    describe('findAll', () => {
        it('should query findMany on prisma with camelCase where filter and order, mapping results', async () => {
            const dbRecords = [
                { id: '1', tenantId: 'tenant-1', name: 't1', bodyContent: 'Olá' }
            ];
            prismaMock.mod_pluggor_whatsapp_templates.findMany.mockResolvedValue(dbRecords);

            const result = await repository.findAll('tenant-1');

            expect(prismaMock.mod_pluggor_whatsapp_templates.findMany).toHaveBeenCalledWith({
                where: { tenantId: 'tenant-1' },
                orderBy: { createdAt: 'desc' }
            });
            expect(result).toHaveLength(1);
            expect(result[0].bodyContent).toBe('Olá');
        });
    });

    describe('findById', () => {
        it('should query findFirst on prisma with camelCase filters, mapping result', async () => {
            const dbRecord = { id: '1', tenantId: 'tenant-1', name: 't1', bodyContent: 'Olá' };
            prismaMock.mod_pluggor_whatsapp_templates.findFirst.mockResolvedValue(dbRecord);

            const result = await repository.findById('1', 'tenant-1');

            expect(prismaMock.mod_pluggor_whatsapp_templates.findFirst).toHaveBeenCalledWith({
                where: { id: '1', tenantId: 'tenant-1' }
            });
            expect(result.id).toBe('1');
        });
    });

    describe('create', () => {
        it('should map incoming camelCase properties to DB mapping and call create', async () => {
            const dto = { name: 't1', bodyContent: 'Olá' };
            const createdRecord = { id: '1', tenantId: 'tenant-1', name: 't1', bodyContent: 'Olá' };
            prismaMock.mod_pluggor_whatsapp_templates.create.mockResolvedValue(createdRecord);

            const result = await repository.create('tenant-1', dto as any);

            expect(prismaMock.mod_pluggor_whatsapp_templates.create).toHaveBeenCalledWith({
                data: {
                    name: 't1',
                    bodyContent: 'Olá',
                    tenantId: 'tenant-1'
                }
            });
            expect(result.bodyContent).toBe('Olá');
        });
    });

    describe('update', () => {
        it('should map update DTO properties and call update', async () => {
            const dto = { bodyContent: 'Olá Editado', footerContent: null };
            const updatedRecord = { id: '1', tenantId: 'tenant-1', name: 't1', bodyContent: 'Olá Editado', footerContent: null };
            prismaMock.mod_pluggor_whatsapp_templates.update.mockResolvedValue(updatedRecord);

            const result = await repository.update('1', 'tenant-1', dto as any);

            expect(prismaMock.mod_pluggor_whatsapp_templates.update).toHaveBeenCalledWith({
                where: { id: '1', tenantId: 'tenant-1' },
                data: {
                    bodyContent: 'Olá Editado',
                    footerContent: null
                }
            });
            expect(result.bodyContent).toBe('Olá Editado');
            expect(result.footerContent).toBeUndefined();
        });
    });

    describe('delete', () => {
        it('should call delete on prisma and map result', async () => {
            const deletedRecord = { id: '1', tenantId: 'tenant-1', name: 't1', bodyContent: 'Olá' };
            prismaMock.mod_pluggor_whatsapp_templates.delete.mockResolvedValue(deletedRecord);

            const result = await repository.delete('1', 'tenant-1');

            expect(prismaMock.mod_pluggor_whatsapp_templates.delete).toHaveBeenCalledWith({
                where: { id: '1', tenantId: 'tenant-1' }
            });
            expect(result.id).toBe('1');
        });
    });
});
