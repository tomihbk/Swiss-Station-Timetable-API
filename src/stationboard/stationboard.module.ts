import { Module } from '@nestjs/common';
import { StationboardController } from './stationboard.controller';
import { StationboardService } from './stationboard.service';

@Module({
  controllers: [StationboardController],
  providers: [StationboardService],
})
export class StationboardModule {}
