import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/main';
import { OjpClient } from '../src/ojp/ojp.client';
import { locationFixture, stopEventFixture } from './ojp-fixtures';

describe('API (e2e, OJP mocked with captured responses)', () => {
  let app: NestExpressApplication;
  const ojp = { stopEvents: jest.fn(), searchStops: jest.fn(), lookupStop: jest.fn(), stopsInBox: jest.fn() };

  beforeAll(async () => {
    process.env.OPEN_TRANSPORT_DATA_API_TOKEN = 'e'.repeat(120);
    process.env.NODE_ENV = 'test';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(OjpClient)
      .useValue(ojp)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app, app.get(ConfigService));
    await app.init();
  });

  afterAll(() => app.close());
  beforeEach(() => {
    jest.clearAllMocks();
    ojp.lookupStop.mockRejectedValue(new Error('lookup unavailable')); // board must still work
  });

  it('GET /v1/health', async () => {
    const res = await request(app.getHttpServer()).get('/v1/health').expect(200);
    expect(res.body.status).toBe('ok');
  });

  it('GET /v1/stationboard returns a mapped board', async () => {
    ojp.stopEvents.mockResolvedValue(await stopEventFixture('ser-bern-departures'));
    const res = await request(app.getHttpServer()).get('/v1/stationboard?stop=8507000&limit=30&time=2026-12-09T19:24&lang=EN').expect(200);
    expect(res.body.station.name).toBe('Bern');
    expect(res.body.events).toHaveLength(30);
    expect(res.headers['cache-control']).toBe('public, max-age=15');
    expect(ojp.stopEvents).toHaveBeenCalledWith({
      stopRef: '8507000',
      type: 'departure',
      limit: 30,
      at: new Date('2026-12-09T18:24:00Z'),
      language: 'en',
    });
  });

  it('uses the canonical stop centroid from the location lookup', async () => {
    ojp.stopEvents.mockResolvedValue(await stopEventFixture('ser-zurich-hb-arrivals'));
    ojp.lookupStop.mockResolvedValue(await locationFixture('lir-lausa')); // any LIR response: first place wins
    const res = await request(app.getHttpServer()).get('/v1/stationboard?stop=ch:1:sloid:3000&type=arrival').expect(200);
    expect(res.body.station.name).toBe('Zürich HB');
    expect(res.body.station.coordinates).toEqual({ latitude: 46.51679, longitude: 6.62909 });
  });

  it('caches identical board requests', async () => {
    ojp.stopEvents.mockResolvedValue(await stopEventFixture('ser-geneve-cornavin-departures'));
    await request(app.getHttpServer()).get('/v1/stationboard?stop=8587057').expect(200);
    await request(app.getHttpServer()).get('/v1/stationboard?stop=8587057').expect(200);
    expect(ojp.stopEvents).toHaveBeenCalledTimes(1);
  });

  it('returns an empty board when OJP finds no events', async () => {
    ojp.stopEvents.mockResolvedValue(await stopEventFixture('ser-unknown-stop'));
    const res = await request(app.getHttpServer()).get('/v1/stationboard?stop=ch:1:sloid:999999999').expect(200);
    expect(res.body.events).toEqual([]);
  });

  it.each([
    ['missing stop', '/v1/stationboard'],
    ['bad stop', '/v1/stationboard?stop=<script>'],
    ['bad type', '/v1/stationboard?stop=8507000&type=both'],
    ['limit too high', '/v1/stationboard?stop=8507000&limit=500'],
    ['bad time', '/v1/stationboard?stop=8507000&time=tomorrow'],
    ['unknown param', '/v1/stationboard?stop=8507000&foo=1'],
    ['short search', '/v1/stations/search?q=a'],
    ['nearby outside Switzerland', '/v1/stations/nearby?lat=52.52&lon=13.40'],
    ['nearby without position', '/v1/stations/nearby'],
  ])('400 on %s', async (_, url) => {
    await request(app.getHttpServer()).get(url).expect(400);
    expect(ojp.stopEvents).not.toHaveBeenCalled();
  });

  it('propagates upstream failures as 5xx without caching them', async () => {
    ojp.stopEvents.mockRejectedValueOnce(new ServiceUnavailableException());
    const failed = await request(app.getHttpServer()).get('/v1/stationboard?stop=8501120').expect(503);
    expect(failed.headers['cache-control']).toBeUndefined();
    ojp.stopEvents.mockResolvedValueOnce(await stopEventFixture('ser-lausanne-flon-departures'));
    await request(app.getHttpServer()).get('/v1/stationboard?stop=8501120').expect(200);
  });

  it('GET /v1/stations/search', async () => {
    ojp.searchStops.mockResolvedValue(await locationFixture('lir-lausa'));
    const res = await request(app.getHttpServer()).get('/v1/stations/search?q=Lausa').expect(200);
    expect(res.body[0]).toMatchObject({ id: 'ch:1:sloid:1120', name: 'Lausanne' });
    expect(ojp.searchStops).toHaveBeenCalledWith('Lausa', 10, 'en');
  });

  it('GET /v1/stations/nearby sorts by distance and drops stops past the radius', async () => {
    ojp.stopsInBox.mockResolvedValue(await locationFixture('lir-lausa'));
    // Lausanne station; the other "Lausa..." results are kilometres away
    const res = await request(app.getHttpServer()).get('/v1/stations/nearby?lat=46.5168&lon=6.6291&radius=500').expect(200);
    expect(res.body[0]).toMatchObject({ id: 'ch:1:sloid:1120', name: 'Lausanne' });
    expect(res.body[0].distance).toBeLessThan(10);
    for (const s of res.body) expect(s.distance).toBeLessThanOrEqual(500);
    expect(res.headers['cache-control']).toBe('public, max-age=600');
    const [box] = ojp.stopsInBox.mock.calls[0] as [number[]];
    expect(box[0]).toBeLessThan(6.6291);
    expect(box[3]).toBeGreaterThan(46.5168);
  });
});
