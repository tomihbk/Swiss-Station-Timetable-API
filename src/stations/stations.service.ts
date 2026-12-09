import { Injectable, Logger } from '@nestjs/common';
import type { Language } from 'ojp-sdk';
import { TtlCache } from '../common/ttl-cache';
import { OjpClient } from '../ojp/ojp.client';
import type { Station } from '../stationboard/stationboard.types';
import type { StationSearchQueryDto } from './stations.dto';
import { mapStationSearch } from './stations.mapper';

/** Stop names barely change: cache searches for 12 h. */
const SEARCH_TTL_MS = 12 * 60 * 60 * 1000;

@Injectable()
export class StationsService {
  private readonly logger = new Logger(StationsService.name);
  private readonly cache = new TtlCache<Station[]>(SEARCH_TTL_MS, 5000);
  private readonly byRef = new TtlCache<Station | undefined>(SEARCH_TTL_MS, 5000);

  constructor(private readonly ojp: OjpClient) {}

  search({ q, limit, lang }: StationSearchQueryDto): Promise<Station[]> {
    const normalized = q.toLowerCase().replace(/\s+/g, ' ');
    return this.cache.getOrLoad(`${lang}|${limit}|${normalized}`, async () => mapStationSearch(await this.ojp.searchStops(q, limit, lang)));
  }

  /** Canonical stop (name + centroid) for a DIDOK number or SLOID; undefined if unknown or OJP fails. */
  lookup(ref: string, lang: Language): Promise<Station | undefined> {
    return this.byRef
      .getOrLoad(`${lang}|${ref}`, async () => mapStationSearch(await this.ojp.lookupStop(ref, lang))[0])
      .catch((err: Error) => {
        this.logger.warn(`Stop lookup for ${ref} failed: ${err.message}`);
        return undefined;
      });
  }
}
