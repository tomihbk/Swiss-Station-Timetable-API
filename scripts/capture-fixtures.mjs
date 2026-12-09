// Captures real OJP 2.0 responses as test fixtures.
// Usage: node --env-file=.env scripts/capture-fixtures.mjs
//   (needs OPEN_TRANSPORT_DATA_API_URL / OPEN_TRANSPORT_DATA_API_TOKEN)
import { writeFileSync } from 'node:fs';

const url = process.env.OPEN_TRANSPORT_DATA_API_URL?.trim();
const token = process.env.OPEN_TRANSPORT_DATA_API_TOKEN?.trim();
if (!url || !token) throw new Error('Missing OPEN_TRANSPORT_DATA_API_URL / OPEN_TRANSPORT_DATA_API_TOKEN');

const now = new Date().toISOString();
const wrap = (inner) => `<?xml version="1.0" encoding="UTF-8"?>
<OJP xmlns="http://www.vdv.de/ojp" xmlns:siri="http://www.siri.org.uk/siri" version="2.0">
  <OJPRequest>
    <siri:ServiceRequest>
      <siri:ServiceRequestContext><siri:Language>en</siri:Language></siri:ServiceRequestContext>
      <siri:RequestTimestamp>${now}</siri:RequestTimestamp>
      <siri:RequestorRef>cff-dashboard_test</siri:RequestorRef>
      ${inner}
    </siri:ServiceRequest>
  </OJPRequest>
</OJP>`;

const stopEvent = (stop, type, n) =>
  wrap(`<OJPStopEventRequest>
        <siri:RequestTimestamp>${now}</siri:RequestTimestamp>
        <Location><PlaceRef><StopPlaceRef>${stop}</StopPlaceRef><Name><Text>stop</Text></Name></PlaceRef><DepArrTime>${now}</DepArrTime></Location>
        <Params>
          <NumberOfResults>${n}</NumberOfResults><StopEventType>${type}</StopEventType>
          <IncludePreviousCalls>true</IncludePreviousCalls><IncludeOnwardCalls>true</IncludeOnwardCalls>
          <IncludeOperatingDays>false</IncludeOperatingDays><UseRealtimeData>full</UseRealtimeData>
        </Params>
      </OJPStopEventRequest>`);

const locations = (q) =>
  wrap(`<OJPLocationInformationRequest>
        <siri:RequestTimestamp>${now}</siri:RequestTimestamp>
        <InitialInput><Name>${q}</Name></InitialInput>
        <Restrictions><Type>stop</Type><NumberOfResults>10</NumberOfResults><IncludePtModes>true</IncludePtModes></Restrictions>
      </OJPLocationInformationRequest>`);

const jobs = {
  'ser-bern-departures': stopEvent('8507000', 'departure', 30),
  'ser-zurich-hb-arrivals': stopEvent('ch:1:sloid:3000', 'arrival', 30),
  'ser-geneve-cornavin-departures': stopEvent('8587057', 'departure', 30),
  'ser-lausanne-flon-departures': stopEvent('ch:1:sloid:1181', 'departure', 20),
  'lir-lausa': locations('Lausa'),
  'lir-zurich': locations('Zürich'),
  'lir-nothing': locations('qqqxxzz'),
  'ser-unknown-stop': stopEvent('ch:1:sloid:999999999', 'departure', 5),
};

const outDir = process.argv[2] ?? 'test/fixtures';
for (const [name, body] of Object.entries(jobs)) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/xml', Authorization: `Bearer ${token}` }, body });
  const text = await res.text();
  writeFileSync(`${outDir}/${name}.xml`, text);
  console.log(name, res.status, `${text.length} bytes`);
}
