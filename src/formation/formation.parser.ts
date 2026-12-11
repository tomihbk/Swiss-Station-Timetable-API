import type { Vehicle, VehicleKind, VehicleOffer } from './formation.types';

// Parser for the CUS "formation short string" of the Train Formation Service, e.g.
//   @A,[(LK,1:20@B,2:19#VH,2):18#BHP;VH,(FA:9#VH;NF@C,...,LK)],F,F
// Documented at https://opentransportdata.swiss/en/cookbook/realtime-prediction-cookbook/formationsdaten/
//   ,          separates vehicles
//   @X         sector X starts here (a vehicle followed by @X straddles both sectors)
//   [ ]        the train itself; vehicles outside are fictitious gaps (F) or parked coaches (X)
//   ( )        no passage to the neighbouring vehicle on that side
//   - > = %    closed / groups boarding / reserved for groups / restaurant unstaffed
//   TYPE:NR    vehicle type and coach number
//   #A;B       offers (BHP wheelchair, VH bike, ...)

const OFFERS: Record<string, VehicleOffer> = {
  BHP: 'wheelchair',
  VH: 'bike',
  VR: 'bikeReservation',
  KW: 'stroller',
  NF: 'lowFloor',
  FZ: 'family',
  BZ: 'business',
};

const TYPES: Record<string, { kind: VehicleKind; classes: (1 | 2)[]; offers?: VehicleOffer[] }> = {
  '1': { kind: 'coach', classes: [1] },
  '2': { kind: 'coach', classes: [2] },
  '12': { kind: 'coach', classes: [1, 2] },
  K: { kind: 'coach', classes: [] },
  FA: { kind: 'coach', classes: [2], offers: ['family'] },
  CC: { kind: 'couchette', classes: [] },
  WL: { kind: 'sleeper', classes: [] },
  WR: { kind: 'restaurant', classes: [] },
  W1: { kind: 'restaurant', classes: [1] },
  W2: { kind: 'restaurant', classes: [2] },
  LK: { kind: 'locomotive', classes: [] },
  D: { kind: 'luggage', classes: [] },
  F: { kind: 'gap', classes: [] },
  X: { kind: 'parked', classes: [] },
};

const MARKER = /@([A-Z])/g;

export function parseFormationShortString(short: string): { sectors: string[]; vehicles: Vehicle[] } {
  const sectors: string[] = [];
  const vehicles: Vehicle[] = [];
  let sector: string | undefined;
  const enter = (s: string) => {
    sector = s;
    if (!sectors.includes(s)) sectors.push(s);
  };

  for (const raw of short.split(',')) {
    // Markers before the vehicle switch the sector for it; markers after it mean it straddles
    const lead = /^(?:@[A-Z])+/.exec(raw)?.[0] ?? '';
    for (const [, s] of lead.matchAll(MARKER)) enter(s);
    let body = raw.slice(lead.length);
    const trailing = [...body.matchAll(MARKER)].map((m) => m[1]);
    body = body.replace(MARKER, '');

    const core = body.replace(/[[\]()]/g, '');
    if (!core) {
      trailing.forEach(enter);
      continue;
    }

    const status = /^[-<>=%]*/.exec(core)![0];
    const m = /^([A-Z0-9]+)(?::(\d+))?(?:#(.*))?$/.exec(core.slice(status.length));
    const type = m ? TYPES[m[1]] : undefined;
    const vehicleSectors = sector ? [sector] : [];
    for (const s of trailing) {
      enter(s);
      if (!vehicleSectors.includes(s)) vehicleSectors.push(s);
    }
    if (!m || !type) continue; // unknown vehicle type: skip rather than guess

    const offers = new Set<VehicleOffer>(type.offers);
    for (const code of (m[3] ?? '').split(';')) if (OFFERS[code]) offers.add(OFFERS[code]);
    const number = m[2] ? Number(m[2]) : undefined;

    vehicles.push({
      kind: type.kind,
      classes: type.classes,
      number: number || undefined,
      sectors: vehicleSectors,
      closed: status.includes('-'),
      groups: status.includes('>') || status.includes('='),
      unstaffed: status.includes('%'),
      offers: [...offers],
      noPassageBefore: body.includes('('),
      noPassageAfter: body.includes(')'),
    });
  }
  return { sectors, vehicles };
}
