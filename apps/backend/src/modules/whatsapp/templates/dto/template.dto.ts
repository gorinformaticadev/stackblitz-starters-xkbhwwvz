import { IsString, IsNotEmpty, IsOptional, IsBoolean, IsArray, IsEnum } from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';

export class CreateTemplateDto {
    @IsString()
    @IsNotEmpty({ message: 'O nome do template é obrigatório' })
    name: string;

    @IsString()
    @IsOptional()
    category?: string;

    @IsString()
    @IsOptional()
    language?: string;

    @IsString()
    @IsOptional()
    headerType?: string;

    @IsString()
    @IsOptional()
    headerContent?: string;

    @IsString()
    @IsNotEmpty({ message: 'O corpo do template é obrigatório' })
    bodyContent: string;

    @IsString()
    @IsOptional()
    footerContent?: string;

    @IsString()
    @IsOptional()
    buttonsType?: string;

    @IsArray()
    @IsOptional()
    buttonsData?: any[];

    @IsString()
    @IsOptional()
    mediaFile?: string;

    @IsBoolean()
    @IsOptional()
    isActive?: boolean;
}

export class UpdateTemplateDto extends PartialType(CreateTemplateDto) {}

