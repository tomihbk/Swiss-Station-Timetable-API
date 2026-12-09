import { Controller, Get, Query } from '@nestjs/common';
import { CacheMaxAge } from '../common/cache-control.interceptor';
import type { Station } from '../stationboard/stationboard.types';
import { StationSearchQueryDto } from './stations.dto';
import { StationsService } from './stations.service';

@Controller('stations')
export class StationsController {
  constructor(private readonly service: StationsService) {}

  @Get('search')
  @CacheMaxAge(3600)
  search(@Query() query: StationSearchQueryDto): Promise<Station[]> {
    return this.service.search(query);
  }
}
