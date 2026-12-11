// Public JSON contract of GET /v1/formation (mirrored in the frontend's src/api/types.ts).

export type VehicleKind = 'coach' | 'locomotive' | 'restaurant' | 'sleeper' | 'couchette' | 'luggage' | 'gap' | 'parked';

export type VehicleOffer = 'wheelchair' | 'bike' | 'bikeReservation' | 'stroller' | 'lowFloor' | 'family' | 'business';

export interface Vehicle {
  kind: VehicleKind;
  /** 1st and/or 2nd class seating; empty for locomotives, gaps and classless coaches */
  classes: (1 | 2)[];
  /** Coach number shown on the coach and on seat reservations */
  number?: number;
  /** Platform sectors this vehicle stops in, e.g. ["A", "B"] */
  sectors: string[];
  closed: boolean;
  /** Groups board here or have reserved part of this coach */
  groups: boolean;
  /** Restaurant coach open but unstaffed */
  unstaffed: boolean;
  offers: VehicleOffer[];
  /** No walk-through to the neighbouring vehicle on that side */
  noPassageBefore: boolean;
  noPassageAfter: boolean;
  /** Set when the train splits: where this vehicle is going */
  destination?: string;
}

export interface Formation {
  trainNumber: string;
  operator: string;
  stop: { uic: number; name: string; track?: string };
  /** Sectors in platform order, as listed for this stop */
  sectors: string[];
  /** Platform order, sector A side first. Includes gaps (platform length not used by the train). */
  vehicles: Vehicle[];
}
