import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@core/common/guards/jwt-auth.guard';
import { IdentityGovernanceTelemetryService } from './shared/identity-governance-telemetry.service';
import {
  getIdentityGovernanceFeatureFlags,
  getIdentityGovernanceMode,
} from './shared/identity-governance.runtime';

@Controller('whatsapp/identity-governance')
@UseGuards(JwtAuthGuard)
export class IdentityGovernanceController {
  constructor(private readonly telemetryService: IdentityGovernanceTelemetryService) {}

  @Get('telemetry')
  getTelemetry(@Query('windowMs') windowMs?: string, @Query('limit') limit?: string) {
    return this.telemetryService.getSnapshot(Number(windowMs), Number(limit));
  }

  @Get('data-quality')
  getDataQuality() {
    return this.telemetryService.getDataQualitySnapshot();
  }

  @Get('readiness')
  getReadiness() {
    return this.telemetryService.getReadinessSnapshot();
  }

  @Get('feature-flags')
  getFeatureFlags() {
    return getIdentityGovernanceFeatureFlags();
  }

  @Get('mode')
  getMode() {
    return {
      governanceMode: getIdentityGovernanceMode(),
      featureFlags: getIdentityGovernanceFeatureFlags(),
    };
  }
}
