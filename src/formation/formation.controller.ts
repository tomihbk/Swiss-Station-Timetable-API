import { Controller, Get, Query } from '@nestjs/common';
import { CacheMaxAge } from '../common/cache-control.interceptor';
import { FormationQueryDto } from './formation.dto';
import { FormationService } from './formation.service';
import type { Formation } from './formation.types';

@Controller('formation')
export class FormationController {
  constructor(private readonly service: FormationService) {}

  /** Coach order of a train at a stop, sector by sector. 404 when the train is not covered. */
  @Get()
  @CacheMaxAge(60)
  get(@Query() query: FormationQueryDto): Promise<Formation> {
    return this.service.get(query);
  }
}
