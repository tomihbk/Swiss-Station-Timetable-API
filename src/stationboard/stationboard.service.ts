import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { swissWallTimeToDate } from '../common/swiss-time';
import { TtlCache } from '../common/ttl-cache';
import { FormationService } from '../formation/formation.service';
import { OjpClient } from '../ojp/ojp.client';
import { StationsService } from '../stations/stations.service';
import type { StationboardQueryDto } from './stationboard.dto';
import { mapStationboard, problemOf } from './stationboard.mapper';
import type { Stationboard } from './stationboard.types';

/** Live boards change every few seconds at most; a short TTL protects the OJP quota (50 req/min free tier). */
const LIVE_TTL_MS = 20_000;

@Injectable()
export class StationboardService {
  private readonly cache = new TtlCache<Stationboard>(LIVE_TTL_MS, 300);

  constructor(
    private readonly ojp: OjpClient,
    private readonly stations: StationsService,
    private readonly formations: FormationService,
  ) {}

  get(query: StationboardQueryDto): Promise<Stationboard> {
    const at = query.time ? swissWallTimeToDate(query.time) : new Date();
    if (!at) throw new BadRequestException('Invalid time');
    // Live requests share a cache key per stop; explicit times are cached by their own key.
    const key = [query.stop, query.type, query.limit, query.lang, query.time ?? 'now'].join('|');
    return this.cache.getOrLoad(key, () => this.load(query, at));
  }

  private async load(query: StationboardQueryDto, at: Date): Promise<Stationboard> {
    // The StopEvent context places the stop at its first platform's coordinates; LIR has the real centroid.
    const [delivery, canonical] = await Promise.all([
      this.ojp.stopEvents({ stopRef: query.stop, type: query.type, limit: query.limit, at, language: query.lang }),
      this.stations.lookup(query.stop, query.lang),
    ]);
    const problem = problemOf(delivery);
    if (problem && problem !== 'STOPEVENT_NOEVENTFOUND') {
      throw new NotFoundException(`No timetable for stop ${query.stop} (${problem})`);
    }
    const board = mapStationboard(delivery, query.type, query.stop);
    if (canonical?.coordinates) board.station = { ...board.station, coordinates: canonical.coordinates };
    for (const e of board.events) {
      if (e.line.mode === 'rail' && e.line.trainNumber && this.formations.covers(e.line.operator)) e.coachOrder = true;
    }
    return board;
  }
}
