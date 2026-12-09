import type { CallAtStopSchema, PlaceSchema, StopEventDeliverySchema, StopEventResultSchema } from 'ojp-shared-types';
import type { BoardType, CallInfo, Occupancy, Situation, Station, Stationboard, StopEvent } from './stationboard.types';

// ---------------------------------------------------------------------------
// Small helpers to read the SDK's parsed XML defensively.
// fast-xml-parser turns numeric-looking text into numbers ("24" -> 24) and some
// repeated elements into arrays, so everything goes through these.
// ---------------------------------------------------------------------------

type TextLike = { text?: unknown } | string | number | unknown[] | null | undefined;

/** Reads an OJP InternationalText ({ text }) or plain scalar into a trimmed string. */
export function text(value: TextLike): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) return text(value[0] as TextLike);
  if (typeof value === 'object') return text(value.text as TextLike);
  const s = String(value).trim();
  return s.length ? s : undefined;
}

const asArray = <T>(v: T | T[] | undefined | null): T[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

const truthy = (v: unknown): boolean => v === true || v === 'true';

/**
 * Delay rounding per opentransportdata.swiss cookbook:
 * departures are rounded down, arrivals rounded up.
 */
export function delayMinutes(planned: string | undefined, estimated: string | undefined, type: BoardType): number {
  if (!planned || !estimated) return 0;
  const diffMin = (Date.parse(estimated) - Date.parse(planned)) / 60_000;
  if (Number.isNaN(diffMin)) return 0;
  return type === 'departure' ? Math.floor(diffMin) : Math.ceil(diffMin);
}

/**
 * A platform only counts as changed when the estimate leaves the planned set:
 * planned "41/42" -> estimated "41" is a refinement, not a change.
 */
export function platformChanged(planned: string | undefined, estimated: string | undefined): boolean {
  if (!estimated || estimated === planned) return false;
  if (!planned) return false;
  const plannedSet = planned.split('/').map((p) => p.trim());
  return !estimated.split('/').every((p) => plannedSet.includes(p.trim()));
}

function occupancy(call: CallAtStopSchema): Occupancy | undefined {
  const entries = asArray((call as { expectedDepartureOccupancy?: unknown }).expectedDepartureOccupancy) as {
    fareClass?: unknown;
    occupancyLevel?: unknown;
  }[];
  if (!entries.length) return undefined;
  const result: Occupancy = {};
  for (const e of entries) {
    const level = text(e.occupancyLevel as TextLike);
    const fareClass = text(e.fareClass as TextLike);
    if (fareClass === 'firstClass') result.firstClass = level;
    else if (fareClass === 'secondClass') result.secondClass = level;
  }
  return result;
}

function callInfo(call: CallAtStopSchema | undefined, which: 'departure' | 'arrival'): CallInfo | undefined {
  if (!call) return undefined;
  const t = which === 'departure' ? call.serviceDeparture : call.serviceArrival;
  return {
    id: text(call.stopPointRef),
    name: text(call.stopPointName) ?? '–',
    time: { planned: text(t?.timetabledTime), estimated: text(t?.estimatedTime) },
  };
}

function subMode(mode: Record<string, unknown> | undefined): string | undefined {
  if (!mode) return undefined;
  const key = Object.keys(mode).find((k) => k.endsWith('Submode'));
  return key ? text(mode[key] as TextLike) : undefined;
}

export function mapStopEvent(result: StopEventResultSchema, type: BoardType): StopEvent {
  const event = result.stopEvent;
  const service = event.service;
  const thisCall = event.thisCall.callAtStop;
  const previous = asArray(event.previousCall).map((c) => c.callAtStop);
  const onward = asArray(event.onwardCall).map((c) => c.callAtStop);

  const self = callInfo(thisCall, type)!;
  // not in the SDK's generated types, but present in real responses
  const originRef = text((service as { originStopPointRef?: unknown }).originStopPointRef as TextLike);
  const plannedQuay = text(thisCall.plannedQuay);
  const estimatedQuay = text(thisCall.estimatedQuay);

  // Origin: first previous call. If none, the journey starts here (or the call list is missing).
  const origin: CallInfo | undefined = previous.length
    ? callInfo(previous[0], 'departure')
    : originRef === self.id
      ? callInfo(thisCall, 'departure')
      : text(service.originText)
        ? { id: originRef, name: text(service.originText)!, time: {} }
        : undefined;

  // Destination: last onward call, symmetric to origin.
  const destination: CallInfo | undefined = onward.length
    ? callInfo(onward[onward.length - 1], 'arrival')
    : text(service.destinationStopPointRef) === self.id
      ? callInfo(thisCall, 'arrival')
      : text(service.destinationText)
        ? { id: text(service.destinationStopPointRef), name: text(service.destinationText)!, time: {} }
        : undefined;

  const mode = service.mode as unknown as Record<string, unknown> | undefined;
  const situationRefs = asArray(
    (service as { situationFullRefs?: { situationFullRef?: unknown } }).situationFullRefs?.situationFullRef,
  ) as { situationNumber?: unknown }[];

  return {
    id: text(result.id) ?? `${text(service.journeyRef)}-${self.time.planned}`,
    cancelled: truthy(service.cancelled) || truthy((thisCall as { notServicedStop?: unknown }).notServicedStop),
    deviation: truthy((service as { deviation?: unknown }).deviation),
    operatingDay: text(service.operatingDayRef),
    journeyRef: text(service.journeyRef),
    line: {
      name: text(service.publishedServiceName) ?? text(service.publicCode) ?? text(service.productCategory?.shortName) ?? '–',
      mode: text(mode?.ptMode as TextLike) ?? 'unknown',
      subMode: subMode(mode),
      category: text(service.productCategory?.name),
      categoryShort: text(service.productCategory?.shortName),
      trainNumber: text((service as { trainNumber?: unknown }).trainNumber as TextLike),
    },
    stop: {
      ...self,
      delayMinutes: delayMinutes(self.time.planned, self.time.estimated, type),
      platform: {
        planned: plannedQuay,
        estimated: estimatedQuay,
        changed: platformChanged(plannedQuay, estimatedQuay),
      },
      occupancy: occupancy(thisCall),
    },
    origin,
    destination,
    notices: asArray(service.attribute)
      .map((a) => text(a.userText as TextLike))
      .filter((s): s is string => !!s),
    situationIds: situationRefs.map((r) => text(r.situationNumber as TextLike)).filter((s): s is string => !!s),
  };
}

function mapSituation(raw: Record<string, unknown>): Situation | undefined {
  const id = text(raw.situationNumber as TextLike);
  if (!id) return undefined;
  const actions = asArray((raw.publishingActions as { publishingAction?: unknown })?.publishingAction) as {
    passengerInformationAction?: unknown;
  }[];
  const content = actions
    .flatMap((a) => asArray(a.passengerInformationAction) as { textualContent?: unknown }[])
    .flatMap((p) => asArray(p.textualContent) as Record<string, unknown>[])[0];

  const one = (key: string, field: string) => text((content?.[key] as Record<string, unknown> | undefined)?.[field] as TextLike);
  const many = (key: string, field: string) =>
    (asArray(content?.[key]) as Record<string, unknown>[]).map((c) => text(c[field] as TextLike)).filter((s): s is string => !!s);

  return {
    id,
    severity: text(raw.severity as TextLike),
    cause: text(raw.alertCause as TextLike),
    planned: raw.planned === undefined ? undefined : truthy(raw.planned),
    summary: one('summaryContent', 'summaryText'),
    reason: one('reasonContent', 'reasonText'),
    description: many('descriptionContent', 'descriptionText'),
    consequence: many('consequenceContent', 'consequenceText'),
    recommendation: many('recommendationContent', 'recommendationText'),
    duration: one('durationContent', 'durationText'),
  };
}

export function mapPlace(place: PlaceSchema): Station | undefined {
  const sp = place.stopPlace;
  const pt = place.stopPoint;
  const id = text(sp?.stopPlaceRef) ?? text(pt?.stopPointRef);
  if (!id) return undefined;
  const lat = Number(place.geoPosition?.latitude);
  const lon = Number(place.geoPosition?.longitude);
  return {
    id,
    name: text(sp?.stopPlaceName) ?? text(pt?.stopPointName) ?? text(place.name) ?? id,
    coordinates: Number.isFinite(lat) && Number.isFinite(lon) ? { latitude: lat, longitude: lon } : undefined,
  };
}

/** Swiss DIDOK numbers (85xxxxx) map to SLOIDs: 8507000 -> ch:1:sloid:7000 */
export function didokToSloid(ref: string): string {
  const m = /^85(\d{5})$/.exec(ref);
  return m ? `ch:1:sloid:${Number(m[1])}` : ref;
}

/**
 * Finds the requested station in the response context. The context lists every place on the
 * board (origins, destinations...), so the requested stop is not necessarily first.
 */
function resolveStation(delivery: StopEventDeliverySchema, requestedStop: string): Station {
  const places = asArray(delivery.stopEventResponseContext?.places?.place);
  const stopPlaceById = (id: string | undefined) =>
    id ? places.find((p) => text(p.stopPlace?.stopPlaceRef as TextLike) === id) : undefined;

  // 1. the stop place matching the requested id
  let place = stopPlaceById(didokToSloid(requestedStop));

  // 2. parent stop place of the stop point actually served by the first event
  if (!place) {
    const firstCall = asArray(delivery.stopEventResult)[0]?.stopEvent.thisCall.callAtStop;
    const pointRef = text(firstCall?.stopPointRef);
    const point = places.find((p) => text(p.stopPoint?.stopPointRef as TextLike) === pointRef);
    place = stopPlaceById(text((point?.stopPoint as { parentRef?: unknown } | undefined)?.parentRef as TextLike)) ?? point;
  }

  return (place && mapPlace(place)) ?? { id: didokToSloid(requestedStop), name: requestedStop };
}

export function mapStationboard(delivery: StopEventDeliverySchema, type: BoardType, requestedStop: string): Stationboard {
  const station = resolveStation(delivery, requestedStop);

  const events = asArray(delivery.stopEventResult).map((r) => mapStopEvent(r, type));
  // OJP only returns situations relevant to this board (stop, lines or journeys on it)
  const situations = asArray((delivery.stopEventResponseContext?.situations as { ptSituation?: unknown } | undefined)?.ptSituation)
    .map((s) => mapSituation(s as Record<string, unknown>))
    .filter((s): s is Situation => !!s);

  return { station, type, events, situations };
}

/** OJP reports problems (e.g. STOPEVENT_NOEVENTFOUND) as an error condition inside a 200 response. */
export function problemOf(delivery: StopEventDeliverySchema): string | undefined {
  return text((delivery as { errorCondition?: { stopEventProblemType?: unknown } }).errorCondition?.stopEventProblemType as TextLike);
}
