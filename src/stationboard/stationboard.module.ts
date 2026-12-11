import { Module } from '@nestjs/common';
import { FormationModule } from '../formation/formation.module';
import { StationsModule } from '../stations/stations.module';
import { StationboardController } from './stationboard.controller';
import { StationboardService } from './stationboard.service';

@Module({
  imports: [StationsModule, FormationModule],
  controllers: [StationboardController],
  providers: [StationboardService],
})
export class StationboardModule {}
