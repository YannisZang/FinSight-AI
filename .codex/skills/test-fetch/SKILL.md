---
name: test-fetch
description: Test the FinSight AI frontend and backend after feature work. Use when Codex needs to verify the local Next.js UI, NestJS API, Docker-backed PostgreSQL/Redis services, Alpha Vantage stock-profile fetching, CORS, health endpoints, or end-to-end local runtime behavior for this project.
---

# Test FinSight Frontend And Backend

## Workflow

Use this project-local workflow after frontend, backend, or API-facing feature changes.

1. Confirm the working directory is the FinSight AI project root.

```bash
pwd
```

2. Start or verify Docker-backed dependencies.

```bash
docker compose -f infra/docker/docker-compose.yml up -d postgres redis
docker compose -f infra/docker/docker-compose.yml ps postgres redis
```

If Docker is unavailable or Postgres is not reachable at `DATABASE_URL`, report that runtime testing is blocked at the database layer.

3. Build the full project before runtime checks.

```bash
npm run build
```

If only one side changed and time matters, the narrower acceptable checks are:

```bash
npm run build -w backend/api
npm run build -w frontend
```

4. Start the backend API in one session.

```bash
set -a; source .env; set +a; node backend/api/dist/main.js
```

Expected: Nest starts on `http://localhost:3001`. If startup fails with `EADDRINUSE`, another API process is already using port `3001`; stop it or run with another `PORT`.

5. Start the frontend in another session.

```bash
npm run dev:frontend
```

Expected: Next.js starts on `http://localhost:3000`.

6. Test backend endpoints directly.

```bash
curl -i http://localhost:3001/health
curl -i http://localhost:3001/stocks/AAPL/profile
curl -i -H 'Origin: http://127.0.0.1:3000' http://localhost:3001/health
```

Expected:
- `/health` returns `200 OK` and `status: "ok"`.
- A cached stock profile returns `200 OK` with stock JSON.
- CORS for `127.0.0.1:3000` returns `Access-Control-Allow-Origin: http://127.0.0.1:3000`.

7. Test frontend serving.

```bash
curl -i http://localhost:3000
```

Expected: `200 OK` and rendered HTML containing `Add stock` and `Stock research workspace`.

8. For add-stock UI behavior, verify the backend profile route first.

```bash
curl -i http://localhost:3001/stocks/<TICKER>/profile
```

If the backend returns `200 OK`, the UI should be able to add that ticker through `Add stock`.
If the backend returns `503` with an Alpha Vantage quota message, the root cause is provider quota exhaustion, not frontend fetch wiring.

## Browser Flow

When a browser is available, test this flow manually:

1. Open `http://localhost:3000`.
2. Click `Add stock`.
3. Enter a ticker such as `AMD`, `IBM`, or another cached/available ticker.
4. Click `Add`.
5. Confirm the stock appears under `Tracked stocks` and the profile appears on the right.

Use `http://localhost:3000` unless specifically testing `127.0.0.1`. If using `127.0.0.1`, verify CORS with the command above.

## Interpretation

- `ECONNREFUSED 127.0.0.1:5432`: Postgres is not running or `DATABASE_URL` points to the wrong host/port.
- `EADDRINUSE :::3001`: another backend process is already running on port `3001`.
- Browser fails but direct `curl` succeeds: check CORS origin and `NEXT_PUBLIC_API_URL`.
- New uncached ticker returns Alpha Vantage daily-limit text: the API key quota is exhausted; cached tickers can still work from Postgres.
- Search/add UI should call `GET /stocks/{ticker}/profile` only when the user explicitly adds a ticker, so page load should not spend provider quota.

## Cleanup

Stop any API or frontend sessions started by the test before finishing, unless the user explicitly asks to leave them running.

Keep Docker Postgres/Redis running only if the user is actively continuing local development.

## Reporting

Report:
- Docker Postgres/Redis status.
- Build result.
- Backend startup result and endpoint status codes.
- Frontend startup result.
- Whether CORS is correct for the tested origin.
- Whether a stock-profile failure is frontend wiring, backend/runtime, database, CORS, or Alpha Vantage quota.
