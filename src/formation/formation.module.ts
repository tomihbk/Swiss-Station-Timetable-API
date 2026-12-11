import { Module } from '@nestjs/common';
import { FormationClient } from './formation.client';
import { FormationController } from './formation.controller';
import { FormationService } from './formation.service';

@Module({
  controllers: [FormationController],
  providers: [FormationClient, FormationService],
  exports: [FormationService],
})
export class FormationModule {}
