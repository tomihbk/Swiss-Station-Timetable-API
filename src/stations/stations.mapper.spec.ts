import { locationFixture } from '../../test/ojp-fixtures';
import { mapStationSearch } from './stations.mapper';

describe('station search mapper', () => {
  it('maps stop places with SLOIDs, coordinates and modes', async () => {
    const stations = mapStationSearch(await locationFixture('lir-lausa'));
    expect(stations[0]).toEqual({
      id: 'ch:1:sloid:1120',
      name: 'Lausanne',
      coordinates: { latitude: 46.51679, longitude: 6.62909 },
      modes: ['rail'],
    });
    expect(new Set(stations.map((s) => s.id)).size).toBe(stations.length);
  });

  it('handles umlauts', async () => {
    const stations = mapStationSearch(await locationFixture('lir-zurich'));
    expect(stations.some((s) => s.name === 'Zürich Stadelhofen')).toBe(true);
  });
});
