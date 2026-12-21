# BookingKuih (Fullstack)

Hono + TypeScript + Drizzle ORM + PostgreSQL (Cloudflare Hyperdrive) + React frontend — all on the same port.

## Scaffold From npm

Create and run a local project without cloning the repository:

```powershell
mkdir my-hono-app
cd my-hono-app
npx bookingkuih setup
npm run dev
```

The setup command installs dependencies and builds frontend assets. The application runs at `http://127.0.0.1:8787`.

## Architecture

- **Backend**: Hono (Cloudflare Workers) + TypeScript + Drizzle ORM + PostgreSQL via Cloudflare Hyperdrive
- **Frontend**: React + Vite (TypeScript)
- **Port**: 8787 for frontend and backend in local Worker mode
- **Auth**: JWT access tokens backed by persisted PostgreSQL sessions

## Project Structure

```
src/
|-- app/                    # Backend application layers
|   |-- Controllers/
|   |-- Services/
|   |-- Repositories/
|   |-- Middleware/
|   `-- Requests/
|-- database/               # Drizzle schema, migrations and seeders
|-- routes/                 # API routes (/api/*)
|-- frontend/               # React + Vite frontend
|   |-- src/
|   |   |-- App.tsx         # Main React component
|   |   |-- main.tsx        # Entry point
|   |   `-- index.css       # Styles
|   |-- index.html          # HTML entry
|   `-- vite.config.ts      # Vite configuration
`-- dist/                   # Built frontend (generated; never edit manually)
```

## Local Development

The template ships an embedded PostgreSQL runner, so no admin install or Docker is required:

```bash
# Install dependencies
npm install

# Start local PostgreSQL, Vite and the Worker together
npm run dev

# Or start PostgreSQL once in its own terminal
npm run pg:start
npm run db:migrate
npm run db:seed
npm run dev
```

Local connection strings (also in `.env.example`):

```env
DATABASE_URL=postgres://bookingkuih:bookingkuih@127.0.0.1:5432/bookingkuih
TEST_DATABASE_URL=postgres://bookingkuih:bookingkuih@127.0.0.1:5432/bookingkuih_test
```

Copy `.env.example` to `.env` before running migrations, seeds or tests. `.dev.vars` holds Worker runtime values such as `JWT_SECRET`.

`npm run dev` starts embedded PostgreSQL, Vite and the local Worker together. If PostgreSQL is already running (for example via a separate `npm run pg:start`), it is reused as-is. `npm run dev:local` is the same command kept as an alias.

Login and registration requests are rate limited by Cloudflare client IP. The API uses a fail-closed CORS allowlist: same-origin requests work with an empty `CORS_ORIGINS`; configure comma-separated, exact browser origins only when a separate frontend origin is required.

## Database

```bash
npm run db:generate   # Generate SQL from the Drizzle schema
npm run db:migrate    # Apply migrations to DATABASE_URL
npm run db:seed       # Apply src/database/seeders/seed.sql
npm run db:studio     # Open Drizzle Studio
npm run db:push       # Prototyping only
```

Production uses a Cloudflare Hyperdrive binding:

```powershell
npx wrangler hyperdrive create bookingkuih --connection-string="<production-postgres-url>"
```

Copy the returned id into `wrangler.jsonc` (`hyperdrive[0].id`). Hyperdrive handles connection pooling; the Worker opens one short-lived `pg.Client` per request in `src/database/client.ts`.

## Build & Deploy

```bash
# Build frontend and typecheck backend
npm run build

# Deploy to Cloudflare Workers
npm run deploy
```

## Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start embedded PostgreSQL, Vite + local Worker on port 8787 |
| `npm run dev:local` | Alias of `npm run dev` |
| `npm run dev:frontend` | Start frontend dev server only |
| `npm run dev:backend` | Start backend dev server only |
| `npm run pg:start` | Start embedded PostgreSQL (data in `.pgdata`) |
| `npm run pg:stop` | Stop embedded PostgreSQL |
| `npm run build` | Build frontend and typecheck backend |
| `npm run deploy` | Build and deploy to Cloudflare |
| `npm test` | Run tests |
| `npm run typecheck` | TypeScript type checking |
| `npm run db:migrate` | Apply PostgreSQL migrations |
| `npm run db:seed` | Seed the local database |
| `npm run db:push` | Push schema changes (prototyping only) |

## Testing

```bash
npm test
npm run test:watch
```

Integration tests run against a real PostgreSQL database from `TEST_DATABASE_URL`. They drop and recreate their tables, so never point `TEST_DATABASE_URL` at a database with real data. Without it, integration tests are skipped.

## TheBrainlogic product integration

BookingKuih is sold as a TheBrainlogic Marketing product. After a paid order the buyer receives a license code; this app is the product backend that stores, claims and reports that code.

Product-side flow:

1. TheBrainlogic sends a signed `product.order.paid` webhook to `POST /api/webhooks/thebrainlogic/product`. The receiver verifies `X-TheBrainlogic-Signature` (`sha256=<hex HMAC-SHA256>` over `<timestamp>.<raw-body>`) before parsing JSON, rejects timestamps outside a 5-minute window, deduplicates by `X-TheBrainlogic-Delivery`, and stores the code as `unclaimed` in `product_licenses`.
2. The buyer opens the registration page `/register/license` and submits the code with their account details.
3. `POST /api/licenses/register` claims the code atomically (`SELECT ... FOR UPDATE` plus a guarded `UPDATE ... WHERE status = 'unclaimed'`), creates the merchant account, shop and lifetime subscription in the same transaction, and writes a claim-callback outbox row.
4. The app reports the claim to `POST https://thebrainlogic.com/api/products/claim-callback` with a stable `claimEventId`. A failed callback is retried by the every-minute cron with the same event ID and timestamp, so the callback stays idempotent.

Values to configure in Marketing Admin (Admin → Products):

- Slug: `booking-kuih` (must equal `THEBRAINLOGIC_MARKETING_PRODUCT_SLUG`)
- Registration link: `https://bookingkuih.app/register/license`
- Webhook endpoint: `https://bookingkuih.app/api/webhooks/thebrainlogic/product`
- Sales page: `https://bookingkuih.app/` (frontend origin)

Worker configuration:

- Vars: `THEBRAINLOGIC_MARKETING_API_URL`, `THEBRAINLOGIC_MARKETING_PRODUCT_SLUG`
- Secrets (server-side only, never in the browser or the repo):
  - `THEBRAINLOGIC_MARKETING_PRODUCT_API_KEY` (generated once in Admin → Products → API keys)
  - `THEBRAINLOGIC_MARKETING_PRODUCT_INTEGRATION_SECRET` (shared webhook signing secret)

Set local secrets in `.dev.vars` and production secrets with `npx wrangler secret put <NAME>`.

Before launch, run a paid test order in an isolated environment: webhook stored as `unclaimed` → registration claims exactly once → callback returns `200, idempotent: false` → retry with the same event ID returns `200, idempotent: true`. A successful claim is permanent; never test with a buyer's real code.

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | Service info |
| GET | `/health` | Health check |
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/register` | Register |
| POST | `/api/auth/logout` | Logout (authenticated) |
| GET | `/api/users/me` | Get current user (authenticated) |
| GET | `/api/users` | List users (admin only) |
| PATCH | `/api/users/password` | Change password (authenticated) |
| DELETE | `/api/users/profile` | Delete account (authenticated) |
| POST | `/api/licenses/register` | Claim a TheBrainlogic license code and create a merchant account |
| POST | `/api/webhooks/thebrainlogic/product` | Signed TheBrainlogic product webhook (HMAC verified) |
| GET/PATCH | `/api/merchant/shop` | Merchant shop profile (authenticated merchant) |
| GET/POST/PATCH/DELETE | `/api/merchant/products` | Merchant products |
| GET/POST/PATCH | `/api/merchant/orders` | Merchant orders (list, manual create, status updates) |
| GET | `/api/merchant/dashboard` | Merchant sales dashboard |
| GET | `/api/merchant/production` | Production Planner summary by product |
| GET | `/api/merchant/subscription` | Current SaaS subscription |
| GET | `/api/admin/dashboard` | Admin Global platform stats |
| GET | `/api/admin/merchants` | Admin Global merchant list |
| PATCH/POST | `/api/admin/merchants/:id/*` | Suspend/activate shop, assign/extend subscription |
| GET/POST/PATCH/DELETE | `/api/admin/plans` | Subscription plans |
| GET | `/api/public/shops/:slug` | Public storefront (no account) |
| POST | `/api/public/shops/:slug/orders` | Customer order (no account) |
| GET | `/api/public/orders/track/:token` | Customer order tracking |
| POST | `/api/public/orders/track/:token/payment-proof` | Submit payment proof URL |
| POST | `/api/uploads/merchant` | Merchant image upload to R2 (authenticated) |
| POST | `/api/uploads/payment-proof` | Customer payment proof upload to R2 (rate-limited) |
| GET | `/api/uploads/*` | Serve uploaded object from R2 |

## Frontend Demo

The React frontend includes:
- API status check (fetches from `/api/`)
- Loading/error states
- Project structure info
- Clean, modern UI
