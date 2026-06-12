import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@core/prisma/prisma.service';

@Injectable()
export class WhatsappTicketMessageService {
    private readonly logger = new Logger(WhatsappTicketMessageService.name);

    constructor(
        private readonly prisma: PrismaService,
    ) {}

    // Scaffolded for Fase 2
}
