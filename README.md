# Swiss Station Timetable – API

REST API over Switzerland's [Open Journey Planner (OJP 2.0)](https://opentransportdata.swiss/en/cookbook/open-journey-planner-ojp/) that powers the [Swiss Station Timetable](https://github.com/tomihbk/cff-sbb-arrival-departure-timetable) web app: live departure / arrival boards and stop search for every public transport stop in Switzerland.

Built with NestJS 11 and the official [`ojp-sdk`](https://github.com/openTdataCH/ojp-js) from opentransportdata.swiss.

## Endpoints

All routes are prefixed with `API_VERSION` (default `v1`).

### `GET /v1/stationboard`

| Param  | Default     | Description                                                              |
| ------ | ----------- | ------------------------------------------------------------------------ |
| `stop` | (required)  | DIDOK number (`8507000`) or SLOID (`ch:1:sloid:7000`)                     |
| `type` | `departure` | `departure` or `arrival`                                                 |
| `limit`| `20`        | 1–100 (OJP counts requests, not results, so bigger boards cost the same)  |
| `time` | now         | Swiss local time `YYYY-MM-DDTHH:mm`                                       |
| `lang` | `en`        | `en`, `de`, `fr`, `it` (stop names, notices and disruption texts)         |

```jsonc
{
  "station": { "id": "ch:1:sloid:7000", "name": "Bern", "coordinates": { "latitude": 46.94883, "longitude": 7.43913 } },
  "type": "departure",
  "events": [{
    "id": "…", "cancelled": false, "deviation": false, "operatingDay": "2026-12-09",
    "line": { "name": "IC1", "mode": "rail", "subMode": "highSpeedRail", "category": "InterCity", "categoryShort": "IC", "trainNumber": "727", "operator": "11" },
    "stop": {
      "id": "ch:1:sloid:7000:1:21", "name": "Bern",
      "time": { "planned": "2026-12-09T18:32:00Z", "estimated": "2026-12-09T18:34:30Z" },
      "delayMinutes": 2,
      "platform": { "planned": "21", "estimated": "22", "changed": true }
    },
    "origin": { "id": "…", "name": "Genève-Aéroport", "time": { "planned": "…" } },
    "destination": { "id": "…", "name": "St. Gallen", "time": { "planned": "…" } },
    "skippedStops": [],
    "notices": ["Restaurant", "Low-floor access"],
    "situationIds": ["ch:1:sstid:…"],
    "coachOrder": true
  }],
  "situations": [{
    "id": "ch:1:sstid:…", "cause": "constructionWork", "planned": true,
    "summary": "Limited train service between Bern and Burgdorf.",
    "reason": "This is due to construction work.", "duration": "The restriction lasts from …"
  }]
}
```

Times are ISO-8601 UTC. `delayMinutes` follows the opentransportdata.swiss cookbook (departures rounded down, arrivals rounded up). Platform refinements (`41/42` → `41`) are not reported as changes.

### `GET /v1/stations/search?q=lausa&limit=10&lang=fr`

Returns `[{ id, name, coordinates, modes }]`, ordered by relevance.

### `GET /v1/stations/nearby?lat=46.9488&lon=7.4391&radius=1000&limit=8`

Stops within `radius` metres (100–3000, default 1000), closest first: `[{ id, name, coordinates, modes, distance }]` with `distance` in metres. Positions outside Switzerland are rejected.

### `GET /v1/formation?operator=11&train=829&date=2026-12-11&stop=8507000`

Coach order of a train at a stop, from the [Train Formation Service](https://opentransportdata.swiss/en/cookbook/realtime-prediction-cookbook/formationsdaten/). Take `operator`, `train` and `date` from a board event (`line.operator`, `line.trainNumber`, `operatingDay`); events with `coachOrder: true` are worth asking for. Only today's formations exist.

```jsonc
{
  "trainNumber": "829", "operator": "11",
  "stop": { "uic": 8507000, "name": "Bern", "track": "2" },
  "sectors": ["A", "B", "C", "D", "E", "F", "G", "H"],
  "vehicles": [
    { "kind": "gap", "classes": [], "sectors": ["A"], … },
    { "kind": "coach", "classes": [1], "number": 1, "sectors": ["B", "C"], "offers": ["wheelchair", "business", "lowFloor"],
      "closed": false, "groups": false, "unstaffed": false, "noPassageBefore": false, "noPassageAfter": false }
  ]
}
```

Vehicles are in platform order. `kind` is `coach`, `locomotive`, `restaurant`, `sleeper`, `couchette`, `luggage`, `gap` (platform length the train does not use) or `parked`. `destination` is set on each vehicle when the train splits. `404` when the operator is not covered, the train has no data, or no `OPEN_TRANSPORT_DATA_FORMATION_TOKEN` is configured.

### `GET /v1/health`

Errors use NestJS' standard JSON shape: `400` for invalid parameters, `404` for unknown stops, `502` / `504` when OJP is unavailable or slow.

## Getting started

Requirements: Node.js 22+ (24 recommended) and an API key from the [opentransportdata.swiss API manager](https://api-manager.opentransportdata.swiss/) subscribed to **OJP 2.0**. Coach order additionally needs a key subscribed to the **Train Formation Service** (`OPEN_TRANSPORT_DATA_FORMATION_TOKEN`, optional).

```sh
cp .env.dev .env          # then paste the full "eyJ…" token into OPEN_TRANSPORT_DATA_API_TOKEN
npm install
npm run start:dev         # http://localhost:3010/v1/health
```

Or with Docker: `docker compose -f docker-compose.dev.yml up`.

The environment is validated at startup (see `src/config/env.ts`); a missing or truncated token fails fast with a clear message.

| Variable                         | Default                                     |                                                              |
| -------------------------------- | ------------------------------------------- | ------------------------------------------------------------ |
| `OPEN_TRANSPORT_DATA_API_TOKEN`  | –                                           | full token of a key subscribed to OJP 2.0                    |
| `OPEN_TRANSPORT_DATA_API_URL`    | `https://api.opentransportdata.swiss/ojp20` |                                                              |
| `OJP_REQUESTOR_REF`              | `swiss-station-timetable_prod`              | must end in `_test`, `_int` or `_prod`                       |
| `APP_PORT` / `API_VERSION`       | `3010` / `v1`                               |                                                              |
| `CORS_ORIGINS`                   | empty (CORS off)                            | comma-separated origins, only if the web app is cross-origin |
| `OJP_TIMEOUT_MS`                 | `10000`                                     |                                                              |

## Architecture

```
src/
  ojp/            OjpClient – the only code that talks to OJP (official ojp-sdk, timeouts, error mapping)
  stationboard/   GET /stationboard – DTO validation, caching, pure OJP → JSON mapper + public types
  stations/       GET /stations/search – live LocationInformationRequest, cached 12 h
  common/         TTL cache (LRU + in-flight de-duplication), Swiss time (DST-safe), Cache-Control
  config/         environment validation
```

The free OJP tier allows ~50 requests/min. Boards are cached for 20 s per query, concurrent identical requests share one upstream call, and clients are rate limited (60 req/min/IP).

## Tests

```sh
npm test            # unit tests – mapper runs on real OJP responses in test/fixtures
npm run test:e2e    # full HTTP app with OJP mocked by the fixtures
npm run lint && npm run typecheck
npm run fixtures:capture   # refresh test/fixtures from the live API (needs .env)
```

## Deployment

`deploy/docker-compose.yml` runs the API and the web app (Caddy, from the frontend repo) with automatic HTTPS.
GitHub Actions (`.github/workflows/ci-cd.yml`) tests every push; on the default branch it publishes `ghcr.io/tomihbk/cff-departure-arrival-dashboard-api` and redeploys over SSH.

One-time server setup:

1. Install Docker, create a folder (e.g. `/opt/swiss-station-timetable`), copy `deploy/.env.example` there as `.env` and fill it in.
2. Point the domain's DNS to the server and open ports 80/443.
3. If the GHCR packages are private, run `docker login ghcr.io` on the server (or make the packages public).
4. Repository secrets (both repos): `SERVER_IP`, `USERNAME`, `SSH_PRIVATE_KEY`, `SSH_PASSPHRASE`, `SSH_PORT`, `DEPLOY_PATH`.

Rollback: set `API_TAG` / `WEB_TAG` in the server's `.env` to a previous commit SHA and run `docker compose up -d`.
