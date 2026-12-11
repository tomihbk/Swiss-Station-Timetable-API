import { stopEventFixture } from '../../test/ojp-fixtures';
import { delayMinutes, didokToSloid, mapStationboard, platformChanged, problemOf, text } from './stationboard.mapper';

describe('stationboard mapper (real OJP 2.0 fixtures)', () => {
  it('maps a departure board (Bern)', async () => {
    const board = mapStationboard(await stopEventFixture('ser-bern-departures'), 'departure', '8507000');

    expect(board.station).toMatchObject({ id: 'ch:1:sloid:7000', name: 'Bern' });
    expect(board.station.coordinates?.latitude).toBeCloseTo(46.949, 2);
    expect(board.station.coordinates?.longitude).toBeCloseTo(7.439, 2);
    expect(board.events).toHaveLength(30);

    for (const e of board.events) {
      expect(e.stop.name).toBe('Bern');
      expect(e.stop.time.planned).toMatch(/Z$/);
      expect(e.line.mode).toBe('rail');
      expect(e.line.name).not.toBe('–');
      expect(e.destination?.name).toBeTruthy();
      // platforms must be strings even though the XML parser makes numbers of them
      if (e.stop.platform.planned !== undefined) expect(typeof e.stop.platform.planned).toBe('string');
    }
    // sorted by planned departure
    const times = board.events.map((e) => Date.parse(e.stop.time.planned!));
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it('maps the first S7 departure including its terminus', async () => {
    const board = mapStationboard(await stopEventFixture('ser-bern-departures'), 'departure', '8507000');
    const s7 = board.events.find((e) => e.line.name === 'S7')!;
    expect(s7.line).toMatchObject({
      mode: 'rail',
      subMode: 'local',
      category: 'S-Bahn',
      categoryShort: 'S',
      trainNumber: '7195',
      operator: '88',
    });
    expect(s7.origin?.name).toBe('Bern'); // journey starts in Bern
    expect(s7.destination?.name).toBe('Worb Dorf');
    expect(s7.notices).toContain('Low-floor access');
  });

  it('exposes disruption messages and links them to events', async () => {
    const board = mapStationboard(await stopEventFixture('ser-bern-departures'), 'departure', '8507000');
    expect(board.situations).toHaveLength(1);
    const [situation] = board.situations;
    expect(situation).toMatchObject({
      summary: 'Limited train service between Bern and Burgdorf.',
      reason: 'This is due to construction work.',
      cause: 'constructionWork',
      planned: true,
    });
    expect(situation.description).toEqual(['Lines IR17, S1, S2, S4, S44 are affected.']);
    expect(board.events.some((e) => e.situationIds.includes(situation.id))).toBe(true);
  });

  it('maps an arrival board with delays, platform changes and skipped stops (Zürich HB)', async () => {
    const board = mapStationboard(await stopEventFixture('ser-zurich-hb-arrivals'), 'arrival', 'ch:1:sloid:3000');
    expect(board.type).toBe('arrival');
    expect(board.station).toMatchObject({ id: 'ch:1:sloid:3000', name: 'Zürich HB' });

    const late = board.events.find((e) => e.stop.platform.planned === '31' && e.stop.platform.estimated === '10')!;
    expect(late.stop.platform.changed).toBe(true);
    expect(late.stop.delayMinutes).toBe(58); // 17:28 -> 18:25:42, arrivals round up
    expect(late.deviation).toBe(true);
    expect(late.origin?.time.planned).toBeDefined();

    // the EC that leaves out Zürich Flughafen
    expect(board.events.filter((e) => e.skippedStops.length).map((e) => e.skippedStops)).toEqual([['Zürich Flughafen']]);

    // every arrival has an origin (first previous call)
    expect(board.events.every((e) => e.origin?.name)).toBe(true);
  });

  it('maps bus and tram boards (Genève Cornavin)', async () => {
    const board = mapStationboard(await stopEventFixture('ser-geneve-cornavin-departures'), 'departure', '8587057');
    expect(board.station.id).toBe('ch:1:sloid:87057');
    expect(board.station.name).toMatch(/Cornavin/);
    const modes = new Set(board.events.map((e) => e.line.mode));
    expect(modes).toEqual(new Set(['bus', 'tram']));
    // detoured lines skip stops without being flagged as deviating
    const detoured = board.events.find((e) => e.line.name === '5' && e.skippedStops.length)!;
    expect(detoured.deviation).toBe(false);
    expect(detoured.skippedStops).toEqual(['Genève, Vidollet', 'Genève, Vermont', 'Genève, Varembé', 'Genève, Nations']);
    expect(board.situations).toEqual([]);
  });

  it('reports STOPEVENT_NOEVENTFOUND as an empty board', async () => {
    const delivery = await stopEventFixture('ser-unknown-stop');
    expect(problemOf(delivery)).toBe('STOPEVENT_NOEVENTFOUND');
    const board = mapStationboard(delivery, 'departure', 'ch:1:sloid:999999999');
    expect(board.events).toEqual([]);
    expect(board.station.id).toBe('ch:1:sloid:999999999');
  });
});

describe('didokToSloid', () => {
  it('converts DIDOK numbers to SLOIDs', () => {
    expect(didokToSloid('8507000')).toBe('ch:1:sloid:7000');
    expect(didokToSloid('8587057')).toBe('ch:1:sloid:87057');
    expect(didokToSloid('ch:1:sloid:7000')).toBe('ch:1:sloid:7000');
  });
});

describe('platformChanged', () => {
  it.each([
    ['31', '10', true],
    ['31', '31', false],
    ['41/42', '41', false], // refinement within a planned pair
    ['41/42', '43', true],
    ['7', undefined, false],
    [undefined, '3', false], // no plan to compare with
  ])('%s -> %s = %s', (planned, estimated, expected) => {
    expect(platformChanged(planned, estimated)).toBe(expected);
  });
});

describe('delayMinutes', () => {
  it('rounds departures down and arrivals up (cookbook rule)', () => {
    expect(delayMinutes('2026-12-09T10:00:00Z', '2026-12-09T10:02:30Z', 'departure')).toBe(2);
    expect(delayMinutes('2026-12-09T10:00:00Z', '2026-12-09T10:02:30Z', 'arrival')).toBe(3);
  });
  it('is 0 without realtime data', () => {
    expect(delayMinutes('2026-12-09T10:00:00Z', undefined, 'departure')).toBe(0);
  });
});

describe('text', () => {
  it('normalises the shapes produced by the XML parser', () => {
    expect(text({ text: 24 })).toBe('24');
    expect(text({ text: ' secondClass ' })).toBe('secondClass');
    expect(text(['a', 'b'])).toBe('a');
    expect(text(undefined)).toBeUndefined();
    expect(text({ text: '' })).toBeUndefined();
  });
});
