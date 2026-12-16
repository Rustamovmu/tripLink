# TripLink backend

TripLink is a travel marketplace. Agents publish tour packages, travelers discover, book and review them, and admins run the platform. This repository is the backend: a NestJS TypeScript monorepo with a GraphQL API and a scheduled-jobs app. The frontend lives in the separate `tripLInk-next` repository.

## What it does

- **Accounts and auth:** USER, AGENT and ADMIN roles; 15-minute access tokens with rotating refresh cookies, per-device sessions, logout and logout-all; optional Google/Telegram/Kakao sign-in and account recovery. See [authentication](docs/authentication.md) and [account security](docs/account-security.md).
- **Tours:** agent-owned drafts, admin publication, search and filters, favorites, visit history and popularity ranking ([ranking](docs/ranking.md)).
- **Bookings:** request, confirm, simulated payment, cancellation, completion, refunds and scheduled expiry of unpaid bookings. Payments are simulated; no real payment provider is used.
- **Community:** follows, booking-linked reviews, articles with likes and [comments](docs/article-comments.md), a [help center](docs/help-center.md), an authenticated shared [WebSocket chat room](docs/shared-chat.md) and a Gemini-backed [AI assistant](docs/ai-assistant.md).
- **Uploads:** JPEG/PNG images for members, tours and articles, served from `/uploads`.

## Layout

| Path | Contents |
| --- | --- |
| `apps/trip-link/` | The API: GraphQL at `/graphql`, REST under `/auth`, WebSocket chat at `/chat`. Entry point `src/main.ts`. |
| `apps/batch/` | Scheduled jobs: unpaid-booking expiry and popularity ranking, both off unless enabled. |
| `apps/trip-link/test/`, `apps/batch/test/` | Integration suites that run against disposable databases. |
| `docs/` | Feature contracts, Postman recipes, acceptance records and the [completed-task log](docs/COMPLETED_TASKS.md). |
| `deploy/`, `docker-compose.yml`, `deploy.sh` | Docker deployment; see [deployment and auth](docs/deployment-auth.md). |

## Setup

Requires Node.js 20.19+ or 22.12+ to run the apps (the NestJS 12 packages are ESM-only and load through `require(esm)`), Node.js 24.9 or later to run the Jest tests, and a MongoDB replica set that supports transactions (for example MongoDB Atlas).

```sh
npm install
cp .env.example .env
```

Fill in `.env`; never commit it. The main settings are:

- `MONGO_PROD`, `MONGO_DEV`: database connection strings (see the database note below).
- `PORT_API` (usually 3007), `PORT_BATCH`.
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`: two different random values of at least 32 characters.
- `FRONTEND_ORIGINS`, `AUTH_FRONTEND_URL`: the exact frontend origin(s), for example `http://localhost:3000`.
- Optional: `GEMINI_API_KEY` for the AI assistant; Google/Telegram/Kakao and SMTP settings (all off by default); `BATCH_BOOKING_EXPIRY_ENABLED=true` and `BATCH_RANKING_ENABLED=true` to turn on the batch jobs.

> **Databases:** both apps connect to `MONGO_PROD` only when `NODE_ENV=production` (the Docker services and `start:prod` scripts set it). Otherwise, including `npm run start:dev` and `start:dev:batch`, they connect to `MONGO_DEV`, the development database. Integration tests also use `MONGO_DEV` but swap in a disposable database name. A missing variable stops startup; there is no fallback to the other database. For Postman write tests, use a disposable database as described in [live Postman verification](docs/postman/README.md#how-the-run-was-made), not the development records.

## Run

```sh
npm run start:dev         # API in watch mode
npm run start:dev:batch   # batch app in watch mode
```

## Check and test

```sh
./node_modules/.bin/tsc --noEmit --incremental false   # type check without writing files
./node_modules/.bin/eslint "{src,apps,libs,test}/**/*.ts"   # lint without fixing (npm run lint applies fixes)
NODE_OPTIONS=--experimental-vm-modules ./node_modules/.bin/jest --runInBand --silent            # unit tests
NODE_OPTIONS=--experimental-vm-modules node -r dotenv/config ./node_modules/jest/bin/jest.js --config apps/trip-link/test/jest-e2e.json --runInBand --silent   # API integration
NODE_OPTIONS=--experimental-vm-modules node -r dotenv/config ./node_modules/jest/bin/jest.js --config apps/batch/test/jest-e2e.json --runInBand --silent      # batch integration
```

Integration suites need `MONGO_DEV` to reach a transaction-capable cluster. Each suite creates a uniquely named database, checks its exact name and drops it afterwards. Never run them with `NODE_ENV=production`. Latest results and the rules for new suites are in [backend acceptance](docs/backend-acceptance.md).

## Known open items

- `npm audit --omit=dev` reports one production advisory as of 2026-12-17, after the NestJS 12 / Apollo Server 5 upgrade: GHSA-c4qx-w738-7hr3 (high) in `@graphql-tools/utils`, through `@apollo/server`. Apollo Server 5 pins the vulnerable range, so it cannot be fixed yet; see [account security](docs/account-security.md#i-executed-validation).
- Production domain, HTTPS and proxy settings still need to be chosen and verified; see [deployment and auth](docs/deployment-auth.md).
