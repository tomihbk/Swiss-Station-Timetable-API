import { Injectable, Logger } from '@nestjs/common';
import type { Language } from 'ojp-sdk';
import { boundingBox, distanceMeters } from '../common/geo';
import { TtlCache } from '../common/ttl-cache';
import { OjpClient } from '../ojp/ojp.client';
import type { NearbyStation, Station } from '../stationboard/stationboard.types';
import type { NearbyStationsQueryDto, StationSearchQueryDto } from './stations.dto';
import { mapStationSearch } from './stations.mapper';

/** Stop names barely change: cache searches for 12 h. */
const SEARCH_TTL_MS = 12 * 60 * 60 * 1000;
/** Ask OJP for more stops than needed: the box's corners reach past the radius and results come unordered. */
const NEARBY_CANDIDATES = 40;

@Injectable()
export class StationsService {
  private readonly logger = new Logger(StationsService.name);
  private readonly cache = new TtlCache<Station[]>(SEARCH_TTL_MS, 5000);
  private readonly nearbyCache = new TtlCache<Station[]>(SEARCH_TTL_MS, 2000);
  private readonly byRef = new TtlCache<Station | undefined>(SEARCH_TTL_MS, 5000);

  constructor(private readonly ojp: OjpClient) {}

  search({ q, limit, lang }: StationSearchQueryDto): Promise<Station[]> {
    const normalized = q.toLowerCase().replace(/\s+/g, ' ');
    return this.cache.getOrLoad(`${lang}|${limit}|${normalized}`, async () => mapStationSearch(await this.ojp.searchStops(q, limit, lang)));
  }

  /** Stops within `radius` metres of a point, closest first. */
  async nearby({ lat, lon, radius, limit, lang }: NearbyStationsQueryDto): Promise<NearbyStation[]> {
    const center = { latitude: lat, longitude: lon };
    // ~100 m grid so people standing close together share one upstream request
    const key = [lang, radius, lat.toFixed(3), lon.toFixed(3)].join('|');
    const box = boundingBox({ latitude: Number(lat.toFixed(3)), longitude: Number(lon.toFixed(3)) }, radius + 100);
    const candidates = await this.nearbyCache.getOrLoad(key, async () =>
      mapStationSearch(await this.ojp.stopsInBox(box, NEARBY_CANDIDATES, lang)),
    );
    return candidates
      .filter((s): s is Station & Pick<NearbyStation, 'coordinates'> => !!s.coordinates)
      .map((s) => ({ ...s, distance: Math.round(distanceMeters(center, s.coordinates)) }))
      .filter((s) => s.distance <= radius)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, limit);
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
