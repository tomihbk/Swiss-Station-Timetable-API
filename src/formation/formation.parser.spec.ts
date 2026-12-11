import { parseFormationShortString } from './formation.parser';

describe('formation short string parser', () => {
  it('parses an IC with sectors, coach numbers, offers and gaps', () => {
    // IC8 829 at Bern, 2026-12-11
    const { sectors, vehicles } = parseFormationShortString(
      '@A,F,F,F@B,[(LK,1:1#BHP;BZ;NF@C,1:2#NF,1:3#NF@D,W2:4#NF,2:5#NF@E,2:6#NF,2:7#NF@F,FA):9#VH;NF,(2:18#BHP;VH@G,2:19#VH,1:20,LK)]@H,F,F',
    );
    expect(sectors).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
    expect(vehicles.map((v) => v.kind)).toEqual([
      'gap',
      'gap',
      'gap',
      'locomotive',
      'coach',
      'coach',
      'coach',
      'restaurant',
      'coach',
      'coach',
      'coach',
      'coach',
      'coach',
      'coach',
      'coach',
      'locomotive',
      'gap',
      'gap',
    ]);
    expect(vehicles[2].sectors).toEqual(['A', 'B']);
    const first = vehicles[4];
    expect(first).toMatchObject({ number: 1, classes: [1], sectors: ['B', 'C'], offers: ['wheelchair', 'business', 'lowFloor'] });
    expect(vehicles[7]).toMatchObject({ kind: 'restaurant', number: 4, classes: [2], sectors: ['D'] });
    const family = vehicles.find((v) => v.number === 9)!;
    expect(family).toMatchObject({ classes: [2], noPassageAfter: true, sectors: ['F'] });
    expect(family.offers).toEqual(expect.arrayContaining(['family', 'bike', 'lowFloor']));
    expect(vehicles.find((v) => v.number === 18)).toMatchObject({ noPassageBefore: true, sectors: ['F', 'G'] });
    expect(vehicles[15]).toMatchObject({ kind: 'locomotive', sectors: ['G', 'H'] });
  });

  it('reads status flags and mixed-class coaches', () => {
    const { vehicles } = parseFormationShortString('[-1:11,>2:12#VH,=12:13,%WR:14,X]');
    expect(vehicles.map((v) => [v.number, v.closed, v.groups, v.unstaffed])).toEqual([
      [11, true, false, false],
      [12, false, true, false],
      [13, false, true, false],
      [14, false, false, true],
      [undefined, false, false, false],
    ]);
    expect(vehicles[2].classes).toEqual([1, 2]);
    expect(vehicles[4].kind).toBe('parked');
  });

  it('handles stations without sectors and ignores unknown vehicle types', () => {
    const { sectors, vehicles } = parseFormationShortString('[(2#NF,2#BHP;VH;KW;NF,ZZ,12#VH;KW;NF,2)#NF]');
    expect(sectors).toEqual([]);
    expect(vehicles).toHaveLength(4);
    expect(vehicles[1].offers).toEqual(['wheelchair', 'bike', 'stroller', 'lowFloor']);
    expect(vehicles[3]).toMatchObject({ noPassageAfter: true, sectors: [] });
  });
});
