# Hono + React + PostgreSQL + Cloudflare Hyperdrive — Master Architecture & SOP Standard

Use this guide as the default architecture and operating standard for building new projects from scratch.

This architecture standard is designed for:

- Cloudflare Workers
- Hono 5 (`hono` ^5.0.0, ESM only — lihat blok "Hono 5 Standard" di bawah)
- React + Vite
- PostgreSQL accessed by Workers through Cloudflare Hyperdrive
- `pg` and Drizzle ORM's node-postgres driver
- Drizzle ORM
- TypeScript
- Zod
- Vitest
- Cloudflare Workers deployment (manual dulu, GitHub kemudian — lihat Section 41)
- AI-agent-assisted development

The goal is consistency, maintainability, predictable AI-agent behavior, and production-safe development.

## Project-Specific Verification Rule

For routine code changes, do **not** run `npm run build`. Run `npm run typecheck` and the relevant tests instead. Run the build only when the user explicitly requests it or when deployment/package output must be verified. If the deployment command already runs the build, do not run it separately.

### Larangan menjalankan perintah berikut tanpa arahan pengguna

Jangan jalankan perintah berikut **selagi pengguna tidak menyuruhnya secara eksplisit dalam mesej semasa**:

- `npm run build` (termasuk `build:frontend` / `build:backend`)
- `npm test` (termasuk `test:workers` / `test:watch`)
- `npm run dev` (termasuk `dev:local`, `dev:frontend`, `dev:backend`, `preview`)
- `npm run pg:start`

Peraturan ini mengatasi arahan generik dalam fail ini (termasuk Section 30, 66, 68, 69 dan 72) yang menyuruh jalankan test/build, atau mengesyorkan dev server / `pg:start`, sebagai langkah verifikasi rutin. `npm run typecheck` masih boleh dijalankan seperti biasa untuk perubahan kod, melainkan pengguna kata sebaliknya. Jika pengguna minta salah satu perintah di atas dijalankan, barulah jalankannya — dan hanya perintah yang diminta.

## PostgreSQL Is the Source of Truth

PostgreSQL is the only application database and is reached through a Cloudflare Hyperdrive binding (`HYPERDRIVE`) with Drizzle ORM (`drizzle-orm/node-postgres`).

- All application data lives in PostgreSQL: users, auth sessions, password resets, and email verification tokens.
- Reads and writes MUST go through the backend service/repository layers.
- Drizzle schema and migrations are authoritative for the database shape.
- Keep SQL parameterized (`$1`, `$2`, ...). Use PostgreSQL transactions for multi-statement changes and `onConflictDoUpdate` for idempotent upserts.
- Never import `pg` or Drizzle outside repositories, `src/database/client.ts`, `scripts/`, and tests.

```text
HTTP Request
   ↓
Route → Zod Request → Controller → Service → Repository
   ↓
PostgreSQL via Hyperdrive (authoritative)
```

---

## Hono 5 Standard

This project uses **Hono 5** (`hono` ^5.0.0). The official documentation at <https://hono.dev/docs/> is the source of truth for Hono APIs — check it (or <https://hono.dev/llms.txt>) before using an unfamiliar API; do not guess Hono APIs from memory. The v5 breaking-change list is at <https://hono.dev/docs/guides/migrating-to-v5>.

The Laravel-style flow in Section 5 is unchanged: **Route → Zod Request → Controller → Service → Repository**. Hono 5 handler helpers (below) do not replace or bypass those layers.

### ESM only + TypeScript

- `hono` v5 is published as ESM only (no CommonJS build). Keep `tsconfig.json` at `"module": "ESNext"` and `"moduleResolution": "Bundler"` (also valid: `node16`/`nodenext`). `moduleResolution: "node"` cannot resolve subpath imports such as `hono/cookie`.
- Node.js tooling (scripts/tests outside Workers) that loads `hono`: Node `22.12` or later is required for `require()` of ES modules. Cloudflare Workers is unaffected.

### Imports: runtime adapters are separate packages

Runtime adapters are no longer bundled in `hono`. Never import `hono/aws-lambda`, `hono/bun`, `hono/cloudflare-workers`, `hono/deno`, `hono/lambda-edge`, `hono/netlify`, `hono/service-worker`, or `hono/vercel` — install and import the matching `@hono/<runtime>` package instead (see Section 35).

- `hono/cloudflare-pages` is removed with no replacement. This project serves the frontend from Cloudflare Workers static assets — do not reintroduce a Pages adapter.
- `hono/adapter` (`env()`, `getRuntimeKey()`) stays in `hono`.

### Handlers and middleware

- New middleware: prefer `defineMiddleware()` from `hono/handler`, or `factory.defineMiddleware()` when the `Env` already lives in `createFactory()` (see `AppServiceProvider`).
- `createMiddleware()` from `hono/factory` and `factory.createHandlers()` are **deprecated** in v5. Existing usage still compiles — do not churn-refactor it unless the task asks; do not use them in new code.
- `defineHandler()` / `composeHandlers()` from `hono/handler` are **Experimental** in v5 and are **not** this project's default pattern. In particular, `defineHandler` validation failures return `400`, while this project's contract is `422` via `RequestValidator` + `c.req.valid()` (Sections 6 and 13). Use them only with an explicit architecture decision.
- `sign()` / `verify()` from `hono/jwt` remain the JWT standard (Section 11).

### Request and response typing (safer defaults)

- `c.req.json()` returns `Promise<unknown>` in v5 (was `any`). Never treat the result as `any`: pass a type (`c.req.json<{ ... }>()`) or, preferably, read `c.req.valid('json')` after Zod validation. The request body is cached as one source — repeated `c.req.json()` calls return the same object.
- `c.req.query()` / `c.req.queries()` without a key may now contain `undefined` values (`Record<string, string | undefined>`). Narrow values before use, or rely on validated query input from Zod.
- `c.json()` throws a `TypeError` for values that are not JSON-serializable (`undefined`, a function, a symbol). Controllers must always hand `c.json()` a serializable object/array — never pass through a possibly-`undefined` service result unchecked.

### Routing

- Wildcard semantics are identical in every router: a `*` at the end of a segment is a wildcard and may match nothing (`/x*/y` matches `/x/y`); a `*` in the middle of a segment (`/x*y`) is **not** a wildcard; a segment containing only `*` matches exactly one non-empty segment.
- An optional parameter right after a wildcard is unsupported — never register patterns such as `/files/*/:name?`.
- `HEAD` is handled automatically from the matching `GET` handler (body stripped). Do not register dedicated `app.head()` / `app.on('HEAD', ...)` handlers.

### Errors and cookies

- A non-`Error` value thrown from a handler or middleware (string, plain object) now goes to `app.onError()` wrapped in an `Error` — the original value is `err.cause`, and a thrown string also becomes `err.message`. Always throw `Error` subclasses (our `HttpException` family) or `HTTPException`; never throw bare strings/objects expecting them to propagate. The registered handler stays `onError` in `src/app/Exceptions/Handler.ts` (Section 26).
- Signed cookies (`setSignedCookie` / `getSignedCookie` in `hono/cookie`) now include the cookie name in the signature. Cookies issued under v4 fail verification in v5 and must be treated as missing and re-set; keep using the same secret.
- `getSignedCookie()` returns `false` for a present cookie whose signature fails, and `undefined` when no valid signed cookie is present.

### Removed APIs — never use in v4 form

| Removed in v5 | Use instead |
|---|---|
| `app.mount(path, handler)` | `app.all('/path/*', mount(handler))` with `mount` from `hono/mount` |
| `app.fire()` | `fire(app)` from `@hono/service-worker` (not used in this project) |
| `c.req.routePath`, `c.req.matchedRoutes` | `routePath(c)` / `matchedRoutes(c)` from `hono/route` |
| `getColorEnabledAsync()` (`hono/utils/color`) | `getColorEnabled(c.env)` (synchronous) |
| `checkOptionalParameter()` (`hono/utils/url`) | internal — do not import |
| `getQueryStrings()` (`hono/utils/url`) | the `URL` API |
| `UnOfficalStatusCode` (`hono/utils/http-status`) | `UnofficialStatusCode` |
| SSG hook options (`beforeRequestHook`, `afterResponseHook`, `afterGenerateHook`), `SSG_DISABLED_RESPONSE` | `plugins` in `toSSG()`; `X_HONO_DISABLE_SSG_HEADER_KEY` |
| Serve-static `pathResolve` option | — (option removed) |
| Bearer-auth `noAuthenticationHeaderMessage` / `invalidAuthenticationHeaderMessage` / `invalidTokenMessage` | `noAuthenticationHeader.message` / `invalidAuthenticationHeader.message` / `invalidToken.message` |

Also: `timingSafeEqual()` (`hono/utils/buffer`) accepts strings only.

### Testing requests with `app.request()`

When a test sends JSON through `app.request()`, set `Content-Type: application/json` explicitly — otherwise the `json` validator target receives `{}` and validation reads an empty body. Worker integration tests here use `exports.default.fetch(...)` (Section 29); the same header rule applies to `fetch` calls.

### Hono CLI (optional agent tooling — not installed by default)

Hono 5 ships Hono CLI (`@hono/cli`, command `hono`), made for coding agents. It loads the app directly and runs requests through `app.request()` without starting a dev server (see <https://hono.dev/docs/agents/cli>, verified 2026-12-09).

- `@hono/cli` is **not** a project dependency. Do not run `npx @hono/cli agent-init` or install it unless the user explicitly asks (Section 64 Dependency Policy).
- This project's verification standard remains `npm run typecheck` + `npm test` (Project-Specific Verification Rule). If Hono CLI is installed later, run `npx hono --help` first and follow its output.

Global behaviour (from the official docs):

- Commands print JSON to stdout: success `{ "ok": true, "data": ... }` with exit code 0; failure `{ "ok": false, "error": { "code", "message", "suggestions", "docs" } }` with exit code 1. Logs go to stderr. `snapshot` prints batch JSONL lines instead.
- The app file defaults to `src/index.ts` / `src/index.tsx` / `src/index.js` / `src/index.jsx` when `[file]` is omitted. TypeScript and JSX are supported.
- `routes`, `request`, `benchmark`, and `ssg` accept `--plain` for human-readable output instead of JSON.
- In a project with a wrangler config, `c.env` carries the real local bindings (KV, D1, R2, vars) automatically while the app runs on Node.js (`request`, `batch`, `snapshot`, `ssg`); skip with `--no-bindings`. Requires `wrangler` installed in the project. `--runtime workerd` runs the whole app inside workerd with the wrangler config (entry is `main` in the wrangler config, so pass no file). `--runtime vite` sends requests through the project's Vite dev server.
- Install options (only when explicitly requested): `npm install -D @hono/cli` in the project, `npm install -g @hono/cli` globally, or `npx @hono/cli agent-init`.

Commands:

| Command                      | What it does                                                                 |
| ---------------------------- | ---------------------------------------------------------------------------- |
| `hono routes [file]`         | Show routes of the app, resolved from the real app instance (mounted sub-apps and `basePath` expanded). `--verbose` includes middleware; `-e, --external <package>` marks a package external (repeatable). |
| `hono request [path] [file]` | Send one request through `app.request()` (default path `/`). `-X/--method`, `-d/--data` (`@file` reads a file, `@-` reads stdin; a JSON object/array is sent as JSON, anything else as form unless `-H` sets `Content-Type`), `-H/--header` (repeatable), `--trace` (matched routes; suggested on 404), `--compact`, `--no-bindings`, `-w/--watch`, `-o/--output <file>`, `--runtime <node\|bun\|deno\|workerd\|vite>`, `--plain` (raw body like curl; `-i` adds status and headers). App code can also be piped via stdin with `-` as file, with `app` predefined. |
| `hono batch <source> [file]` | Run multiple requests from JSONL in one call, in order, against one app instance (in-memory state and cookies carry between steps). One JSON object per line: `method`, `path`, `body`, `headers`, `expect`, `save`. `expect.status` matches exactly; `expect.body` is a deep partial match. `save` stores a response value by dot path for later steps as `{{id}}`. A step without `expect` passes on any 2xx/3xx and fails on 4xx/5xx; a failed step carries a `diff` line per mismatch. Output has actual status/body per step, `pass` per step, and a `summary` — rerun until `failed` is 0. Flags: `-H` shared header, `--compact` (failed steps and summary only), `--runtime <node\|workerd\|vite>`, `--no-bindings`. |
| `hono browse <path> [file]`  | Load a page, run its JavaScript, fill and click. (No flag details on the docs page — confirm with `hono browse --help` if installed.) |
| `hono snapshot [file]`       | Print current behaviour as batch JSONL lines to stdout (no file written). Paramless GET routes are executed and their actual status/body become the `expect`; a GET route with a param is also executed when the app already showed a path for it. Other param and non-GET routes are printed without `expect` to fill in. One probe line records the response for a path matching no route. Unlike `routes`, it sends real requests, so middleware runs. Capture before a refactor, then rerun with `hono batch` until `failed` is 0. Flags: `--status-only`, `--runtime <node\|workerd\|vite>`, `--no-bindings`. |
| `hono diff`                  | Show what uncommitted changes do to the app. Runs the app at the last commit and as it is now and compares answers; nothing to capture first. `--base <ref>` (default `HEAD`). `changed` lists differing answers (status/body), `added`/`removed` list routes appearing/disappearing. Each side runs in a temporary git worktree with fresh local data (`node_modules` shared, `.dev.vars` copied). |
| `hono benchmark [file]`      | Micro-benchmark routing and handlers via direct `app.request()` calls (no HTTP stack, no network), each run in a fresh process. `-P/--path` (repeatable), `-X`/`-d`/`-H` for `-P` paths, `--duration <ms>` (default `500`), `--warmup <count>` (default `30`), `--hono <version-or-path>` to compare the same app with another Hono version or local checkout. A few percent difference is noise — repeat the run to confirm. |
| `hono ssg [file]`            | Generate static files from the app (like the SSG helper). `-o/--outdir <dir>` (default `static`), `--include <path>` / `--exclude <path>` (`*` matches anything), `--no-bindings`. A page that does not answer 200 is not written and is listed in `skipped` with its status. |
| `hono init`                  | Add a Hono app from a `create-hono` template to the current directory (for existing projects where `npm create hono` cannot be used). `-t/--template` is one of `aws-lambda`, `bun`, `cloudflare-workers`, `deno`, `fastly`, `lambda-edge`, `netlify`, `nextjs`, `nodejs`, `vercel`, `x-basic`; without it the template is detected from files present (e.g. `wrangler.jsonc` → `cloudflare-workers`). `-i/--install` installs dependencies. Existing files are never overwritten (listed in `skipped`); `package.json` is merged with existing values winning except `type: module`. |
| `hono agent-init`            | Tell coding agents in this project to use Hono CLI. Writes a "Hono CLI" block to `AGENTS.md` (or `CLAUDE.md` when only that exists) and adds `@hono/cli` to `devDependencies` using the lockfile package manager; rerunning replaces the block in place. `--no-install` skips adding the dependency. |

### Frontend JSX

The frontend is React + Vite. Do not introduce Hono JSX (`hono/jsx`, `hono/jsx/signal` — experimental Signals) without an explicit decision; `SignalLike` widening of JSX intrinsic attributes is irrelevant while Hono JSX is unused.

---


---

## 1. Core Principles

Every project built using this architecture MUST follow these principles:

1. Keep controllers thin.
2. Keep business logic inside services.
3. Keep all database access inside repositories.
4. Validate all external input with Zod.
5. Never return raw database rows directly to API consumers.
6. Never expose secrets, password hashes, tokens, stack traces, or internal errors.
7. Prefer explicit code over hidden magic.
8. Avoid unnecessary dependencies.
9. Keep frontend and backend responsibilities separate.
10. Every persistent feature must include tests.
11. Never modify unrelated code during a feature change.
12. Never manually edit an already-deployed migration.
13. Production behavior must be reproducible from Git.

---

## 2. Project Initialization from Scratch (Code Baru)

Do NOT copy from existing project folders. Every new project must be coded from scratch with a fresh, clean repository while strictly complying with all architectural SOPs.

### Step-by-Step Initialization

1. **Create Directory and Initialize Git**:

```powershell
mkdir NewProjectName
cd NewProjectName
git init
```

2. **Initialize Base Configuration Files**:
   Create the required root configuration files matching the architectural standards:
   - `package.json` — with scripts and dependencies (`hono`, `drizzle-orm`, `zod`, `react`, `vite`, `@cloudflare/workers-types`, `wrangler`, `vitest`, etc.)
   - `wrangler.jsonc` — Worker name, Hyperdrive binding, compatibility flags, and static assets
   - `tsconfig.json` & `drizzle.config.ts`
   - `vite.config.ts` & `vitest.config.ts`
   - `.env.example` & `.gitignore`
   - `AGENTS.md` & `README.md`

3. **Install Dependencies**:

```powershell
npm install
```

4. **Scaffold Directory Structure & Architecture Layers**:
   Build the backend, frontend, database, and test directories strictly according to the structure defined in Section 4.

5. **Generate Bindings and Verify**:

```powershell
npm run typegen
npm run typecheck
npm test
```

---

## 3. Essential Project Configuration Files

When coding a new project from scratch, ensure these foundational files are defined and configured properly:

| File | Purpose & Configuration |
|------|-------------------------|
| `package.json` | Project identity (`name`, `description`, `version`), standard scripts, and runtime/dev dependencies |
| `wrangler.jsonc` | Worker `name`, bindings (Hyperdrive, KV, R2, DO, AI, Queues), `vars.APP_NAME`, `secrets.required`, `observability.enabled`, and assets configuration |
| `drizzle.config.ts` | PostgreSQL Drizzle configuration pointing to schema (`src/database/schema/index.ts`) and migrations (`src/database/migrations/`) |
| `tsconfig.json` | TypeScript configuration with strict mode and path aliases (e.g. `@/*`) |
| `vite.config.ts` | React + Vite frontend configuration and dev server proxy |
| `vitest.config.ts` | Vitest testing setup for unit tests and Cloudflare Worker integration tests |
| `.env.example` | Template for environment variable keys only (never real secrets) |
| `src/config/app.ts` | Centralized application configuration, URLs, and constants |
| `worker-configuration.d.ts` | Generated Cloudflare environment types (`npm run typegen`) |
| `AGENTS.md` | Architecture rules and SOP documentation for AI coding agents |

---

## 4. Project Structure

```text
NewProjectName/
├── .gitignore
├── .env.example
├── AGENTS.md
├── README.md
├── drizzle.config.ts
├── package.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
├── wrangler.jsonc
├── worker-configuration.d.ts
│
├── scripts/
│   └── setup.ps1
│
├── src/
│   ├── index.ts
│   │
│   ├── app/
│   │   ├── app.ts
│   │   ├── Env.ts
│   │   │
│   │   ├── Controllers/
│   │   │   ├── AuthController.ts
│   │   │   └── UserController.ts
│   │   │
│   │   ├── DurableObjects/
│   │   │   ├── RateLimiter.ts
│   │   │   └── __init__.ts
│   │   │
│   │   ├── Exceptions/
│   │   │   ├── AuthenticationException.ts
│   │   │   ├── AuthorizationException.ts
│   │   │   ├── DuplicateUserEmailError.ts
│   │   │   ├── Handler.ts
│   │   │   ├── HttpException.ts
│   │   │   ├── NotFoundException.ts
│   │   │   └── ValidationException.ts
│   │   │
│   │   ├── Middleware/
│   │   │   ├── Auth.ts
│   │   │   ├── Global.ts
│   │   │   └── RateLimit.ts
│   │   │
│   │   ├── Models/
│   │   │   └── User.ts
│   │   │
│   │   ├── Repositories/
│   │   │   ├── AuthRepository.ts
│   │   │   ├── RateLimitRepository.ts
│   │   │   └── UserRepository.ts
│   │   │
│   │   ├── Requests/
│   │   │   ├── RequestValidator.ts
│   │   │   ├── AuthRequest.ts
│   │   │   └── UserRequest.ts
│   │   │
│   │   └── Services/
│   │       ├── AppServiceProvider.ts
│   │       ├── AuthService.ts
│   │       └── UserService.ts
│   │
│   ├── config/
│   │   └── app.ts
│   │
│   ├── database/
│   │   ├── client.ts
│   │   ├── schema/
│   │   │   └── index.ts
│   │   ├── migrations/
│   │   │   └── *.sql
│   │   └── seeders/
│   │       └── seed.sql
│   │
│   ├── helpers/
│   │   ├── response.ts
│   │   ├── pagination.ts
│   │   └── logger.ts
│   │
│   ├── routes/
│   │   ├── api.ts
│   │   ├── auth.ts
│   │   ├── rate-limit.ts
│   │   ├── users.ts
│   │   └── web.ts
│   │
│   └── frontend/
│       ├── index.html
│       ├── public/                     # Direct public files only
│       │   ├── favicon.ico
│       │   ├── robots.txt
│       │   └── manifest.webmanifest
│       └── src/
│           ├── App.tsx
│           ├── main.tsx
│           ├── index.css
│           │
│           ├── assets/                 # Source assets imported by React/Vite
│           │   ├── images/
│           │   ├── icons/
│           │   ├── logos/
│           │   ├── fonts/
│           │   └── illustrations/
│           │
│           ├── components/
│           │   ├── common/
│           │   ├── forms/
│           │   ├── layout/
│           │   └── ui/
│           │
│           ├── features/
│           │   ├── auth/
│           │   └── users/
│           │
│           ├── hooks/
│           ├── lib/
│           ├── pages/
│           ├── routes/
│           ├── services/
│           ├── types/
│           └── utils/
│
├── dist/                               # Generated by Vite/build; never edit manually
│   ├── index.html
│   └── assets/
│
└── tests/
    ├── app.test.ts
    ├── auth-service.test.ts
    ├── user-service.test.ts
    └── worker.integration.test.ts
```

---

## 5. Mandatory Backend Request Flow

Every persistent feature MUST follow this exact flow:

```text
HTTP Request
   ↓
Route
   ↓
Request Schema / Zod
   ↓
Controller
   ↓
Service
   ↓
Repository
   ↓
Drizzle / pg
   ↓
Hyperdrive
   ↓
PostgreSQL
```

Responses must flow back through safe application resource types.

```text
PostgreSQL row
   ↓
Repository
   ↓
Service mapping
   ↓
Safe Resource
   ↓
Controller
   ↓
API Response
```

Raw database rows MUST NOT be returned directly to controllers or clients when they contain internal fields.

---

## 6. Layer Contracts

### Routes

Routes are responsible only for HTTP route definitions and middleware composition.

Rules:

- One file per resource.
- Use `new Hono<AppEnv>()`.
- Attach middleware at route level.
- Call controller handlers.
- Do not perform business logic.
- Do not import Drizzle.
- Do not import database schema.
- Do not access PostgreSQL directly.
- Do not instantiate repositories manually.
- Do not create service instances directly unless through the approved service provider.

Example:

```ts
routes.get(
  '/:id',
  auth,
  ...UserController.show
)
```

---

### Requests

Every endpoint accepting input MUST have a Zod schema.

Rules:

- One request file per resource or domain.
- Use explicit schemas per action.
- Validate `json`, `param`, `query`, and `header` input.
- Never trust `c.req.json()`, query params, route params or headers without validation.
- Request validation errors return HTTP `422`.

Expected validation response:

```json
{
  "message": "The given data was invalid.",
  "errors": {
    "email": ["Invalid email address."]
  }
}
```

---

### Controllers

Controllers are HTTP adapters only.

Responsibilities:

1. Read validated input.
2. Resolve the required service.
3. Call service method.
4. Convert application output to HTTP response.

Controllers MUST NOT:

- query PostgreSQL;
- import schema tables;
- call Drizzle;
- contain major business rules;
- hash passwords;
- generate raw SQL;
- perform long data transformations.

---

### Services

Services contain business logic.

Rules:

- No Hono `Context` dependency.
- No `Request` or `Response` dependency.
- Accept plain typed values.
- Return plain typed values.
- Enforce business rules.
- Enforce application invariants.
- Map database rows to safe resources.
- Coordinate multiple repositories when needed.
- Throw typed application/domain exceptions.

A service should be reusable outside HTTP.

---

### Repositories

Repositories own persistence logic.

Rules:

- All Drizzle queries belong here.
- All Drizzle and PostgreSQL persistence logic belongs here.
- Return typed database rows or persistence results.
- Use schema inference:

```ts
typeof users.$inferSelect
typeof users.$inferInsert
```

- Do not return HTTP responses.
- Do not depend on Hono Context.
- Throw typed persistence/domain errors when appropriate.

---

### Models

Models define domain-facing types.

A model SHOULD contain:

- raw database row type;
- insert/update types where useful;
- safe API resource type;
- mapping helper when useful.

Sensitive properties such as these MUST NOT appear in public resource types:

```text
passwordHash
refreshTokenHash
secret
internalNotes
privateKey
```

---

## 7. Naming Convention

All projects MUST use one naming convention consistently.

### TypeScript

Classes and components:

```text
PascalCase
UserService
UserRepository
LoginPage
UserCard
```

Variables and functions:

```text
camelCase
currentUser
getUserById
```

Constants:

```text
UPPER_SNAKE_CASE
MAX_LOGIN_ATTEMPTS
DEFAULT_PAGE_SIZE
```

Files containing classes:

```text
PascalCase.ts
UserService.ts
UserRepository.ts
```

Route files:

```text
kebab-case.ts
user-sessions.ts
password-resets.ts
```

React feature folders:

```text
kebab-case
user-profile/
order-history/
```

### Database

Tables:

```text
snake_case plural
users
user_sessions
order_items
```

Columns:

```text
snake_case
created_at
updated_at
user_id
```

Foreign keys:

```text
<singular_resource>_id
user_id
order_id
```

### API Routes

Use plural REST resource names:

```text
/api/users
/api/orders
/api/order-items
```

Avoid verbs unless the endpoint represents an explicit action:

```text
POST /api/auth/login
POST /api/auth/logout
POST /api/orders/:id/cancel
```

---

## 8. Database Rules

The PostgreSQL Drizzle schema is the database source of truth.

Location:

```text
src/database/schema/index.ts
src/database/schema/index.ts
src/database/schema/index.ts    # canonical re-exports
```

Rules:

1. Do not manually change production tables outside migrations.
2. Generate migrations from schema changes.
3. Never manually edit a migration that has already been applied remotely.
4. Never delete an already-deployed migration.
5. If production needs a correction, create a new migration.
6. Keep migrations committed to Git.
7. Review generated SQL before applying remotely.
8. Never run destructive remote migrations casually.
9. Back up/export important production data before risky schema changes.

Workflow:

```powershell
# 1. Update schema
# Edit the relevant declaration in src/database/

# 2. Generate migration
npm run db:generate

# 3. Review generated SQL under src/database/migrations/

# 4. Apply locally
npm run db:migrate

# 5. Run tests
npm test

# 6. Apply to production only after authorization and a verified backup.
#    Template ini tiada skrip db:migrate:remote — point DATABASE_URL at the
#    intended production PostgreSQL only with explicit authorization, e.g.:
#    $env:DATABASE_URL = "postgres://..."  (production target)
#    npm run db:migrate
```

---

## 9. PostgreSQL Setup

PostgreSQL ialah satu-satunya source of truth untuk data aplikasi. Worker berhubung melalui binding Cloudflare Hyperdrive, menggunakan `pg` bersama Drizzle node-postgres (`drizzle-orm/node-postgres`). Hyperdrive mengurus connection pooling di hadapan PostgreSQL.

### 9.1 Local PostgreSQL dan Hyperdrive

Local development menggunakan embedded PostgreSQL di `.pgdata`, pada `127.0.0.1:5432` (port embedded PostgreSQL projek ini; jika port itu digunakan servis lain, tukar port dalam `scripts/pg.mjs`, `wrangler.jsonc` dan `drizzle.config.ts` sekali gus). Database pembangunan ialah `bookingkuih`; database ujian yang berasingan ialah `bookingkuih_test`.

```powershell
npm run pg:start
npm run db:setup
```

Binding `HYPERDRIVE` dalam `wrangler.jsonc` mesti mempunyai `localConnectionString` yang menunjuk ke database local:

```jsonc
{
  "hyperdrive": [
    {
      "binding": "HYPERDRIVE",
      "id": "<hyperdrive-configuration-id>",
      "localConnectionString": "postgres://bookingkuih:bookingkuih@127.0.0.1:5432/bookingkuih"
    }
  ]
}
```

Untuk production/staging, cipta Hyperdrive configuration yang menunjuk ke database environment itu dan letakkan ID sebenar dalam konfigurasi environment. `HYPERDRIVE` ialah binding Worker; jangan letak connection string database production dalam source code, frontend, atau fail contoh.

### 9.2 Sambungan dan skop hayat connection

`connectDb(connectionString)` dalam `src/database/client.ts` menghasilkan `{ db, ready, close }` dan connect secara lazy — socket dibuka pada query pertama, jadi request yang tidak menyentuh database (health check, static assets, auth ditolak) tidak menggunakan connection. Middleware `database` (`src/app/Middleware/Database.ts`) membuka satu client per request melalui `connectDb(c.env.HYPERDRIVE.connectionString)`, menyimpan `db` pada `c.set('db')`, dan sentiasa menutupnya dalam `finally`. Factory service menerima `db` terus daripada middleware (contoh: `userServiceFrom(db)`, `authServiceFrom(db, env)` dalam `AppServiceProvider`).

Workers tidak boleh berkongsi connection I/O merentasi request atau invocation. Jangan simpan `Client` atau `db` global untuk digunakan semula antara request. Queue, cron, dan Durable Object invocation yang memerlukan database mesti buka connection sendiri dengan `connectDb(env.HYPERDRIVE.connectionString)` dan menutupnya dalam `finally`.

### 9.3 Query parameterized dalam Worker

Guna Drizzle ORM dengan parameter PostgreSQL `$1`, `$2`, ... Nilai mesti dihantar berasingan daripada teks SQL — jangan sesekali gabungkan input pengguna ke dalam string SQL:

```ts
const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1)
```

Query `pg` mentah hanya dibenarkan dalam repository dan mesti berparameter. Jangan guna placeholder `?`, gabungkan input pengguna ke dalam SQL, atau interpolasi nama table/column tanpa allowlist tetap.

### 9.4 Migrations dan operasi database

Schema canonical berada di `src/database/schema/index.ts`. Drizzle migrations PostgreSQL dijana ke `src/database/migrations/` (seperti ditetapkan dalam `drizzle.config.ts`).

```powershell
npm run db:generate       # jana migration daripada schema
npm run db:migrate        # apply kepada database local yang dikonfigurasi
npm run db:push           # local prototyping sahaja; jangan guna untuk migration bersama/production
npm run db:studio
```

Semak SQL migration yang dijana sebelum apply. Template ini tiada skrip `db:migrate:remote`; jika tooling remote ditambah kemudian, ia mesti memerlukan target eksplisit (cth. `REMOTE_DATABASE_URL` dan `CONFIRM_REMOTE=bookingkuih`) dengan tiada fallback ke database local. Uji dahulu pada local/test dan dapatkan authorization sebelum operasi production.

### 9.5 Backup dan restore

Backup production wajib dibuat dan disahkan sebelum sebarang migration berisiko atau perubahan destructive, menggunakan procedure backup yang diluluskan untuk production database (contoh: `pg_dump "$DATABASE_URL" --format=custom --file=backup.dump`). Template ini tiada skrip `db:backup`/`db:restore` — jangan commit fail backup, dan jangan anggap dump local sebagai production backup.

Restore memadam/menggantikan data target: ia memerlukan authorization eksplisit, target yang disahkan, dan backup yang telah diuji boleh digunakan. Jangan jalankan restore ke production tanpa kelulusan eksplisit.

### 9.6 Operasi SQL dan data

Untuk query ad hoc, guna Drizzle Studio (`npm run db:studio`) atau client `psql` pada database local/test; template ini tiada skrip `db:query`/`db:stats`. Seed tempatan guna `npm run db:seed` (`scripts/seed.mjs`); jangan anggap seed demo sesuai untuk production, dan jangan seed production tanpa authorization eksplisit.

### 9.7 Tiada arkib legacy dalam template ini

Template ini bermula bersih di atas PostgreSQL/Hyperdrive: `src/database/migrations/` ialah migrations **aktif** (bukan arkib). Tiada binding D1/SQLite dalam `wrangler.jsonc`; satu-satunya binding database ialah `HYPERDRIVE`. Jika projek terhasil kemudian mengekalkan arkib SQLite/D1 lama untuk import sekali sahaja, labelkan dengan jelas sebagai arkib bukan runtime, jangan jalankannya pada mana-mana database, dan jangan bina persistence baharu di atasnya — ikut PostgreSQL/Hyperdrive di bahagian ini.

---

## 10. Environment, Vars, Secrets and Bindings

Environment configuration MUST be separated by purpose.

### Local-only development values

Use ignored `.dev.vars` for local Worker secrets (such as `JWT_SECRET`). Use ignored `.env` only for local tooling variables such as `DATABASE_URL` when needed.

```text
.dev.vars
.env
```

Never commit `.dev.vars` or `.env`.

### Example environment file

Commit:

```text
.env.example
```

It should contain keys only, never real secrets.

Example:

```env
APP_NAME=
APP_URL=
JWT_SECRET=
```

### Cloudflare non-secret variables

Use `vars` in `wrangler.jsonc`.

Example:

```jsonc
{
  "vars": {
    "APP_NAME": "Example App",
    "APP_ENV": "production"
  }
}
```

### Cloudflare secrets

Secrets MUST use Wrangler secret storage:

```powershell
npx wrangler secret put JWT_SECRET
```

Never store production secrets in:

- Git;
- `wrangler.jsonc`;
- source files;
- frontend code;
- `.env.example`.

### Bindings

Bindings seperti:

```text
Hyperdrive
KV
R2
Queues
Durable Objects
Workers AI
Analytics Engine
```

wajib ditype dalam `src/app/Env.ts` (atau guna generated `worker-configuration.d.ts`).

### 10.1 Senarai Binding Cloudflare (Config + Type)

Semua binding diisytihar dalam `wrangler.jsonc`, dan diakses dalam Worker sebagai `env.<BINDING_NAME>`:

#### Hyperdrive (PostgreSQL connection)

```jsonc
{
  "hyperdrive": [
    {
      "binding": "HYPERDRIVE",
      "id": "<hyperdrive-configuration-id>",
      "localConnectionString": "postgres://user:password@127.0.0.1:5432/app_db"
    }
  ]
}
```

Type: `Hyperdrive` binding. Worker code reads `env.HYPERDRIVE.connectionString`; local Wrangler development uses `localConnectionString`. Connect with `pg` and Drizzle node-postgres. Open a request/invocation-scoped connection and close it when the operation completes; Hyperdrive pools connections upstream. Do not persist application data inside a Durable Object.

#### KV (key-value global)

```jsonc
{
  "kv_namespaces": [
    { "binding": "KV", "id": "<namespace-id>" }
  ]
}
```

Type: `KVNamespace`. API: `get()`, `put()`, `list()`, `delete()`.

#### R2 (object storage)

```jsonc
{
  "r2_buckets": [
    { "binding": "BUCKET", "bucket_name": "my-bucket" }
  ]
}
```

Type: `R2Bucket`. API: `get()`, `put()`, `delete()`, `list()`.

#### Queues (messaging)

```jsonc
{
  "queues": {
    "producers": [
      { "queue": "my-queue", "binding": "MY_QUEUE" }
    ],
    "consumers": [
      { "queue": "my-queue", "max_batch_size": 10, "max_batch_timeout": 5 }
    ]
  }
}
```

Producer type: `Queue`. API: `send()`, `sendBatch()`. Consumer guna `queue` handler.

#### Durable Objects

```jsonc
{
  "durable_objects": {
    "bindings": [
      { "name": "MY_DURABLE_OBJECT", "class_name": "MyDurableObject" }
    ]
  }
}
```

Type: `DurableObjectNamespace`. API: `get()`, `getByName()`, `getById()`.

#### Workers AI

```jsonc
{ "ai": { "binding": "AI" } }
```

Type: `Ai`. API: `env.AI.run("@cf/meta/llama-3.1-8b-instruct", { prompt: "..." })`.

#### Secrets (wajib vs optional)

```jsonc
{
  "secrets": {
    "required": ["JWT_SECRET"]
  }
}
```

Wrangler akan fail deploy jika secret required tiada. Setiap secret didaftar via:

```powershell
npx wrangler secret put JWT_SECRET
```

### 10.2 Rujukan Lengkap `wrangler.jsonc`

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "my-app",
  "main": "src/index.ts",
  "compatibility_date": "2025-02-04",
  "compatibility_flags": ["nodejs_compat"],
  "observability": { "enabled": true },
  "vars": { "APP_NAME": "my-app" },
  "secrets": { "required": ["JWT_SECRET"] },
  "hyperdrive": [
    {
      "binding": "HYPERDRIVE",
      "id": "<real-hyperdrive-configuration-id>",
      "localConnectionString": "postgres://user:password@127.0.0.1:5432/app_db"
    }
  ],
  "kv_namespaces": [],
  "r2_buckets": [],
  "queues": {},
  "ai": {},
  "durable_objects": {}
}
```

Selepas ubah `wrangler.jsonc` (bindings/vars), sentiasa jalankan:

```powershell
npm run typegen
```

Supaya `worker-configuration.d.ts` menjana type terkini untuk semua bindings.

### 10.3 Environments and credentials

Local `.pgdata` and `bookingkuih`, test database `bookingkuih_test`, staging, and production PostgreSQL databases MUST remain separate. Test setup and reset helpers may only target the isolated test database. Never point `DATABASE_URL`, `REMOTE_DATABASE_URL`, or restore tooling at production by accident.

Never run a production migration, seed, restore, or destructive SQL without explicit authorization and a verified backup. If remote tooling is added later, it must require an explicit target (e.g. `REMOTE_DATABASE_URL` and `CONFIRM_REMOTE=bookingkuih`) with no implicit/local fallback, and restore tooling must require an explicit confirmation naming the target database.

`JWT_SECRET` is a secret. Store local values in ignored `.dev.vars` and production values with Wrangler secret storage. The current Hyperdrive ID in `wrangler.jsonc` is a local placeholder, not a valid production configuration; replace it with a real Hyperdrive configuration and verify its target before any production deployment.

---

## 11. Authentication Standard

Authentication implementation MUST be explicit and consistent.

Default standard:

- Passwords are stored only as secure password hashes.
- Plain passwords are never logged.
- JWT secrets live in Cloudflare secrets.
- Authentication middleware validates tokens before protected handlers.
- Authorization is separate from authentication.
- Sensitive token information must never be returned unnecessarily.

Recommended access-token payload:

```ts
type AuthTokenPayload = {
  sub: string
  role: string
  iat: number
  exp: number
}
```

Rules:

1. `sub` is the authenticated user ID.
2. Do not place password hashes or sensitive personal data in JWT payloads.
3. Token expiry MUST be configured explicitly.
4. Protected routes MUST use auth middleware.
5. Role checks MUST happen in authorization middleware or service business rules.
6. A user must never be able to access another user's protected data merely by changing an ID parameter.
7. Authentication errors return `401`.
8. Authorization errors return `403`.

Example:

```text
401 = user is not authenticated
403 = user is authenticated but not allowed
```

If refresh tokens are introduced:

- store refresh tokens securely;
- preferably store token hashes rather than plaintext;
- support revocation;
- rotate refresh tokens when appropriate.

---

## 12. Authorization Rules

Authorization must never depend only on frontend controls.

Frontend hiding a button is NOT security.

Every protected action must be enforced on the backend.

Examples:

```text
Admin-only action
Owner-only record access
Manager-or-admin action
User can access own profile only
```

Use explicit policies in services or authorization helpers.

---

## 13. API Response Contract

All API responses MUST follow predictable shapes.

### Single resource

```json
{
  "data": {
    "id": "123"
  }
}
```

### Resource list

```json
{
  "data": []
}
```

### Paginated list

```json
{
  "data": [],
  "meta": {
    "page": 1,
    "perPage": 20,
    "total": 100,
    "lastPage": 5
  }
}
```

### Validation error

```json
{
  "message": "The given data was invalid.",
  "errors": {
    "field": ["Reason."]
  }
}
```

### Not found

```json
{
  "message": "Resource not found."
}
```

### Unauthenticated

```json
{
  "message": "Unauthenticated."
}
```

### Forbidden

```json
{
  "message": "Forbidden."
}
```

### Conflict

```json
{
  "message": "Resource already exists."
}
```

### Unexpected server error

Production:

```json
{
  "message": "Internal server error.",
  "requestId": "..."
}
```

Never return raw stack traces in production.

---

## 14. HTTP Status Codes

Use these conventions:

| Code | Usage |
|------|-------|
| `200` | Successful read/update/action |
| `201` | Resource created |
| `204` | Successful action with no response body |
| `400` | Invalid request outside validation semantics |
| `401` | Unauthenticated |
| `403` | Authenticated but forbidden |
| `404` | Resource not found |
| `409` | Conflict |
| `422` | Validation error |
| `429` | Rate limited |
| `500` | Unexpected server error |

---

## 15. Pagination, Search, Filter and Sort

Use consistent query parameter names.

Default pagination:

```text
?page=1
&perPage=20
```

Search:

```text
?search=yusri
```

Sorting:

```text
?sort=createdAt
&order=desc
```

Filters:

```text
?status=active
?role=admin
```

Rules:

- Default `page`: `1`.
- Default `perPage`: `20`.
- Set a maximum `perPage`, recommended `100`.
- Validate query params with Zod.
- Only allow whitelisted sort columns.
- Never directly interpolate user-provided sort/filter values into raw SQL.

---

## 16. Delete Convention

Default REST behavior:

```text
DELETE /api/resources/:id
```

Successful deletion:

```text
204 No Content
```

Choose deletion strategy per resource:

### Hard delete

Use when permanent deletion is safe and expected.

### Soft delete

Use for important business records when historical/audit recovery matters.

Recommended field:

```text
deleted_at
```

Never implement soft delete inconsistently across repository queries.

---

## 17. Frontend Architecture — React + Vite

React is the standard frontend for this template.

Frontend root:

```text
src/frontend/src/
```

Recommended structure:

```text
src/frontend/src/
├── App.tsx
├── main.tsx
├── index.css
│
├── assets/
│   ├── images/
│   ├── icons/
│   ├── logos/
│   ├── fonts/
│   └── illustrations/
│
├── components/
│   ├── common/
│   ├── forms/
│   ├── layout/
│   └── ui/
│
├── features/
│   ├── auth/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── services/
│   │   └── types.ts
│   └── users/
│
├── hooks/
├── lib/
├── pages/
├── routes/
├── services/
├── types/
└── utils/
```

### Frontend Asset Convention

There are three different asset locations with different purposes:

```text
src/frontend/src/assets/
public/
dist/
```

#### `src/frontend/src/assets/`

This is the default location for application source assets that are imported by React or TypeScript.

Examples:

```text
src/frontend/src/assets/images/
src/frontend/src/assets/icons/
src/frontend/src/assets/logos/
src/frontend/src/assets/fonts/
src/frontend/src/assets/illustrations/
```

Import assets through Vite:

```tsx
import logo from '@/assets/logos/logo.svg'
import heroImage from '@/assets/images/hero.webp'
```

Use this location for most application images, SVGs, fonts, icons and illustrations.

Benefits:

- Vite fingerprints/hash-names generated files;
- unused assets can be excluded from the bundle;
- imports are validated during build;
- cache-busting is handled automatically.

#### `public/`

Use `src/frontend/public/` only for files that must keep a stable direct URL and should not be processed as normal module imports.

Typical examples:

```text
favicon.ico
robots.txt
manifest.webmanifest
public verification files
```

Do not place normal React application images in `public/` by default.

#### `dist/`

`dist/` is generated build output.

It is NOT a source-code or source-asset directory.

Typical output:

```text
dist/
├── index.html
└── assets/
    ├── index-<hash>.js
    ├── index-<hash>.css
    ├── logo-<hash>.svg
    └── image-<hash>.webp
```

Rules:

1. Never manually edit files inside `dist/`.
2. Never use `dist/` as the source location for React assets.
3. `dist/` must be reproducible by running the build command.
4. `dist/` should normally be ignored by Git unless the deployment method explicitly requires committed build artifacts.
5. Cloudflare should serve the generated build output, not `src/frontend/src/`.
6. Source assets belong in `src/frontend/src/assets/`.
7. Direct static public files belong in `src/frontend/public/`.

Default flow:

```text
src/frontend/src/assets/
        ↓
     Vite build
        ↓
dist/assets/
        ↓
Cloudflare serves production assets
```

### Frontend responsibilities

Frontend handles:

- UI rendering;
- client-side state;
- forms;
- API interaction;
- navigation;
- loading states;
- user-facing validation feedback.

Frontend MUST NOT:

- contain database code;
- connect directly to PostgreSQL or any Cloudflare database binding;
- contain secrets;
- enforce security by itself;
- duplicate backend business rules unnecessarily.

---

## 18. React Component Rules

Prefer small, reusable components.

Good:

```text
OrderTable
OrderForm
StatusBadge
DashboardCard
ConfirmDialog
```

Avoid giant pages containing all UI and logic in one component.

Recommended rule:

```text
Page
  ↓
Feature components
  ↓
Reusable UI components
```

Page components should primarily coordinate feature components.

---

## 19. Feature-Based Frontend Structure

Business-domain code should live near its feature.

Example:

```text
features/orders/
├── components/
│   ├── OrderForm.tsx
│   └── OrderTable.tsx
├── hooks/
│   └── useOrders.ts
├── services/
│   └── orderApi.ts
└── types.ts
```

Shared generic UI belongs under:

```text
components/ui/
components/common/
```

Do not put business-specific components inside generic UI folders.

---

## 20. Frontend API Layer

Do not scatter raw `fetch()` calls throughout React components.

Use an API service layer.

Example:

```text
services/api.ts
features/users/services/userApi.ts
```

Example responsibility:

```ts
export async function getUser(id: string) {
  return api.get(`/api/users/${id}`)
}
```

React components call feature services or hooks rather than manually rebuilding API logic.

---

## 21. Frontend Error Handling

Every data-driven page SHOULD handle:

```text
idle
loading
success
empty
error
```

Forms SHOULD handle:

- field validation;
- backend `422` errors;
- disabled submission while submitting;
- visible submission errors;
- success state where appropriate.

Never silently swallow API errors.

---

## 22. Frontend Type Safety

Avoid `any`.

Prefer shared API-facing TypeScript types where practical.

Example:

```ts
export type UserResource = {
  id: string
  name: string
  email: string
}
```

Frontend types represent safe API shapes, not database rows.

---

## 23. Frontend Environment Rules

Only expose variables intentionally safe for browser use.

Never expose:

```text
JWT_SECRET
DATABASE_URL or PostgreSQL credentials
API private keys
private service credentials
```

Frontend-accessible environment values must use the Vite-safe convention where required.

---

## 24. UI Quality Standard

New UI must be:

- responsive;
- accessible;
- visually consistent;
- usable on mobile and desktop;
- free from unnecessary decorative clutter;
- consistent in spacing and typography;
- explicit about loading and error states.

Avoid AI-generated UI patterns that create:

- excessive gradients;
- too many cards;
- meaningless icons;
- huge empty hero sections;
- inconsistent spacing;
- unnecessary animation;
- random colors.

Prefer a professional application UI.

### Prohibited Vibe-Coded Clutter & Anti-Patterns (30 Reasons Your Site Looks Vibe-Coded)

DO NOT use any of these 30 cliché AI/vibe-coded design patterns:

1. **Harsh gradients** — no abrasive multi-stop neon or harsh linear/radial gradient overlays.
2. **Lucide icons** — do not spam default Lucide icons indiscriminately on every single element.
3. **Pure white background** — avoid stark uncalibrated `#ffffff` canvases without contrast, depth, or elevation.
4. **Rainbow coloring** — do not mix disparate, incoherent accent hues without a deliberate brand hierarchy.
5. **Drop shadows** — avoid harsh, heavy, ungrounded drop shadows; use diffuse ambient lighting or subtle borders.
6. **3 feature cards in a row** — avoid cookie-cutter 3-column feature card landing page layouts.
7. **Emojis** — do not use emojis as UI icons or structural heading decoration.
8. **Liquid glass** — avoid gimmicky fluid/liquid glass effects that destroy contrast and legibility.
9. **Em dashes** — avoid overusing em dashes (—) in marketing copy and headlines.
10. **Inter/Geist/Space Grotesk** — avoid generic overused AI startup font stacks; prefer platform system fonts (`system-ui`, `-apple-system`, `SF Pro`).
11. **Colored left stripe** — avoid 3px colored borders on the left side of cards/callouts.
12. **Fake testimonials** — no fictional quote blocks, generated avatars, or filler social proof.
13. **Bento grids** — avoid generic bento-box layouts that serve novelty rather than content hierarchy.
14. **Terminal window** — do not display fake macOS terminal windows with red/yellow/green traffic light dots for non-CLI apps.
15. **“It’s not X, it’s Y”** — avoid cliché marketing headline formulas.
16. **Checkmark bullets** — avoid endless rows of green checkmark bullet points for basic features.
17. **3 pricing tiers** — do not insert copy-pasted 3-tier pricing tables with a highlighted "Most Popular" card when irrelevant.
18. **No real product demos** — do not substitute real, interactive functionality with vague abstract illustrations.
19. **Soft corner radius** — avoid excessively bubbly, pill-blobed cards where precise architectural structure is needed.
20. **Purple and black** — avoid cliché "AI dark mode" purple-and-black gradient palettes.
21. **No skeleton loaders** — do not cause sudden layout shift; always provide smooth skeleton or deliberate loading states.
22. **Radial orbs** — no floating blurry glowing radial balls/orbs in the background.
23. **Dot grids** — no generic dot matrix or mesh canvas patterns.
24. **Sparkle icons** — do not put AI sparkle / magic star icons (✨) across buttons and headers.
25. **Animated arrows** — no bouncing or oscillating CTA arrows.
26. **No TOS** — never omit actual Terms of Service links/provisions.
27. **No privacy policy** — never omit actual Privacy Policy links/provisions.
28. **Hover animations** — avoid gratuitous hover jumps, wobbles, and distracting micro-zooms.
29. **Neon colors** — no abrasive high-saturation neon greens, cyans, or hot pinks.
30. **Basic pastel colors** — avoid washed-out, low-contrast pastel backgrounds.

---

## 25. Logging Standard

Every request SHOULD have a request ID.

Log structured data rather than random strings.

Example:

```json
{
  "level": "error",
  "requestId": "abc123",
  "method": "POST",
  "path": "/api/orders",
  "message": "Failed to create order"
}
```

Never log:

```text
passwords
JWT tokens
refresh tokens
API secrets
private keys
full card/payment data
```

Production errors should be diagnosable using `requestId`.

### 25.1 Observability Cloudflare (Workers)

Enable observability dalam `wrangler.jsonc`:

```jsonc
{
  "observability": { "enabled": true }
}
```

Apabila enabled, logs (`console.log()`) + uncaught exceptions + metadata request auto-ingest ke dashboard Workers Logs.

#### Alat Observability

| Tool | Fungsi | Ketersediaan |
|---|---|---|
| Workers Logs (dashboard) | Auto-ingest, filter, analisa logs | Semua plan |
| `npx wrangler tail` | Real-time logs ke terminal | Semua plan |
| Tail Workers | Custom filter/sampling/transform telemetry | Paid & Enterprise |
| Workers Logpush | Export logs ke destination luaran (R2, dll) | Paid |
| Analytics Engine | Custom business metrics, SQL query | Semua plan |

#### Real-time debugging

```powershell
npx wrangler tail
```

Guna untuk investigate exceptions masa nyata.

#### Workers Metrics

View dalam dashboard: **Workers & Pages** → pilih Worker → Metrics.

Chart penting: Requests (total/success/errors), Subrequests, Wall time, CPU time, Execution duration (GB-seconds), Memory usage (128 MB isolate limit).

Invocation statuses (bukan HTTP status):

```text
Success
Client disconnected
Worker threw exception      → error code 1101
Exceeded resources          → 1102, 1027
Internal error
```

#### Logpush (export logs)

Config:

```jsonc
{
  "logpush": true
}
```

Hantar `workers_trace_events` (metadata + console.log + uncaught exceptions) ke destination luaran. Support filters + sampling. Had: logs + exceptions gabungan 16,384 aksara sebelum dipotong.

#### Rules Observability

- Jangan log: passwords, JWT tokens, refresh tokens, API secrets, private keys, full payment data.
- Setiap error production boleh dikesan guna `requestId`.
- Guna structured JSON logs.

---

## 26. Global Error Handling

All uncaught application exceptions must pass through the global exception handler.

Typed exceptions should map to appropriate HTTP status codes.

Examples:

```text
AuthenticationException → 401
AuthorizationException → 403
NotFoundException → 404
DuplicateResourceException → 409
ValidationException → 422
```

Unexpected exceptions:

```text
500 Internal Server Error
```

In production:

- log the internal error;
- return a safe generic message;
- include `requestId`;
- do not return raw stack trace.

---

## 27. Rate Limiting

Rate-limit sensitive endpoints where appropriate.

Typical candidates:

```text
login
register
password reset
OTP
public write endpoints
expensive search endpoints
```

Rate-limit logic may use:

- Durable Objects (per-user/global coordination — pattern standard dalam `src/app/DurableObjects/`);
- KV where suitable (read-heavy counters dengan eventual consistency acceptable);
- repository-backed persistence;
- Cloudflare platform features.

Rate limiting should return:

```text
429 Too Many Requests
```

### 27.1 Durable Object Rate Limiter Pattern

Durable Object sesuai untuk coordination kuat atau stateful coordination. DO yang perlu membaca atau menyimpan data aplikasi menggunakan repository/service dan `connectDb(this.env.HYPERDRIVE.connectionString)` (ditutup dalam `finally`); jangan gunakan storage dalaman DO sebagai database aplikasi.

```text
Durable Object invocation
   ↓
connectDb(this.env.HYPERDRIVE.connectionString) + close() in finally
   ↓
Repository / service
   ↓
PostgreSQL melalui Hyperdrive
```

Simpan hanya state coordination sementara/in-memory yang memang milik lifecycle DO di situ. Setiap query persistence mesti di-scope dengan owner ID dan authorization yang betul.

---

## 28. CORS and Security Headers

CORS MUST be configured intentionally.

Do not use unrestricted production CORS unless the project explicitly requires it.

Security-related headers should be centrally configured.

Examples to evaluate:

```text
Content-Security-Policy
X-Content-Type-Options
Referrer-Policy
Permissions-Policy
```

Do not blindly copy headers without understanding app requirements.

---

## 29. Testing Strategy

Every persistent feature SHOULD include at least:

1. Service unit tests.
2. Worker/API integration tests.

Repository behavior should be covered where important.

Testing layers:

```text
Unit
  └── Services

Integration
  └── Hono routes + middleware + PostgreSQL

End-to-end
  └── Optional for critical user flows
```

### 29.1 Testing Cloudflare Resources

- **PostgreSQL**: uji semantics SQL, constraints, timestamps, transactions, concurrency, dan Drizzle mapping pada database sebenar; jangan mock SQL semantics. Integration tests guna database berasingan `bookingkuih_test`.
- **Durable Objects**: gunakan `@cloudflare/vitest-pool-workers` dalam `workerd` bersama Hyperdrive test override. DO tests menguji coordination/alarms/WebSockets serta interaksi sebenar dengan PostgreSQL yang diasingkan; reset test database sebelum suite menulis.
- **Workers AI**: local development masih incur usage — rancang test AI pada gating/logic, bukan panggilan model sebenar.
- **Queues**: test producer `send()` dan consumer `queue` handler secara berasingan.

---

## 30. Testing Commands

```powershell
npm run typecheck
npm test
npm run test:workers   # database ujian bookingkuih_test disediakan oleh pg:start
```

Before merging/deploying significant work:

```powershell
npm run typecheck
npm test
npm run build
```

All must pass. Per the Project-Specific Verification Rule at the top, `npm run build` is required only when the user asks for it or deployment/package output must be verified — not for routine changes.

---

## 31. Adding a New Backend Resource

Example resource: `Orders`.

### Step 1 — Schema

Update:

```text
src/database/schema/index.ts
src/database/schema/index.ts   # only for DO-owned relational tables
src/database/schema/index.ts              # canonical re-exports
```

### Step 2 — Migration

```powershell
npm run db:generate
```

Review the generated SQL.

Migration output is `src/database/migrations/`; apply it to local/test and verify before considering a remote change.

### Step 3 — Model

Create:

```text
src/app/Models/Order.ts
```

Include safe resource type.

### Step 4 — Repository

Create:

```text
src/app/Repositories/OrderRepository.ts
```

### Step 5 — Service

Create:

```text
src/app/Services/OrderService.ts
```

### Step 6 — Request Schemas

Create:

```text
src/app/Requests/OrderRequest.ts
```

### Step 7 — Controller

Create:

```text
src/app/Controllers/OrderController.ts
```

### Step 8 — Routes

Create:

```text
src/routes/orders.ts
```

Mount inside:

```text
src/routes/api.ts
```

### Step 9 — Service Provider

Register the service/repository composition in:

```text
src/app/Services/AppServiceProvider.ts
```

### Step 10 — Tests

Add:

```text
tests/order-service.test.ts
```

and Worker integration coverage.

### Step 11 — Verify

```powershell
npm run typecheck
npm test
npm run build
```

---

## 32. Adding a New React Feature

Example feature: `orders`.

Create:

```text
src/frontend/src/features/orders/
├── components/
├── hooks/
├── services/
└── types.ts
```

Then:

1. Create API service functions.
2. Create feature-level hooks where useful.
3. Create reusable feature components.
4. Create/update page.
5. Add route.
6. Add loading state.
7. Add empty state.
8. Add error state.
9. Handle validation errors.
10. Verify responsive behavior.

Do not place all logic directly inside the page component.

---

## 33. Service Provider / Dependency Composition

`AppServiceProvider` is the composition root.

Responsibilities:

- instantiate repositories;
- instantiate services;
- inject required environment bindings;
- expose service factory helpers.

Example conceptual flow:

```text
c.get('db')            # daripada middleware database
   ↓
userServiceFrom(db)
   ↓
new UserRepository(db)
   ↓
new UserService(...)
```

For HTTP requests, the database middleware supplies the request-scoped `db` handle via `c.get('db')`; factory helpers such as `userServiceFrom(db)` and `authServiceFrom(db, env)` compose repositories and services from it. Queue, cron, and Durable Object invocations open their own connection with `connectDb(env.HYPERDRIVE.connectionString)` and close it in `finally`. Controllers should obtain services through these factories.

This prevents random dependency construction throughout the codebase.

---

## 34. TypeScript Rules

TypeScript strictness should remain enabled.

Rules:

- Avoid `any`.
- Avoid unsafe casts.
- Prefer inferred Drizzle types.
- Prefer explicit public return types for service boundaries.
- Never suppress TypeScript errors just to make builds pass.
- Do not add `@ts-ignore` unless there is a documented technical reason.
- Use `unknown` when data is truly unknown, then validate/narrow it.

---

## 35. Import Rules

Backend alias:

```text
@/* → ./src/*
```

Backend example:

```ts
import { UserService } from '@/app/Services/UserService'
```

Frontend alias should point to:

```text
src/frontend/src
```

Do not create confusing aliases that mean different things within the same build context without explicit Vite/Vitest configuration.

---

## 36. Configuration Rules

Application constants belong in:

```text
src/config/app.ts
```

Examples:

```text
APP_NAME
DEFAULT_PAGE_SIZE
MAX_PAGE_SIZE
TOKEN_EXPIRY
```

Secrets do not belong there.

If a value differs by environment, use environment bindings.

---

## 37. Seed Data Rules

Seed files are intended for local/dev/test bootstrap unless explicitly designed for production.

Location:

```text
src/database/seeders/
```

Never put real customer data or production secrets in seeds.

Seeds should be safe to rerun when practical.

---

## 38. Local Development Commands

```powershell
npm run dev
```

Starts embedded PostgreSQL, frontend and backend together. If PostgreSQL is already running, it is reused as-is.

Backend only:

```powershell
npm run dev:backend
```

Frontend only:

```powershell
npm run dev:frontend
```

Build:

```powershell
npm run build
```

The frontend build MUST output production-ready files into:

```text
dist/
```

Recommended Vite behavior:

```text
src/frontend/index.html
        ↓
Vite
        ↓
dist/index.html
dist/assets/*
```

`dist/assets/` is generated automatically from imported JavaScript, CSS, images, fonts and other bundled frontend assets.

Preview:

```powershell
npm run preview
```

---

## 39. Local Development Workflow

Recommended workflow:

```text
Create branch
   ↓
Read existing related code
   ↓
Implement schema/model/repository/service/controller/routes
   ↓
Implement React feature
   ↓
Run local migration
   ↓
Run typecheck
   ↓
Run tests
   ↓
Run build
   ↓
Manual browser verification
   ↓
Commit
```

---

## 40. Git Rules

Recommended branch names:

```text
feature/orders
fix/login-validation
refactor/user-service
```

Commit meaningful units of work.

Do not commit:

```text
.env
node_modules
dist
.pgdata
.backups/
temporary debug files
secrets
build artifacts unless intentionally required
```

Default `.gitignore` should include:

```gitignore
node_modules/
dist/
.env
.dev.vars
.wrangler/
.pgdata/
.backups/
```

If a deployment platform builds from Git, commit the source and let the deployment build `dist/`.

Only commit `dist/` when a specific deployment workflow explicitly requires generated artifacts to live in Git.

---

## 41. Deployment Workflow

Default deployment path (manual — sebelum sambung GitHub):

```text
Local development
   ↓
Typecheck
   ↓
Tests
   ↓
Build
    ↓
Verified production backup  # approved production procedure (e.g. pg_dump)
    ↓
npm run db:migrate          # DATABASE_URL = production, only after explicit authorization
   ↓
npx wrangler deploy         # deploy manual ke Cloudflare
   ↓
Production verification
```

Nota penting:
- Default deployment path: manual (`wrangler deploy`). Sambung GitHub/CI untuk auto deploy hanya selepas aplikasi stabil & terbukti berfungsi (lihat 41.1).
- The current `HYPERDRIVE` ID in `wrangler.jsonc` is a local placeholder (`0000…`); do not deploy this configuration to production until a real Hyperdrive target is configured, migration/import plans are reviewed, and explicit authorization is given.
- If a database-structure change ships with the deploy, review the generated migration, test it on local/test first, and take a verified production backup before applying it to production (Section 8).

For the React frontend, production deployment should build the source first:

```text
src/frontend/
   ↓
npm run build
   ↓
dist/
   ↓
Cloudflare static asset serving
```

Cloudflare deployment configuration should reference the generated `dist/` output where static assets are expected.

For schema changes:

```text
Schema change
   ↓
Generate migration
   ↓
Review migration
   ↓
Apply locally
   ↓
Test
   ↓
Commit migration
   ↓
Apply remote migration using controlled deployment process
   ↓
Deploy compatible application code
   ↓
Verify production
```

For risky schema changes, prefer backward-compatible staged deployment.

Example:

```text
1. Add nullable/new column
2. Deploy code supporting old + new schema
3. Backfill data if necessary
4. Switch application usage
5. Remove old column in a later migration
```

Avoid destructive schema changes and application deployment occurring blindly in one step.

### 41.1 Workers Builds (Git Integration) — Auto Deploy

Cloudflare boleh connect Worker ke GitHub/GitLab repo untuk auto build + deploy pada setiap push.

Konsep penting:

| Konsep | Maksud |
|---|---|
| **Version** | Build Worker yang di-upload. Belum aktif ke production. |
| **Active Deployment** | Version yang sedang melayan trafik production. |
| `wrangler deploy` | Upload version + promote ke Active Deployment. |
| `wrangler versions upload` | Upload version sahaja (tanpa promote). |

Cara sambung (dashboard):
1. **Workers & Pages** → **Create application** → **Import a repository**.
2. Pilih Git account → pilih repo → **Save and Deploy**.
3. Untuk Worker sedia ada: **Settings** → **Builds** → **Connect**.

Aturan penting (caution):
- Nama Worker di dashboard MESTI sama dengan `name` dalam `wrangler.jsonc` di root repo, atau build fail.
- Production branch default deploy command = `npx wrangler deploy`.
- Non-production branch (jika diaktifkan) = `npx wrangler versions upload` (code sahaja, tiada rollout).
- Untuk disable auto-deploy tapi kekal build: deploy command = `npx wrangler versions upload`.

Untuk Container Workers:
- Production branch guna `wrangler deploy` (publish image + rollout).
- Preview URLs tidak dijana untuk Workers dengan Durable Objects (termasuk Containers).

### 41.2 Versions and Deployments Workflow

Workflow selamat untuk production:

```text
1. Deploy version baru (wrangler versions upload)
2. Test version melalui preview URL
3. Promote ke Active Deployment (dashboard atau wrangler deploy)
```

---

## 42. Production Deployment Safety

Before production deployment:

```powershell
npm run typecheck
npm test
npm run build
```

Verify:

- correct Cloudflare account;
- correct Worker name;
- `HYPERDRIVE` points to the intended PostgreSQL environment;
- Hyperdrive configuration ID is real, not the local placeholder;
- local, test, staging, and production database targets are distinct;
- required secrets exist;
- migration has been reviewed;
- production backup has been created and verified using the approved production backup procedure (e.g. `pg_dump`);
- production environment vars are correct.

After deployment verify:

```text
health endpoint
authentication
critical API flow
critical UI page
database write
database read
```

Do not mark production readiness complete until the production data import/cutover has been explicitly planned, authorized, and verified.

Untuk Containers, sahkan juga:

```text
npx wrangler containers list
npx wrangler containers images list
```

---

## 43. Health Endpoint

Every project SHOULD provide a basic health endpoint.

Example:

```text
GET /health
```

Response:

```json
{
  "status": "ok"
}
```

Optionally include safe version/environment metadata.

Do not expose secrets or detailed infrastructure internals.

---

## 44. API Versioning

Do not introduce versioning unless required.

Default:

```text
/api/...
```

If breaking public API compatibility becomes important:

```text
/api/v1/...
```

Avoid premature version complexity for internal applications.

---

## 45. Performance Rules

Avoid premature optimization, but follow sane defaults.

Rules:

- paginate large lists;
- avoid N+1 patterns;
- select only necessary columns where useful;
- index columns used frequently for lookups/filtering;
- avoid expensive processing inside request handlers;
- cache only where correctness allows;
- keep Workers execution lightweight.

Measure before introducing complicated caching architecture.

---

## 46. PostgreSQL Query Rules

All PostgreSQL access and transaction boundaries belong in repositories. Queries should:

- prefer typed Drizzle queries; raw `pg` queries (repositories only) must be parameterized;
- bind values with PostgreSQL `$1`, `$2`, ... placeholders; never use `?` or concatenate user input;
- use `RETURNING` when the operation needs inserted/updated rows;
- use `ON CONFLICT` for safe upserts and duplicate-tolerant writes;
- use `GREATEST(a, b)` / `LEAST(a, b)` for scalar comparisons, not PostgreSQL's aggregate `MAX` / `MIN` syntax;
- store option arrays as `jsonb` and use PostgreSQL `jsonb` operators/functions;
- use explicit PostgreSQL transactions for multi-step atomic work; do not rely on `db.batch`;
- avoid unbounded scans/list queries; paginate and select only the required columns;
- index foreign keys and common history, leaderboard, and money-query filters/orderings;
- use `EXPLAIN ANALYZE` against a safe local/test dataset to verify expensive query plans.

Money amounts are integer sen/cents (never floating-point), and timestamp columns are `timestamp with time zone` values stored in UTC. Do not silently change these persistence/API representations.

Behavior formerly provided by database triggers must be implemented atomically in repository transactions — for example, multi-step completion handlers that write several tables in one repository transaction with guarded conditional updates.

Do not let controllers construct database conditions or execute SQL.

### 46.1 Transactions, locks and idempotency

Repositories own transaction boundaries and must keep all statements in a transaction on the same PostgreSQL connection. Use `SELECT ... FOR UPDATE`, version columns/optimistic checks, or `ON CONFLICT` according to the concurrency invariant; do not assume concurrent Worker invocations are serialized.

For retryable API work and queue consumers, use an idempotency key backed by a unique constraint where duplicate effects are possible. Consumers should retry transient failures with bounded backoff, and acknowledge a queue message only after its database transaction has committed. A failed transaction must roll back before retry; never acknowledge before persistence succeeds.

---

## 47. Background Work

Long or non-critical work SHOULD not block HTTP requests when Cloudflare-native asynchronous tools are appropriate.

Possible options:

```text
Queues
Workflows
Cron Triggers
Durable Objects
```

Do not add them automatically.

Use them only when the feature genuinely requires asynchronous or stateful behavior.

### 47.1 Pilih Tool Background yang Betul

| Tool | Guna bila | API utama |
|---|---|---|
| **Queues** | Kerja background ringan, message-based, perlu guaranteed delivery | `env.QUEUE.send()`, handler `queue()` |
| **Workflows** | Multi-step durable, retry automatik, boleh tahan minit/jam/minggu | `step.do()`, `step.sleep()`, `step.waitForEvent()` |
| **Cron Triggers** | Jadual berkala tetap (contoh: cleanup, report harian) | `scheduled()` handler |
| **Durable Objects** | Perlu state per-instance + coordination masa nyata | RPC methods, in-memory state, PostgreSQL via `connectDb()` |

### 47.2 Workflows (Durable Multi-Step)

Workflows = chain beberapa steps, auto-retry, persist state lama. Untuk:
- data pipelines
- user lifecycle (email automatik, trial expiry)
- human-in-the-loop approval
- AI applications yang memerlukan multi-step

```ts
export class ImageProcessingWorkflow extends WorkflowEntrypoint {
  async run(event: WorkflowEvent, step: WorkflowStep) {
    const imageData = await step.do('fetch image', async () => {
      const object = await this.env.BUCKET.get(event.payload.imageKey);
      return await object.arrayBuffer();
    });

    await step.waitForEvent('await approval', {
      event: 'approved',
      timeout: '24 hours',
    });

    await step.do('publish', async () => {
      await this.env.BUCKET.put(`public/${event.payload.imageKey}`, imageData);
    });
  }
}
```

Kelebihan:
- Durable execution tanpa timeouts.
- Pause untuk external events / approval (`step.waitForEvent`).
- Automatic retries + error handling.
- Sleep / scheduling: `step.sleep()`, `step.sleepUntil()`.

### 47.3 Cron Triggers

Tambahkan `scheduled()` handler:

```ts
export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(handleCleanup(env));
  },
};
```

Config dalam `wrangler.jsonc`:

```jsonc
{
  "triggers": {
    "crons": ["0 0 * * *"]
  }
}
```

---

## 48. Durable Objects

Use Durable Objects only when coordination/state semantics justify them.

Good examples:

```text
WebSocket rooms
real-time games
distributed locking
per-key coordination
strongly coordinated rate limiting
stateful sessions
```

Do not use Durable Objects for ordinary CRUD.

### 48.1 Struktur Fail

```text
src/app/DurableObjects/        # DO classes: coordination, WebSockets, alarms, rate limiting
src/database/schema/index.ts  # PostgreSQL tables used by DO-owned flows
src/database/client.ts         # connectDb() for DO invocations
```

- DO classes implement coordination/stateful runtime behavior; PostgreSQL repositories own persistent application data.
- Use stable owner-scoped names. Contoh: DO per-user dinamakan `user:<numericUserId>`; DO rate limiter dinamakan mengikut kunci yang dikoordinasikan (cth. `rate:<key>`).
- DO tidak terima request Internet terus — mesti melalui Worker.
- Public method pada DO class terdedah sebagai **RPC methods** — boleh dipanggil Worker lain.

### 48.2 Durable Object state and coordination

Durable Objects kekal untuk coordination, WebSockets, timers/alarms, dan in-memory physics/state yang memerlukan satu instance terselaras. Ia bukan tempat untuk persist application data. Jangan gunakan `ctx.storage.sql`, `transactionSync`, atau storage dalaman DO untuk data aplikasi; persist melalui PostgreSQL + Hyperdrive.

Platform-managed DO metadata yang diperlukan oleh alarms dan WebSocket hibernation kekal di bawah Cloudflare runtime. Jangan menggantikan atau memadam metadata platform itu sebagai sebahagian daripada migrasi application data. State transient yang boleh dibina semula boleh tinggal dalam memory DO; state yang perlu survive restart atau digunakan oleh aplikasi mesti disimpan dalam PostgreSQL.

### 48.3 Persistence PostgreSQL daripada Durable Objects

Setiap DO invocation yang perlu database mesti buka connection sendiri dengan `connectDb(this.env.HYPERDRIVE.connectionString)`, gunakan repository/service sedia ada, dan tutup connection dalam `finally`. Kekalkan transaction boundary pada repository, dan skopkan setiap query dengan owner ID. Jangan bawa connection keluar dari callback atau simpan antara invocation.

Contoh nama identity dan scoping:

```text
Per-user DO:  DO name user:<numericUserId>; PostgreSQL rows scoped by user_id
Rate limiter: DO name rate:<key>; counters scoped by the coordinated key
```

`wrangler.jsonc` mengekalkan migration tags sedia ada dengan `new_sqlite_classes` (cth. `v1` untuk `RateLimiter`) kerana kelas DO itu masih wujud. Tag tersebut ialah sejarah lifecycle kelas platform: jangan padam atau ubah migration tag/class hanya kerana application data kini berada di PostgreSQL.

---

## 49. R2

Use R2 for object/file storage.

Examples:

```text
images
documents
exports
receipts
uploads
```

Do not store large binary files inside PostgreSQL.

Store metadata in PostgreSQL and object data in R2 where appropriate.

### 49.1 Detail R2

R2 = object storage zero-egress (tiada caj egress bandwidth).

Cara akses (pilih ikut keperluan):

| Method | Guna bila |
|---|---|
| Workers API | App Worker baca/tulis R2 |
| S3 | Guna SDK S3-compatible dalam app sedia ada |
| CLI | Upload/download/manage dari terminal |
| Dashboard | Manage buckets secara visual |

Config:

```jsonc
{
  "r2_buckets": [
    { "binding": "BUCKET", "bucket_name": "my-bucket" }
  ]
}
```

Workers API:

```ts
// Read
const object = await env.BUCKET.get(key);
if (object === null) { /* not found */ }
const data = await object.arrayBuffer();

// Write
await env.BUCKET.put(key, data, { httpMetadata: { contentType: "image/png" } });

// Delete
await env.BUCKET.delete(key);
```

Features berguna:
- **Location Hints** — petunjuk geografi semasa cipta bucket (akses utama).
- **CORS** — konfigurasi akses dari browser.
- **Public buckets** — dedah bucket terus ke Internet.
- **Bucket scoped tokens** — kawalan akses granular.
- **Event Notifications** — trigger Queues bila objek berubah.

---

## 50. KV

Use KV for read-heavy, eventually consistent data.

Examples:

```text
cache
feature configuration
public lookup data
temporary read-mostly values
```

Do not use KV when strong transactional consistency is required.

### 50.1 Detail KV

KV = key-value global low-latency, edge-cached reads.

Cipta namespace:

```powershell
npx wrangler kv namespace create BINDING_NAME
```

Config:

```jsonc
{
  "kv_namespaces": [
    { "binding": "BINDING_NAME", "id": "<namespace-id>" }
  ]
}
```

Operasi:

```ts
await env.KV.put("key", "value");
const value = await env.KV.get("key");
const allKeys = await env.KV.list();
await env.KV.delete("key");
```

Wrangler CLI:

```powershell
npx wrangler kv key put --binding=BINDING_NAME "key" "value"
npx wrangler kv key get --binding=BINDING_NAME "key" --text
```

Nota development:
- `wrangler dev` guna **local KV** secara default (production data tidak terganggu).
- Untuk connect ke remote: set `"remote": true` dalam binding config.
- Baca key yang belum ditulis lokal = `null`.

---

## 51. Queues

Use Queues for asynchronous work such as:

```text
email sending
webhook delivery
report processing
background notifications
slow integrations
```

HTTP requests should return without waiting for non-critical background work when appropriate.

### 51.1 Detail Queues

Queues = messaging guaranteed delivery, tiada caj egress.

Cipta queue:

```powershell
npx wrangler queues create MY-QUEUE-NAME
```

Nama: 1-63 aksara, hanya huruf/nombor/dash, mula & tamat dengan huruf/nombor. Nama tidak boleh ditukar selepas cipta.

Config producer:

```jsonc
{
  "queues": {
    "producers": [
      { "queue": "MY-QUEUE-NAME", "binding": "MY_QUEUE" }
    ]
  }
}
```

Producer (send):

```ts
await env.MY_QUEUE.send({ url: request.url, method: request.method });
await env.MY_QUEUE.sendBatch([msg1, msg2]);
```

Consumer (terima) — tambah `queue` handler dalam Worker:

```ts
export default {
  async fetch(request, env, ctx): Promise<Response> {
    await env.MY_QUEUE.send({ data: "x" });
    return new Response("Success!");
  },
  async queue(batch, env, ctx): Promise<void> {
    for (const message of batch.messages) {
      console.log("consumed:", JSON.stringify(message.body));
    }
  },
} satisfies ExportedHandler<Env>;
```

Config consumer:

```jsonc
{
  "queues": {
    "consumers": [
      { "queue": "MY-QUEUE-NAME", "max_batch_size": 10, "max_batch_timeout": 5 }
    ]
  }
}
```

- `max_batch_size` (default 10) — call consumer bila batch penuh.
- `max_batch_timeout` (default 5s) — call consumer walaupun tak sampai batch size.
- Satu queue = satu consumer Worker sahaja.
- Message expire default 4 hari.
- **Dead Letter Queues** — redirect messages bila delivery gagal.
- **Pull consumers** — consume dari HTTP di luar Workers.

---

## 52. Cloudflare AI & Advanced Compute (Detail)

Produk tambahan Cloudflare yang boleh diintegrasikan dengan architecture ini bila keperluan wujud. Jangan tambah automatik — tambah hanya bila feature benar-benar memerlukannya.

### 52.1 Workers AI — Serverless Inference

Run LLM dan ML models pada serverless GPUs. Tersedia Free & Paid plans.

- 50+ open-source models: text generation, image classification, object detection.
- Pay-for-what-you-use.
- Boleh dipanggil dari Workers, Pages, atau API Cloudflare.

Config:

```jsonc
{ "ai": { "binding": "AI" } }
```

Senarai model:

```powershell
npx wrangler ai models
```

Contoh (LLM):

```ts
export interface Env { AI: Ai; }

export default {
  async fetch(request, env): Promise<Response> {
    const response = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
      prompt: "What is the origin of the phrase Hello, World",
    });
    return new Response(JSON.stringify(response));
  },
} satisfies ExportedHandler<Env>;
```

Nota: Workers AI local development masih incur usage charges (run models guna akaun Cloudflare).

### 52.2 AI Gateway

Proksi/gerbang untuk kawal AI applications:
- caching
- rate limiting
- request retries
- model fallback
- observability

Sesuai bila app guna banyak AI calls dan perlu kawal kos + kebolehpercayaan.

### 52.3 Vectorize — Vector Database

Vector database global untuk AI semantic search.

Guna bila:
- semantic search
- recommendations
- anomaly detection
- RAG (context + memory untuk LLM)

Integrasi dengan Workers AI (embeddings) + R2/KV/PostgreSQL melalui Hyperdrive (source data). Vectors boleh rujuk images di R2, dokumen di KV, dan profil/data relational di PostgreSQL.

### 52.4 Agents SDK — AI Agents

Build stateful AI agents: durable identity, SQL storage, real-time WebSockets, scheduled tasks, recoverable execution. Scale hingga puluhan juta instances.

Starter:

```powershell
npx create-cloudflare@latest --template cloudflare/agents-starter
cd agents-starter && npm install
npm run dev
```

Komponen:
1. **Communication channels** — chat, voice, email, Slack, webhooks.
2. **Agent harness** — model call, tool selection, response flow.
3. **Agents SDK runtime** — Agent class, state, sessions, routing, WebSockets, scheduling.
4. **Tools** — Browser automation, Sandbox code execution, AI Search, MCP, Payments.

### 52.5 Browser Run — Headless Browser

Headless Chrome di global network untuk automation, scraping, testing, content generation.

- **Quick Actions**: stateless tasks (screenshot, PDF, scrape, Markdown, JSON, crawl) — no code deployment.
- **Browser Sessions**: full control via Puppeteer, Playwright, CDP, Stagehand.

Guna bila:
- screenshot / PDF generation
- web scraping
- web testing / automation
- AI-powered data extraction

### 52.6 Hyperdrive — PostgreSQL access from Workers

Hyperdrive provides a managed connection path and pooling from Workers to PostgreSQL. In this project it is the required route to the application's PostgreSQL source of truth.

- The Worker reads the connection string from `env.HYPERDRIVE.connectionString`.
- Local Wrangler development uses the configured `localConnectionString`.
- Use `pg` + Drizzle node-postgres and the scoped connection lifecycle documented in Section 9.
- Do not create a process-global PostgreSQL connection in a Worker isolate.

Config:

```jsonc
{
  "hyperdrive": [
    {
      "binding": "HYPERDRIVE",
      "id": "<real-hyperdrive-configuration-id>",
      "localConnectionString": "postgres://user:password@127.0.0.1:5432/app_db"
    }
  ]
}
```

The production Hyperdrive ID currently configured in this repository is a local placeholder. Replace it and verify the target database before any production deployment.

### 52.7 Containers — Serverless Containers (Paid plan)

Run kod apa-apa bahasa/runtime sebagai container image. Available on Workers Paid plan.

Guna bila:
- workload resource-intensive (CPU parallel, memory besar)
- perlu full filesystem / runtime spesifik / Linux environment
- apps sedia ada yang diedarkan sebagai container image

```jsonc
{
  "containers": [
    {
      "class_name": "MyContainer",
      "image": "./Dockerfile",
      "max_instances": 5
    }
  ],
  "durable_objects": {
    "bindings": [
      { "class_name": "MyContainer", "name": "MY_CONTAINER" }
    ]
  }
}
```

Nota:
- `wrangler deploy` publish image + rollout.
- `wrangler versions upload` = upload code sahaja (non-production).
- Docker diperlukan hanya bila `image` = Dockerfile path.
- Preview URLs TIDAK dijana untuk Workers dengan Durable Objects.

### 52.8 Pilih Produk Cloudflare — Jadual Suggestion

| Keperluan | Produk |
|---|---|
| Relational data app | PostgreSQL via Hyperdrive |
| Access PostgreSQL from Workers | Hyperdrive + `pg` + Drizzle node-postgres |
| Cache/read-heavy values | KV |
| File/objek besar | R2 |
| State bersama + real-time coordination | Durable Objects; persist application data in PostgreSQL |
| Kerja background | Queues |
| Multi-step durable | Workflows |
| Jadual berkala | Cron Triggers |
| AI inference | Workers AI |
| Semantic search | Vectorize |
| AI agent stateful | Agents SDK |
| Headless browser | Browser Run |
| Video streaming | Stream |
| Imej optimize | Images |
| Live video/voice | Realtime |

---

## 53. API Idempotency

For operations vulnerable to duplicate submissions, consider idempotency.

Examples:

```text
payments
checkout
external webhook processing
bulk imports
order submission
```

Do not add complexity to ordinary CRUD unless needed.

---

## 54. Auditability

Important business actions SHOULD capture audit-relevant metadata where necessary.

Potential fields:

```text
created_at
updated_at
created_by
updated_by
deleted_at
```

Sensitive business systems may require dedicated audit logs.

Do not add audit logging to every table blindly.

Money amounts MUST be stored as integer sen/cents, not floating-point values. Keep conversion to display units at the API/UI boundary.

---

## 55. Date and Time Rules

Store timestamps in a consistent machine-safe format.

Prefer UTC for backend persistence.

Frontend converts to user-local display time.

Do not mix local timezone assumptions inside database logic.

This application stores timestamps as `timestamp with time zone` in UTC (Drizzle `timestamp(..., { withTimezone: true, mode: 'date' })`). Preserve timezone-aware values in reads, writes, queue payloads, and API mappings; do not convert them to naive local timestamps or epoch seconds implicitly.

---

## 56. IDs

Choose one ID strategy per project/resource and keep it consistent.

Possible options:

```text
UUID
ULID
integer autoincrement
```

Do not expose predictable sequential IDs when the domain has a security/privacy reason not to.

Authorization must never rely on IDs being hard to guess.

---

## 57. Validation vs Business Rules

Validation answers:

```text
"Is the input structurally valid?"
```

Service business rules answer:

```text
"Is this operation allowed?"
```

Example:

```text
Zod:
quantity must be a positive integer.

Service:
quantity cannot exceed available stock.
```

Do not push database-backed business rules into Zod schemas.

---

## 58. Repository vs Service Rule

Repository:

```text
How is data stored/retrieved?
```

Service:

```text
What should the application do?
```

Example:

```text
UserRepository.findByEmail(email)

AuthService.login(email, password)
```

Do not turn repositories into business-rule classes.

---

## 59. Controller Size Rule

If a controller action becomes complex, move logic into the service.

A controller should usually read like:

```text
validate
resolve service
call method
return response
```

Not:

```text
validate
query database
branch business rules
calculate totals
send notification
format multiple resources
update another table
return response
```

---

## 60. React State Rules

Prefer local component state for local UI state.

Use feature hooks for reusable async/data logic.

Do not introduce a global state library unless the project genuinely requires it.

Do not add Redux/Zustand/etc. by default.

---

## 61. React Routing

Keep page routing in:

```text
src/frontend/src/routes/
```

Page components belong in:

```text
src/frontend/src/pages/
```

Feature components should not own global route configuration.

---

## 62. Forms

Forms SHOULD:

- validate obvious client-side requirements;
- still rely on backend validation as source of truth;
- map backend `422` errors to fields;
- prevent duplicate submission;
- show submission state.

Frontend validation never replaces backend validation.

---

## 63. Accessibility

UI components SHOULD:

- use semantic HTML;
- have labels for form controls;
- support keyboard navigation;
- preserve visible focus states;
- provide meaningful button labels;
- avoid color-only status indicators.

---

## 64. Dependency Policy

Before adding a dependency, check whether the project can solve the requirement cleanly without it.

AI agents MUST NOT add dependencies merely for convenience.

Before installing a dependency, verify:

1. It solves a real requirement.
2. Existing dependencies do not already solve it.
3. It is compatible with Cloudflare Workers where backend-facing.
4. It does not substantially increase complexity without benefit.

---

## 65. No Architecture Bypass Rule

These are prohibited:

```text
Route → Drizzle
Route → PostgreSQL / pg
Controller → Drizzle
Controller → PostgreSQL / pg
React → PostgreSQL
React → Cloudflare binding
```

Persistent backend code MUST use:

```text
Route
→ Request
→ Controller
→ Service
→ Repository
→ Drizzle / pg
→ Hyperdrive
→ PostgreSQL
```

---

## 66. AI Agent Operating Rules

Every AI coding agent working on this project MUST follow these rules.

### Before editing code

1. Read `AGENTS.md` and architecture SOPs.
2. Inspect the relevant existing files.
3. Identify the existing architecture/pattern.
4. Reuse existing helpers and conventions.
5. Check related tests.
6. Understand the requested scope before modifying files.

### While implementing

1. Follow existing architecture exactly.
2. Do not bypass service/repository layers.
3. Do not introduce a new framework.
4. Do not add dependencies unless required.
5. Do not change unrelated files.
6. Do not rename unrelated code.
7. Do not perform broad refactors unless explicitly requested.
8. Keep controllers thin.
9. Keep React pages composed from smaller components.
10. Preserve public API contracts unless the task requires change.
11. Preserve backward compatibility where reasonable.
12. Add/update tests for changed behavior.

### Before finishing

Run:

```powershell
npm run typecheck
npm test
```

Then ikut Project-Specific Verification Rule: jalankan `npm run build` hanya bila pengguna meminta atau output deploy/package perlu disahkan — jangan jalankan build untuk perubahan rutin, dan jangan jalankan dua kali jika arahan deploy sudah membinanya.

Then report:

```text
Files changed
What changed
Tests added/updated
Commands run
Known limitations
```

---

## 67. AI Agent Prohibited Behaviors

AI agents MUST NOT:

- invent project requirements;
- silently redesign architecture;
- add dependencies without reason;
- disable failing tests;
- delete tests just to make CI pass;
- use `any` to bypass TypeScript;
- use `@ts-ignore` without documented reason;
- expose secrets;
- hardcode production credentials;
- query PostgreSQL or run SQL from controllers;
- put backend logic inside React;
- manually edit already-deployed migrations;
- create unnecessary abstractions;
- refactor unrelated code;
- change API response contracts without requirement;
- replace working code merely because another style is preferred.

---

## 68. AI Agent Feature Checklist

For every new persistent backend feature, confirm:

```text
[ ] Schema updated
[ ] PostgreSQL migration generated under src/database/migrations/
[ ] Migration reviewed
[ ] Migration applied and verified on local/test database
[ ] Model/resource type created
[ ] Repository created/updated
[ ] Service created/updated
[ ] Request validation created
[ ] Controller created/updated
[ ] Route created/updated
[ ] ServiceProvider updated
[ ] Authorization checked
[ ] Unit tests added
[ ] Integration tests added
[ ] Typecheck passes
[ ] Tests pass
[ ] Build passes
```

For React UI:

```text
[ ] Page/feature location follows structure
[ ] API calls use service layer
[ ] Loading state exists
[ ] Empty state exists where relevant
[ ] Error state exists
[ ] Form validation handled
[ ] Backend 422 handled
[ ] Responsive layout checked
[ ] Accessibility basics checked
[ ] No secret exposed to frontend
[ ] App assets stored in `src/frontend/src/assets/`
[ ] `public/` used only for direct/static URL files
[ ] `dist/` not edited manually
[ ] Production build generates `dist/` successfully
```

---

## 69. Pull Request / Review Checklist

Before merging:

```text
[ ] Scope matches requirement
[ ] No unrelated code changed
[ ] Architecture respected
[ ] No direct PostgreSQL/SQL access outside repositories
[ ] Input validated
[ ] Authorization enforced server-side
[ ] Safe resource returned
[ ] Error responses follow contract
[ ] PostgreSQL migration reviewed and applied to the intended non-production target
[ ] Backup created and verified before risky/remote changes
[ ] Tests added or updated
[ ] Typecheck passes
[ ] Tests pass
[ ] Build passes
[ ] No secrets committed
```

---

## 70. Production Readiness Checklist

Before first production release:

```text
[ ] Worker name correct
[ ] HYPERDRIVE binding targets the intended PostgreSQL database
[ ] HYPERDRIVE configuration ID is real, not the local placeholder
[ ] Local, test, staging, and production database targets are separate
[ ] Required secrets configured
[ ] Environment variables correct
[ ] Production migrations reviewed and applied with explicit authorization
[ ] Production backup created and verified
[ ] Production data cutover/import status explicitly verified
[ ] Health endpoint works
[ ] Authentication works
[ ] Authorization tested
[ ] Rate limiting applied where required
[ ] CORS configured intentionally
[ ] Error handling hides stack traces
[ ] Logging contains request IDs
[ ] Critical frontend pages tested
[ ] Mobile layout checked
[ ] Typecheck passes
[ ] Tests pass
[ ] Build passes
[ ] Git working tree clean
```

---

## 71. Recommended `package.json` Scripts

Use the scripts already defined by this repository rather than inventing ad hoc database commands:

```text
dev                    dev:local
dev:frontend           dev:backend
build                  build:frontend        build:backend
preview                deploy
pg:start               pg:stop
db:setup               db:generate
db:migrate             db:push
db:studio              db:seed
typegen                typecheck
test                   test:workers           test:watch
build:cli-template     pack:cli
```

Use only the scripts this repository actually defines (see `package.json`) instead of inventing ad hoc database commands. This template has no `db:migrate:remote`, `db:backup`, `db:restore`, `db:query`, `db:stats`, or stress scripts; if a project adds such tooling later, it must follow the explicit-target/authorization gates in Sections 8–10 (e.g. `REMOTE_DATABASE_URL` + `CONFIRM_REMOTE=bookingkuih`, no local fallback, verified backup before restore).

---

## 72. Definition of Done

A feature is NOT done simply because the code compiles.

A feature is done when:

1. Requirement is implemented.
2. Architecture rules are respected.
3. Input is validated.
4. Business rules are enforced.
5. Authorization is correct.
6. API response contract is correct.
7. React states are handled.
8. Tests cover important behavior.
9. Typecheck passes.
10. Tests pass.
11. Build passes whenever the Project-Specific Verification Rule requires it (user-requested or deployment/package output).
12. No secrets are exposed.
13. No unrelated regressions were introduced.
14. PostgreSQL migrations are reviewed and verified against the intended local/test database.
15. Production changes include an explicit target, authorization, and verified backup.
16. Production deployment implications and any pending data cutover are understood.

---

## 73. Final Architecture Summary

Backend:

```text
Hono Route
   ↓
Zod Request
   ↓
Controller
   ↓
Service
   ↓
Repository
   ↓
Drizzle / pg
   ↓
Hyperdrive
   ↓
PostgreSQL
```

Frontend:

```text
React source + src/assets
   ↓
Vite build
   ↓
dist/
   ↓
Cloudflare static assets

React Page
   ↓
Feature Component / Hook
   ↓
Frontend API Service
   ↓
Hono API
```

Infrastructure:

```text
Cloudflare Workers
├── PostgreSQL          # relational application data, accessed through Hyperdrive
├── Hyperdrive          # Worker-to-PostgreSQL connection pooling
├── Durable Objects     # coordination, WebSockets, alarms and in-memory physics
├── KV                  # read-heavy cache (only when required)
├── R2                  # files/objects
├── Queues              # async work
├── Workflows           # durable multi-step (only when required)
├── Cron Triggers       # scheduled jobs (only when required)
├── Workers AI          # AI inference (only when required)
├── Vectorize           # semantic search (only when required)
└── Workers Builds      # CI/CD Git integration
```

Development:

```text
Read existing code
   ↓
Implement
   ↓
Typecheck
   ↓
Tests
   ↓
Build
   ↓
Verified backup + reviewed migration (only when authorized)
   ↓
npx wrangler deploy (manual; only after real Hyperdrive is configured)
   ↓
Production verification
   ↓
[Selepas stabil] sambung GitHub untuk auto deploy
```

This architecture is the default. Deviations require a clear technical reason.
