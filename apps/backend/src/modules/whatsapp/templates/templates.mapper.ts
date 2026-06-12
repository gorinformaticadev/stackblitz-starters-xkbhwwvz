import { Logger } from '@nestjs/common';

export interface TemplateDto {
    id: string;
    tenantId: string;
    name: string;
    category?: string;
    language?: string;
    headerType?: string;
    headerContent?: string;
    bodyContent: string;
    footerContent?: string;
    buttonsType?: string;
    buttonsData?: any[];
    mediaFile?: string;
    isActive?: boolean;
    addedBy?: string;
    createdAt?: Date;
    updatedAt?: Date;
}

export class TemplateMapper {
    private static readonly logger = new Logger('TemplateMapper');

    static toDto(dbRecord: any): TemplateDto {
        if (!dbRecord) return dbRecord;

        const buttonsData = dbRecord.buttonsData;

        return {
            id: dbRecord.id,
            tenantId: dbRecord.tenantId,
            name: dbRecord.name,
            category: dbRecord.category ?? undefined,
            language: dbRecord.language ?? 'pt_BR',
            headerType: dbRecord.headerType ?? 'none',
            headerContent: dbRecord.headerContent ?? undefined,
            bodyContent: dbRecord.bodyContent,
            footerContent: dbRecord.footerContent ?? undefined,
            buttonsType: dbRecord.buttonsType ?? 'none',
            buttonsData: Array.isArray(buttonsData) ? buttonsData : [],
            mediaFile: dbRecord.mediaFile ?? undefined,
            isActive: dbRecord.isActive ?? true,
            addedBy: dbRecord.addedBy ?? undefined,
            createdAt: dbRecord.createdAt,
            updatedAt: dbRecord.updatedAt,
        };
    }

    static toDb(dto: any): any {
        if (!dto) return dto;
        const dbData: any = {};
        if (dto.name !== undefined) dbData.name = dto.name;
        if (dto.category !== undefined) dbData.category = dto.category;
        if (dto.language !== undefined) dbData.language = dto.language;
        if (dto.headerType !== undefined) dbData.headerType = dto.headerType;
        if (dto.headerContent !== undefined) dbData.headerContent = dto.headerContent;
        if (dto.bodyContent !== undefined) dbData.bodyContent = dto.bodyContent;
        if (dto.footerContent !== undefined) dbData.footerContent = dto.footerContent;
        if (dto.buttonsType !== undefined) dbData.buttonsType = dto.buttonsType;
        if (dto.buttonsData !== undefined) dbData.buttonsData = dto.buttonsData;
        if (dto.mediaFile !== undefined) dbData.mediaFile = dto.mediaFile;
        if (dto.isActive !== undefined) dbData.isActive = dto.isActive;
        if (dto.addedBy !== undefined) dbData.addedBy = dto.addedBy;
        return dbData;
    }
}
