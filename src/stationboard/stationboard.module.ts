import { Module } from '@nestjs/common';
import { StationsModule } from '../stations/stations.module';
import { StationboardController } from './stationboard.controller';
import { StationboardService } from './stationboard.service';

@Module({
  imports: [StationsModule],
  controllers: [StationboardController],
  providers: [StationboardService],
})
export class StationboardModule {}
