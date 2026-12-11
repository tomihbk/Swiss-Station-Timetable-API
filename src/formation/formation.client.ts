import { BadGatewayException, GatewayTimeoutException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';

/** The parts of the stop-based response we read (openapi: VehicleJourneyStopBased). */
export interface StopBasedFormation {
  trainMetaInformation?: { trainNumber?: number; toCode?: string; runs?: string };
  formationsAtScheduledStops?: {
    scheduledStop?: { stopPoint?: { uic?: number; name?: string }; track?: string; stopType?: string };
    formationShort?: {
      formationShortString?: string;
      vehicleGoals?: { fromVehicleAtPosition?: number; toVehicleAtPosition?: number; destinationStopPoint?: { name?: string } }[];
    };
  }[];
}

export interface FormationQuery {
  evu: string;
  trainNumber: string;
  /** YYYY-MM-DD; the stop-based endpoint only serves today */
  operationDate: string;
}

@Injectable()
export class FormationClient {
  private readonly logger = new Logger(FormationClient.name);
  private readonly url: string;
  private readonly token?: string;
  private readonly timeoutMs: number;

  constructor(config: ConfigService<Env, true>) {
    this.url = config.get('FORMATION_API_URL', { infer: true }).replace(/\/$/, '');
    this.token = config.get('OPEN_TRANSPORT_DATA_FORMATION_TOKEN', { infer: true }) || undefined;
    this.timeoutMs = config.get('OJP_TIMEOUT_MS', { infer: true });
  }

  get enabled(): boolean {
    return !!this.token;
  }

  /** undefined when the service has no formation for this train (unknown, not covered, no realtime data). */
  async stopBased(q: FormationQuery): Promise<StopBasedFormation | undefined> {
    const qs = new URLSearchParams({ evu: q.evu, operationDate: q.operationDate, trainNumber: q.trainNumber });
    const started = Date.now();
    let res: Response;
    try {
      res = await fetch(`${this.url}/formations_stop_based?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      if ((err as Error).name === 'TimeoutError') throw new GatewayTimeoutException('Train formation service timed out');
      this.logger.error(`Formation request failed: ${(err as Error).message}`);
      throw new BadGatewayException('The train formation service is unavailable');
    }
    this.logger.debug(`Formation ${q.evu} ${q.trainNumber} took ${Date.now() - started} ms (${res.status})`);
    // 400/404 mean "nothing for this train" (e.g. "No realtime formation data found.")
    if (res.status === 400 || res.status === 404) return undefined;
    if (!res.ok) {
      this.logger.error(`Formation service answered ${res.status}`);
      throw new BadGatewayException('The train formation service is unavailable');
    }
    return (await res.json()) as StopBasedFormation;
  }
}
