import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../../core/prisma/prisma.service';

@Injectable()
export class IdentityMappingService {
    private readonly logger = new Logger(IdentityMappingService.name);

    constructor(private readonly prisma: PrismaService) {}

    async observeMapping(lidJid: string, phoneJid: string, confidence: 'high' | 'medium' | 'low', source: string) {
        if (!lidJid.includes('@lid') || !phoneJid.includes('@s.whatsapp.net')) {
            return;
        }

        const phoneNumber = phoneJid.split('@')[0];
        
        try {
            const existing = await (this.prisma as any).identityMapping.findUnique({
                where: { lidJid }
            });

            if (existing) {
                if (existing.phoneJid === phoneJid) {
                    // Confirmed again
                    await (this.prisma as any).identityMapping.update({
                        where: { lidJid },
                        data: {
                            timesConfirmed: { increment: 1 },
                            lastSeenAt: new Date(),
                            confidence: confidence === 'high' ? 'high' : existing.confidence
                        }
                    });
                } else {
                    // Conflicted!
                    this.logger.warn(`[Identity Governance] Flip-flop detected for ${lidJid}. Old: ${existing.phoneJid}, New: ${phoneJid}`);
                    await (this.prisma as any).identityMapping.update({
                        where: { lidJid },
                        data: {
                            timesConflicted: { increment: 1 },
                            status: 'conflicted',
                            confidence: 'low',
                            mappingVersion: { increment: 1 }
                        }
                    });

                    await (this.prisma as any).identityMappingHistory.create({
                        data: {
                            lidJid,
                            phoneJid,
                            confidence: 'low',
                            status: 'conflicted',
                            source,
                            mappingVersion: existing.mappingVersion + 1,
                            changeReason: `Flip-flop from ${existing.phoneJid}`
                        }
                    });
                }
            } else {
                // New mapping
                await (this.prisma as any).identityMapping.create({
                    data: {
                        lidJid,
                        phoneJid,
                        phoneNumber,
                        confidence,
                        status: confidence === 'high' ? 'trusted' : 'ambiguous',
                        source,
                        timesConfirmed: 1,
                        timesConflicted: 0
                    }
                });

                await (this.prisma as any).identityMappingHistory.create({
                    data: {
                        lidJid,
                        phoneJid,
                        confidence,
                        status: confidence === 'high' ? 'trusted' : 'ambiguous',
                        source,
                        mappingVersion: 1,
                        changeReason: 'Initial Discovery'
                    }
                });
            }
        } catch (err) {
            this.logger.error(`Error observing identity mapping for ${lidJid}`, err);
        }
    }
}
