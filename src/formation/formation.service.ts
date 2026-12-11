import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';
import { TtlCache } from '../common/ttl-cache';
import { FormationClient, type StopBasedFormation } from './formation.client';
import type { FormationQueryDto } from './formation.dto';
import { parseFormationShortString } from './formation.parser';
import type { Formation } from './formation.types';

/**
 * OJP operator refs (transport company numbers) to the EVU codes the formation service expects.
 * Checked against live trains on 2026-12-11 (the service echoes the number as toCode), except 73.
 */
const DEFAULT_OPERATORS: Record<string, string> = {
  '11': 'SBBP',
  '29': 'MBC',
  '33': 'BLSP',
  '53': 'TPF',
  '65': 'THURBO',
  '66': 'MBC',
  '72': 'RhB',
  '73': 'TRN',
  '78': 'SZU',
  '82': 'SOB',
  '86': 'ZB',
};

/** Formations change a few times per journey at most; the service allows 20 000 calls a day. */
const TTL_MS = 2 * 60 * 1000;

/** 8507000 and ch:1:sloid:7000 both mean UIC 8507000. */
export function toUic(stop: string): number | undefined {
  if (/^\d{7}$/.test(stop)) return Number(stop);
  const m = /^ch:1:sloid:(\d{1,5})(?::|$)/.exec(stop);
  return m ? 8_500_000 + Number(m[1]) : undefined;
}

@Injectable()
export class FormationService {
  private readonly operators: Record<string, string>;
  private readonly cache = new TtlCache<StopBasedFormation | undefined>(TTL_MS, 500);

  constructor(
    private readonly client: FormationClient,
    config: ConfigService<Env, true>,
  ) {
    const extra = config.get('FORMATION_OPERATORS', { infer: true });
    this.operators = {
      ...DEFAULT_OPERATORS,
      ...Object.fromEntries((extra ? extra.split(',') : []).map((pair) => pair.split(':') as [string, string])),
    };
  }

  /** Whether coach order can exist for this operator at all (lets clients skip the request). */
  covers(operator: string | undefined): boolean {
    return this.client.enabled && !!operator && operator in this.operators;
  }

  async get({ operator, train, date, stop }: FormationQueryDto): Promise<Formation> {
    const evu = this.operators[operator];
    const uic = toUic(stop);
    if (!this.client.enabled || !evu || !uic) throw new NotFoundException('No coach order for this train');

    const journey = await this.cache.getOrLoad([evu, train, date].join('|'), () =>
      this.client.stopBased({ evu, trainNumber: train, operationDate: date }),
    );
    const atStop = journey?.formationsAtScheduledStops?.find((f) => f.scheduledStop?.stopPoint?.uic === uic);
    const short = atStop?.formationShort?.formationShortString;
    if (!atStop || !short) throw new NotFoundException('No coach order for this train at this stop');

    const { sectors, vehicles } = parseFormationShortString(short);

    // Trains that split: vehicle goals count the train's own vehicles (no gaps, no parked coaches)
    const goals = atStop.formationShort?.vehicleGoals ?? [];
    if (new Set(goals.map((g) => g.destinationStopPoint?.name)).size > 1) {
      let position = 0;
      for (const v of vehicles) {
        if (v.kind === 'gap' || v.kind === 'parked') continue;
        position++;
        const goal = goals.find((g) => position >= (g.fromVehicleAtPosition ?? 0) && position <= (g.toVehicleAtPosition ?? 0));
        v.destination = goal?.destinationStopPoint?.name;
      }
    }

    return {
      trainNumber: train,
      operator,
      stop: {
        uic,
        name: atStop.scheduledStop?.stopPoint?.name ?? stop,
        track: atStop.scheduledStop?.track && atStop.scheduledStop.track !== 'N/A' ? String(atStop.scheduledStop.track) : undefined,
      },
      sectors,
      vehicles,
    };
  }
}
