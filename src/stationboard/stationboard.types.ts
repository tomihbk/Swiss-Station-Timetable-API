// Public JSON contract of the API (mirrored in the frontend's src/api/types.ts).
// All timestamps are ISO-8601 UTC strings.

export type BoardType = 'departure' | 'arrival';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface Station {
  id: string;
  name: string;
  coordinates?: Coordinates;
  modes?: string[];
}

export interface NearbyStation extends Station {
  coordinates: Coordinates;
  /** Straight-line distance from the searched point, in metres */
  distance: number;
}

export interface EventTime {
  planned?: string;
  estimated?: string;
}

export interface CallInfo {
  id?: string;
  name: string;
  time: EventTime;
}

export interface StopEvent {
  id: string;
  cancelled: boolean;
  /** Service runs on a changed route (e.g. diversion) */
  deviation: boolean;
  operatingDay?: string;
  journeyRef?: string;
  line: {
    name: string;
    mode: string;
    subMode?: string;
    category?: string;
    categoryShort?: string;
    trainNumber?: string;
    /** Swiss transport company number (TU code), e.g. "11" for SBB */
    operator?: string;
  };
  stop: CallInfo & {
    delayMinutes: number;
    platform: { planned?: string; estimated?: string; changed: boolean };
  };
  origin?: CallInfo;
  destination?: CallInfo;
  /** Names of stops on this trip's route it won't serve (detour, skipped stop); set or not independently of deviation */
  skippedStops: string[];
  /** Service attributes, e.g. "Low-floor access", "2nd class only" */
  notices: string[];
  /** Ids into Stationboard.situations */
  situationIds: string[];
  /** GET /formation may have the coach order (rail, covered operator, service configured) */
  coachOrder?: boolean;
}

export interface Situation {
  id: string;
  severity?: string;
  cause?: string;
  planned?: boolean;
  summary?: string;
  reason?: string;
  description?: string[];
  consequence?: string[];
  recommendation?: string[];
  duration?: string;
}

export interface Stationboard {
  station: Station;
  type: BoardType;
  events: StopEvent[];
  situations: Situation[];
}
