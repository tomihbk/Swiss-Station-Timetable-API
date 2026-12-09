import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { SDK_VERSION } from 'ojp-sdk';

@Controller('health')
@SkipThrottle()
export class HealthController {
  @Get()
  health() {
    return { status: 'ok', uptime: Math.round(process.uptime()), ojpSdk: SDK_VERSION };
  }
}
