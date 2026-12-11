import { BadGatewayException, GatewayTimeoutException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LocationInformationRequest, SDK, StopEventRequest, type Language } from 'ojp-sdk';
import type { LocationInformationDeliverySchema, StopEventDeliverySchema } from 'ojp-shared-types';
import type { Env } from '../config/env';

export interface StopEventQuery {
  stopRef: string;
  type: 'departure' | 'arrival';
  limit: number;
  at: Date;
  language: Language;
}

/**
 * Thin wrapper around the official opentransportdata.swiss OJP 2.0 SDK.
 * Everything OJP-specific about transport (XML, auth, HTTP) stays behind this class.
 */
@Injectable()
export class OjpClient {
  private readonly logger = new Logger(OjpClient.name);
  private readonly sdks = new Map<Language, SDK<'2.0'>>();
  private readonly timeoutMs: number;

  constructor(private readonly config: ConfigService<Env, true>) {
    this.timeoutMs = config.get('OJP_TIMEOUT_MS', { infer: true });
  }

  private sdk(language: Language): SDK<'2.0'> {
    let sdk = this.sdks.get(language);
    if (!sdk) {
      sdk = SDK.create(
        this.config.get('OJP_REQUESTOR_REF', { infer: true }),
        {
          url: this.config.get('OPEN_TRANSPORT_DATA_API_URL', { infer: true }),
          authToken: this.config.get('OPEN_TRANSPORT_DATA_API_TOKEN', { infer: true }),
        },
        language,
      );
      this.sdks.set(language, sdk);
    }
    return sdk;
  }

  async stopEvents(q: StopEventQuery): Promise<StopEventDeliverySchema> {
    const request = StopEventRequest.initWithPlaceRefAndDate(q.stopRef, q.at);
    request.payload.params = {
      ...request.payload.params,
      numberOfResults: q.limit,
      stopEventType: q.type,
      includePreviousCalls: true,
      includeOnwardCalls: true,
      useRealtimeData: 'full',
    };
    return this.run('StopEventRequest', () => request.fetchResponse(this.sdk(q.language)));
  }

  async searchStops(name: string, limit: number, language: Language): Promise<LocationInformationDeliverySchema> {
    const request = LocationInformationRequest.initWithLocationName(name, ['stop'], limit);
    request.payload.restrictions = { ...request.payload.restrictions!, includePtModes: true };
    return this.run('LocationInformationRequest', () => request.fetchResponse(this.sdk(language)));
  }

  /** Stops inside a bounding box [minLon, minLat, maxLon, maxLat]; OJP returns them unordered. */
  async stopsInBox(bbox: [number, number, number, number], limit: number, language: Language): Promise<LocationInformationDeliverySchema> {
    const request = LocationInformationRequest.initWithBBOX(bbox, ['stop'], limit);
    request.payload.restrictions = { ...request.payload.restrictions!, includePtModes: true };
    return this.run('LocationInformationRequest(bbox)', () => request.fetchResponse(this.sdk(language)));
  }

  /** Looks up a single stop by DIDOK number / SLOID (canonical name and centroid). */
  async lookupStop(ref: string, language: Language): Promise<LocationInformationDeliverySchema> {
    const request = LocationInformationRequest.initWithPlaceRef(ref);
    return this.run('LocationInformationRequest(ref)', () => request.fetchResponse(this.sdk(language)));
  }

  private async run<T>(label: string, call: () => Promise<{ ok: true; value: T } | { ok: false; error: Error }>): Promise<T> {
    const started = Date.now();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new GatewayTimeoutException(`${label} timed out`)), this.timeoutMs);
    });
    try {
      const res = await Promise.race([call(), timeout]);
      if (!res.ok) {
        this.logger.error(`${label} failed: ${res.error.message}`);
        throw new BadGatewayException('The Swiss timetable service (OJP) is unavailable');
      }
      this.logger.debug(`${label} took ${Date.now() - started} ms`);
      return res.value;
    } finally {
      clearTimeout(timer);
    }
  }
}
