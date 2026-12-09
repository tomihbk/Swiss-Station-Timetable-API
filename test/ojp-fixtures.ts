import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LocationInformationRequest, SDK, StopEventRequest } from 'ojp-sdk';
import type { LocationInformationDeliverySchema, StopEventDeliverySchema } from 'ojp-shared-types';

const sdk = SDK.create('fixtures_test', { url: 'http://invalid.local', authToken: null }, 'en');
const read = (name: string) => readFileSync(join(__dirname, 'fixtures', `${name}.xml`), 'utf8');

/** Parses a captured OJP response through the real SDK, exactly as in production. */
export async function stopEventFixture(name: string): Promise<StopEventDeliverySchema> {
  const res = await StopEventRequest.initWithResponseMock(read(name)).fetchResponse(sdk);
  if (!res.ok) throw res.error;
  return res.value;
}

export async function locationFixture(name: string): Promise<LocationInformationDeliverySchema> {
  const res = await LocationInformationRequest.initWithResponseMock(read(name)).fetchResponse(sdk);
  if (!res.ok) throw res.error;
  return res.value;
}
