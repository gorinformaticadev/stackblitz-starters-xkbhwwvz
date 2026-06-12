import { Controller, Get, Param, Query, Put, Body, UseGuards, Post, Delete } from '@nestjs/common';
import { ContactsService } from './contacts.service';
import { TenantId } from '../shared/decorators/tenant-id.decorator';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('whatsapp/contacts')
export class ContactsController {
    constructor(private readonly contactsService: ContactsService) {}

    @Post()
    async createContact(
        @TenantId() tenantId: string,
        @Body() body: { phone: string; nome_personalizado?: string | null }
    ) {
        return this.contactsService.createContact(tenantId, body.phone, body.nome_personalizado ?? null);
    }

    @Post('from-vcard')
    async upsertContactFromVCard(
        @TenantId() tenantId: string,
        @Body() body: { vcard: string }
    ) {
        return this.contactsService.upsertContactFromVCard(tenantId, body.vcard);
    }

    @Get()
    async findAll(
        @TenantId() tenantId: string,
        @Query() query: any
    ) {
        return this.contactsService.findAll(tenantId, query);
    }

    @Get(':id')
    async findOne(
        @Param('id') id: string,
        @TenantId() tenantId: string
    ) {
        return this.contactsService.findOne(id, tenantId);
    }

    @Put(':id/name')
    async updateManualName(
        @Param('id') id: string,
        @TenantId() tenantId: string,
        @Body() body: { nome_personalizado?: string | null }
    ) {
        return this.contactsService.updateManualName(id, tenantId, body.nome_personalizado ?? null);
    }

    @Delete(':id')
    async deleteContact(
        @Param('id') id: string,
        @TenantId() tenantId: string
    ) {
        return this.contactsService.deleteContact(id, tenantId);
    }

    @Post('migrate')
    async migrateExistingContacts(
        @TenantId() tenantId: string
    ) {
        try {
            const result = await this.contactsService.migrateExistingContacts(tenantId);
            return result;
        } catch (error) {
            throw error;
        }
    }
}
