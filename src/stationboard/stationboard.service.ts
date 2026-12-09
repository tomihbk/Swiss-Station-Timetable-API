import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { swissWallTimeToDate } from '../common/swiss-time';
import { TtlCache } from '../common/ttl-cache';
import { OjpClient } from '../ojp/ojp.client';
import type { StationboardQueryDto } from './stationboard.dto';
import { mapStationboard, problemOf } from './stationboard.mapper';
import type { Stationboard } from './stationboard.types';

/** Live boards change every few seconds at most; a short TTL protects the OJP quota (50 req/min free tier). */
const LIVE_TTL_MS = 20_000;

@Injectable()
export class StationboardService {
  private readonly cache = new TtlCache<Stationboard>(LIVE_TTL_MS, 300);

  constructor(private readonly ojp: OjpClient) {}

  get(query: StationboardQueryDto): Promise<Stationboard> {
    const at = query.time ? swissWallTimeToDate(query.time) : new Date();
    if (!at) throw new BadRequestException('Invalid time');
    // Live requests share a cache key per stop; explicit times are cached by their own key.
    const key = [query.stop, query.type, query.limit, query.lang, query.time ?? 'now'].join('|');
    return this.cache.getOrLoad(key, () => this.load(query, at));
  }

  private async load(query: StationboardQueryDto, at: Date): Promise<Stationboard> {
    const delivery = await this.ojp.stopEvents({ stopRef: query.stop, type: query.type, limit: query.limit, at, language: query.lang });
    const problem = problemOf(delivery);
    if (problem && problem !== 'STOPEVENT_NOEVENTFOUND') {
      throw new NotFoundException(`No timetable for stop ${query.stop} (${problem})`);
    }
    return mapStationboard(delivery, query.type, query.stop);
  }
}
