import { Controller, Get, Query } from '@nestjs/common';
import { CacheMaxAge } from '../common/cache-control.interceptor';
import { StationboardQueryDto } from './stationboard.dto';
import { StationboardService } from './stationboard.service';
import type { Stationboard } from './stationboard.types';

@Controller('stationboard')
export class StationboardController {
  constructor(private readonly service: StationboardService) {}

  @Get()
  @CacheMaxAge(15)
  get(@Query() query: StationboardQueryDto): Promise<Stationboard> {
    return this.service.get(query);
  }
}
