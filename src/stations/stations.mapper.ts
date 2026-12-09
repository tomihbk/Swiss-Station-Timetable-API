import type { LocationInformationDeliverySchema } from 'ojp-shared-types';
import { mapPlace, text } from '../stationboard/stationboard.mapper';
import type { Station } from '../stationboard/stationboard.types';

const asArray = <T>(v: T | T[] | undefined | null): T[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

export function mapStationSearch(delivery: LocationInformationDeliverySchema): Station[] {
  const seen = new Set<string>();
  const stations: Station[] = [];
  for (const result of asArray(delivery.placeResult)) {
    const station = mapPlace(result.place);
    if (!station || seen.has(station.id)) continue;
    seen.add(station.id);
    const modes = [
      ...new Set(
        asArray(result.place.mode)
          .map((m) => text(m.ptMode as never))
          .filter((m): m is string => !!m),
      ),
    ];
    stations.push({ ...station, modes: modes.length ? modes : undefined });
  }
  return stations;
}
