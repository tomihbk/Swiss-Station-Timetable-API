import { boundingBox, distanceMeters } from './geo';

describe('geo', () => {
  const bern = { latitude: 46.94883, longitude: 7.43913 };
  const zurich = { latitude: 47.37818, longitude: 8.54021 };

  it('measures distances', () => {
    expect(distanceMeters(bern, bern)).toBe(0);
    expect(distanceMeters(bern, zurich) / 1000).toBeCloseTo(95.5, 0);
  });

  it('builds a box whose edges are the radius away from the centre', () => {
    const [minLon, minLat, maxLon, maxLat] = boundingBox(bern, 1000);
    expect(distanceMeters(bern, { latitude: maxLat, longitude: bern.longitude })).toBeCloseTo(1000, -1);
    expect(distanceMeters(bern, { latitude: bern.latitude, longitude: minLon })).toBeCloseTo(1000, -1);
    expect(minLat).toBeLessThan(bern.latitude);
    expect(maxLon).toBeGreaterThan(bern.longitude);
  });
});
