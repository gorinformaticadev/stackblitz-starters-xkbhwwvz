import { Module, Global, forwardRef } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { StringValue } from 'ms';
import { PrismaService } from '@core/prisma/prisma.service';
import { WhatsappGateway } from './gateways/whatsapp.gateway';
import { CrmService } from './services/crm.service';
import { AiService } from './services/ai.service';
import { PermissionGuard } from './guards/permission.guard';
import { AuthModule } from '../../../auth/auth.module';

@Global()
@Module({
    imports: [
        forwardRef(() => AuthModule),
        JwtModule.registerAsync({
            imports: [ConfigModule],
            inject: [ConfigService],
            useFactory: (config: ConfigService) => {
                const expiresIn = config.get<string>('JWT_EXPIRES_IN', '7d');
                return {
                    secret: config.get<string>('JWT_SECRET'),
                    signOptions: {
                        expiresIn: /^\d+$/.test(expiresIn) ? Number(expiresIn) : (expiresIn as StringValue),
                    },
                };
            },
        }),
    ],
    providers: [
        {
            provide: 'PRISMA_CLIENT',
            useExisting: PrismaService,
        },
        WhatsappGateway,
        CrmService,
        AiService,
        PermissionGuard,
    ],
    exports: ['PRISMA_CLIENT', WhatsappGateway, CrmService, AiService, PermissionGuard, JwtModule],
})
export class SharedModule {}
