# Cloudflare Deploy SOP (Complete)

> SOP rasmi deploy aplikasi ke Cloudflare Developer Platform.
> Sumber: https://developers.cloudflare.com/ — semua produk kategori Build.
> Agent: baca MD ni untuk tahu cara deploy semua produk Cloudflare.
>
> **Nota projek:** aplikasi ini menggunakan PostgreSQL melalui Hyperdrive.
> Panduan penggunaan Hyperdrive untuk projek ini ada di **§5.1** (semakan docs rasmi
> Cloudflare Hyperdrive, 9 Dis 2026). §5.4 hanya ringkasan umum + contoh MySQL.

---

## 1. Pra-Syarat (Semua Produk)

1. Cipta akaun Cloudflare: https://dash.cloudflare.com/sign-up/workers-and-pages
2. Install Node.js `16.17.0` atau lebih baru. Guna version manager (Volta / nvm) untuk elak permission issues.
3. Tool utama = **Wrangler CLI** (dipasang automatik oleh `create-cloudflare`):
   ```powershell
   npm create cloudflare@latest my-app
   ```
4. Login Wrangler (browser OAuth):
   ```powershell
   npx wrangler login
   npx wrangler whoami
   ```
5. Node version manager disyorkan untuk urus versi Node.

### Struktur Fail Projek (dibuat oleh C3)

- `wrangler.jsonc` — fail konfigurasi Wrangler (semua binding & setting di sini)
- `src/index.ts` (atau `.js`) — kod Worker
- `package.json`, `package-lock.json`, `node_modules`
- `worker-configuration.d.ts` — type definitions untuk bindings

### C3 Non-Interaktif (untuk CI)

```powershell
CI=true npm create cloudflare@latest my-app --type=simple --git --ts --deploy=false
```

### C3 dari Git Repo Sedia Ada

```powershell
npm create cloudflare@latest -- --template <SOURCE>
```

`<SOURCE>` boleh: `user/repo`, URL GitHub, `user/repo#branch`, commit hash, Bitbucket, GitLab.
Syarat minimum repo: `package.json` + `wrangler.jsonc` + `src/` dengan worker script.

---

## 2. Workflow Asas (Semua Worker)

### 2.1 Kembangkan secara lokal

```powershell
npx wrangler dev
```

- Buka http://localhost:8787
- Fail utama: `src/index.js`

```js
export default {
	async fetch(request, env, ctx) {
		return new Response("Hello World!");
	},
};
```

- `fetch` handler dipanggil bila Worker terima HTTP request.
- Parameter: `request`, `env` (bindings), `ctx` (context/waitUntil).
- Tambah `scheduled()` handler untuk Cron Triggers.

### 2.2 Deploy ke production

```powershell
npx wrangler deploy
```

- Deploy ke `*.workers.dev` subdomain atau Custom Domain.
- URL preview: `<YOUR_WORKER>.<YOUR_SUBDOMAIN>.workers.dev`
- Jika `523 errors` kali pertama, tunggu seminit, ia settle sendiri.

### 2.3 Testing & Observability

- Test lokal: `npx wrangler dev`
- Logs masa nyata: `npx wrangler tail`
- Metrics & analytics: dashboard Workers

**Enable observability dalam `wrangler.jsonc`:**

```jsonc
{
	"observability": { "enabled": true }
}
```

Selepas ini, Workers logs auto-ingest ke dashboard (Workers Logs).

---

## 3. CI/CD — Workers Builds (Git Integration)

Connect Worker ke GitHub/GitLab untuk auto build + deploy pada setiap push.

### Connect Worker Baru

1. Dashboard → **Workers & Pages** → **Create application** → **Import a repository**
2. Pilih Git account → pilih repo → **Save and Deploy**

### Connect Worker Sedia Ada

1. Dashboard → pilih Worker → **Settings** → **Builds** → **Connect**
2. Push commit ke Git untuk trigger build + deploy.

### Penting (Caution)

- Nama Worker di dashboard **mesti sama** dengan `name` dalam `wrangler.jsonc` di root dir repo, atau build fail.

### Autoconfig

Repo tanpa `wrangler.jsonc`: autoconfig detect framework, create PR untuk configure, generate preview deployment. Selepas merge PR, project sedia deploy.

### Versions & Deployments

- Build berjaya → upload sebagai **version**.
- Jika deploy command `wrangler deploy` → version dipromosikan ke **Active Deployment**.
- Untuk disable auto-deploy tapi kekal build (jadi version sahaja): deploy command = `npx wrangler versions upload`.

### Production vs Non-Production Branch

| Branch | Default deploy command | Kesan |
|---|---|---|
| Production | `npx wrangler deploy` | Upload + activate + (untuk Containers) publish image & rollout |
| Lain (jika diaktifkan) | `npx wrangler versions upload` | Upload code sahaja, tiada rollout |

---

## 4. Bindings — Sambung Resource (Konsep Teras)

**Binding** = cara Worker access resource Cloudflare (KV, R2, AI, dll) melalui `env.<BINDING_NAME>`.

- Nama binding mesti valid JavaScript variable name (contoh: `MY_DB`, `productionDB`).
- Access dalam Worker: `env.<BINDING_NAME>`.
- Bindings diisytihar dalam `wrangler.jsonc`.
- Boleh tambah manual atau automatik melalui dashboard (tab **Bindings**).

---

## 5. Storage & Databases

### 5.1 PostgreSQL melalui Hyperdrive

Aplikasi ini menggunakan PostgreSQL sebagai pangkalan data aplikasi. Hyperdrive menyediakan binding Worker kepada pangkalan data PostgreSQL luaran; Drizzle schema dan migrations kekal sebagai sumber bentuk data yang sah.

**Cipta konfigurasi Hyperdrive untuk pangkalan data sedia ada:**

```powershell
npx wrangler hyperdrive create bookingkuih --connection-string="<POSTGRES_CONNECTION_STRING>"
```

Simpan ID yang dipulangkan dalam `wrangler.jsonc` dan jangan commit connection string atau credentials:

```jsonc
{
	"hyperdrive": [
		{
			"binding": "HYPERDRIVE",
			"id": "<hyperdrive-id>",
			"localConnectionString": "<LOCAL_POSTGRES_CONNECTION_STRING>"
		}
	]
}
```

Dalam Worker, sambungan dicapai melalui `env.HYPERDRIVE.connectionString`. Akses pangkalan data aplikasi hendaklah mengikut lapisan repository/service projek, menggunakan Drizzle dan `src/database/client.ts`; jangan query terus daripada route atau controller.

Jalankan migrations melalui Drizzle dengan `DATABASE_URL` menunjuk ke pangkalan data sasaran:

```powershell
npm run db:generate
npm run db:migrate
```

Untuk pembangunan setempat, gunakan PostgreSQL setempat dan tetapkan `localConnectionString` atau `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE`. Selepas menambah atau menukar binding Wrangler, jana semula types dengan `npm run typegen`.

Panduan penuh penggunaan Hyperdrive untuk projek ini ada dalam §5.1.1 hingga §5.1.13
di bawah. Sumber: dokumentasi rasmi Cloudflare Hyperdrive
(<https://developers.cloudflare.com/hyperdrive/>), disemak 9 Dis 2026.

#### 5.1.1 Apa itu Hyperdrive & bila guna

Hyperdrive ialah perkhidmatan Cloudflare yang mempercepatkan akses Worker kepada
database PostgreSQL/MySQL sedia ada (termasuk yang dihoskan di luar Cloudflare) dengan:

1. **Edge connection setup** — handshake TCP (1 round-trip), rundingan TLS (3) dan
   auth database (3) berlaku antara Worker dan Hyperdrive di edge, bukan merentasi
   Internet ke database asal. Ini mengurangkan 7 round-trip sebelum query pertama.
2. **Connection pooling global** — Hyperdrive mengekalkan pool connection ke database
   asal dalam region paling dekat dengan database itu, dan berkongsi pool itu antara
   Worker invocations. Worker tidak perlu bina connection baharu setiap request.
3. **Query caching (default-on)** — response query read yang layak di-cache di edge
   untuk `max_age` yang dikonfigurasi, mengurangkan beban database asal dan latency.

Hyperdrive tersedia pada pelan **Free dan Paid**. Tiada kod baharu wajib ditulis:
driver dan ORM sedia ada (projek ini: `pg` + Drizzle) digunakan seperti biasa, cuma
connection string ditukar kepada `env.HYPERDRIVE.connectionString`.

**Guna Hyperdrive bila:** aplikasi data relational perlu diakses dari Workers secara
global — users, orders, transactions, auth sessions, dan apa-apa query berjoin/transaksi.
**Jangan guna untuk:** fail/binary besar (guna R2), cache key-value ringkas tanpa SQL
(guna KV), atau state per-instance berkoordinasi (guna Durable Objects). Lihat juga jadual
pilihan storage/database dalam §12.

#### 5.1.2 Prasyarat & keserasian

- Database asal mesti **boleh dicapai secara public** (hostname/IP public + port terbuka)
  dan sokong **TLS**. Hyperdrive tidak sokong IP private/loopback/link-local dan tidak
  sokong connection tanpa TLS (`none`/`prefer` ditolak; guna `require` sebagai default,
  atau `verify-ca`/`verify-full` dengan sijil CA). Rujuk §5.1.11 untuk database private.
- Enjin disokong: PostgreSQL `9.0`–`18.x` dan MySQL `5.7`–`8.x` (termasuk MariaDB),
  self-hosted atau managed (AWS RDS/Aurora, Azure, Google Cloud SQL, Neon, Supabase,
  PlanetScale, CockroachDB, Timescale, Materialize, dll). SQL Server dan MongoDB tidak
  disokong setakat semakan ini.
- Auth PostgreSQL disokong: password (`md5`/clear-text) dan SASL `SCRAM-SHA-256`.
- Driver/PostgreSQL untuk projek ini:
  - `pg` (node-postgres) **v8.16.3 atau lebih baru disyorkan** (projek ini: `^8.23.1`
    dalam `package.json`); untuk TypeScript pasang `@types/pg` v8.13.0+ jika perlu.
  - Drizzle mesti guna **`drizzle-orm/node-postgres`**. Pasangan Drizzle + driver
    **Postgres.js** atas Hyperdrive **tidak disokong** setakat ini — jangan tukar driver
    kepada `postgres` tanpa semak semula docs rasmi.
  - MySQL: `mysql2` v3.13.0+ dengan `disableEval: true` (lihat contoh dalam §5.4).
- **Node.js compatibility wajib** untuk database driver dalam Workers. Projek ini guna
  `"compatibility_date": "2024-11-01"` dengan `"compatibility_flags": ["nodejs_compat"]`
  dalam `wrangler.jsonc` — kekalkan flag ini. (Docs rasmi terkini: untuk
  `compatibility_date` `2026-08-04` dan ke atas, `nodejs_compat` di-enable secara default;
  jangan buang flag sedia ada tanpa naikkan date dan jalankan semula typecheck + tests.)
- Fitur PostgreSQL yang **tidak disokong** atas Hyperdrive: `LISTEN`/`NOTIFY`,
  session-level advisory locks (`pg_advisory_lock` dan kawannya — lock boleh kekal pada
  pooled connection selepas client putus), pengurusan prepared statement peringkat SQL
  (`PREPARE`/`DEALLOCATE`/`EXECUTE`/`DISCARD`), dan perubahan per-session state yang lain.
  Untuk kes sedemikian, guna transaction-level advisory locks dalam explicit transaction,
  atau client direct berasingan tanpa Hyperdrive (docs rasmi).

#### 5.1.3 Cipta konfigurasi & binding

Hyperdrive akan **test-connect** ke database dengan credentials yang diberikan sebelum
konfigurasi dicipta (termasuk query ujian kosong `;` untuk PostgreSQL). Jika test gagal,
betulkan firewall/TLS/credentials dahulu — lihat kod ralat dalam §5.1.12.

Maklumat yang diperlukan: hostname/IP public database, port (PostgreSQL `5432` /
MySQL `3306`), username, password, dan nama database (bukan nama table):

```powershell
npx wrangler hyperdrive create bookingkuih --connection-string="postgres://user:password@HOST:5432/database_name"
```

Flag berguna semasa create/update (Wrangler):

| Flag | Fungsi |
|---|---|
| `--caching-disabled` | Matikan query caching untuk konfigurasi itu (lihat §5.1.6) |
| `--max-age <SECONDS>` | `max_age` cache (default 60 saat, maksimum 3600 saat); tidak boleh digabung dengan `--caching-disabled` |
| `--swr <SECONDS>` | `stale_while_revalidate` (default 15 saat) |
| `--origin-connection-limit <N>` | Soft limit connection Hyperdrive → database asal (lihat §5.1.9) |
| `--binding <NAME>` / `--update-config` | Ikat terus ke `wrangler.jsonc` |

Salin `id` yang dipulangkan ke dalam `wrangler.jsonc`. Binding mesti nama variable
JavaScript yang sah; projek ini guna `HYPERDRIVE`, diakses sebagai
`env.HYPERDRIVE` dalam Worker. Konfigurasi sebenar projek ini (`wrangler.jsonc`):

```jsonc
{
	"compatibility_flags": ["nodejs_compat"],
	"hyperdrive": [
		{
			"binding": "HYPERDRIVE",
			"id": "<hyperdrive-id>",
			"localConnectionString": "postgres://bookingkuih:bookingkuih@127.0.0.1:5432/bookingkuih"
		}
	]
}
```

Nota:

- `id` dalam repo contoh ini ialah placeholder sifar — **ganti dengan ID konfigurasi
  production sebenar** sebelum deploy. Jangan commit connection string production atau
  password database dalam apa-apa fail; credentials origin disimpan dalam konfigurasi
  Hyperdrive di akaun Cloudflare, bukan dalam `wrangler.jsonc`.
- `localConnectionString` hanya untuk pembangunan setempat (lihat §5.1.7). Jangan letak
  credentials production di situ.
- Selepas ubah binding: `npm run typegen` untuk jana semula `worker-configuration.d.ts`,
  kemudian `npm run typecheck`.

#### 5.1.4 Cara guna dalam projek ini (kitar hayat connection)

Peraturan teras (docs rasmi + standard projek): **cipta client baharu dalam handler,
setiap request; jangan simpan `pg.Client`/`Pool` dalam module/global scope.** Workers
tidak benarkan I/O rentas request — client yang disimpan dalam global scope akan jadi
stale dan query seterusnya gagal (`Connection terminated`, `Client has already been
connected`, `Cannot perform I/O on behalf of a different request`, dll). Hyperdrive-lah
yang mengekalkan pool sebenar di edge, jadi mencipta client baharu setiap request adalah
murah.

Dalam projek ini, semua itu dikapsulkan dalam `src/database/client.ts` (`connectDb()`)
dan middleware `src/app/Middleware/Database.ts`. Aliran penuh:

```text
env.HYPERDRIVE.connectionString
  ↓  src/app/Middleware/Database.ts (setiap request)
connectDb(connectionString)       ← satu pg.Client lazy, per request
  ↓
c.set('db', db)                   ← Drizzle (drizzle-orm/node-postgres)
  ↓
Route → Request (Zod) → Controller → Service → Repository → Drizzle
  ↓  finally dalam middleware
close()                           ← client.end() sebelum response dipulangkan
```

```ts
// src/database/client.ts — pola projek (ringkasan)
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Client } from 'pg'

export function connectDb(connectionString: string): DbConnection {
	const client = new Client({ connectionString, connectionTimeoutMillis: 10_000 })
	// ... lazy facade: socket dibuka pada query pertama sahaja ...

	return {
		db: drizzle({ query } as unknown as Client, { schema }),
		ready,
		close: async () => { /* client.end() jika socket sudah dibuka */ },
	}
}
```

```ts
// src/app/Middleware/Database.ts — pola projek (ringkasan)
export const database = createMiddleware<AppEnv>(async (c, next) => {
	const { db, close } = connectDb(c.env.HYPERDRIVE.connectionString)
	c.set('db', db)
	try {
		await next()
	} finally {
		await close()
	}
})
```

Sebab-sebab pola ini wajib dalam projek ini:

- **Lazy connect:** request yang tidak sentuh database (health check, static assets,
  validation error, auth ditolak) tidak membazir connection.
- **Close dalam `finally`:** socket Workers ditamatkan pada akhir request; tutup secara
  graceful sebelum itu supaya `end()` tidak bertukar menjadi socket error.
- **Tiada Pool dalam Worker:** `const pool = new Pool({ connectionString })` dalam module
  state adalah salah — socket tidak kekal antara request dan Pool akan pegang client mati.
  Hyperdrive yang urus pooling; Worker hanya buka satu `Client` pendek per request.
- **Queue consumer:** cipta client sendiri dengan `connectDb()` dan tutup dalam `finally`
  (sama seperti middleware) — jangan kongsi client dengan request HTTP.
- **Akses data hanya melalui Repository:** route/controller tidak boleh query PostgreSQL
  atau import schema Drizzle. Repository guna handle `db` yang disuntik, query
  berparameter (`$1`, `$2`, ...) — jangan interpolasi input pengguna ke dalam SQL.
- Docs rasmi menyatakan `client.end()` tidak wajib untuk client Hyperdrive biasa kerana
  edge connection dibersihkan automatik pada akhir invocation; projek ini tetap tutup
  secara explicit dalam `finally` seperti di atas (kitar hayat socket `pg-cloudflare`).
  Ikut pola projek, jangan cipta pola kedua.

Contoh minimal rasmi (di luar lapisan projek ini — hanya untuk rujukan bentuk API):

```ts
import { Client } from "pg";

export default {
	async fetch(request, env, ctx): Promise<Response> {
		const client = new Client({ connectionString: env.HYPERDRIVE.connectionString });
		await client.connect();
		const result = await client.query("SELECT id, email FROM users WHERE email = $1", [email]);
		return Response.json(result.rows);
	},
} satisfies ExportedHandler<{ HYPERDRIVE: Hyperdrive }>;
```

#### 5.1.5 Connection pooling & transaction mode

- Hyperdrive beroperasi dalam **transaction pooling mode**: satu connection dipinjam
  untuk tempoh satu transaction/query, kemudian dipulangkan ke pool. Satu invocation
  boleh ambil beberapa connection — iaitu, `SET` hanya bertahan dalam transaction/query
  itu sahaja; bila connection kembali ke pool, state di-`RESET`. Jika anda perlu `SET`,
  lakukan dalam transaction yang sama (`BEGIN`/`COMMIT` atau query gabungan) untuk setiap
  kali, dan jangan bergantung pada session state kekal.
- **Transaction mesti pendek.** Connection dipegang sepanjang transaction; transaction
  panjang (terutama yang masukkan panggilan API luaran atau compute berat) akan cepat
  menghabiskan pool dan menyebabkan `Failed to acquire a connection from the pool`.
  Letak hanya query penting dalam transaction; query mudah sebaiknya tanpa transaction
  eksplisit supaya connection boleh dikongsi lebih agresif.
- Tiada had pada bilangan **client connection** serentak dari Workers ke Hyperdrive; had
  hanya pada **origin connections** ke database asal (lihat §5.1.10). Jumlah konfigurasi
  Hyperdrive yang menunjuk ke database yang sama akan menjumlahkan origin connections — kira totalnya.
- Jika Worker membuat **banyak query sequential per request** dan database berada jauh,
  pertimbangkan Workers **Placement** dekat region database (cth `"placement": { "region": "aws:us-east-1" }`
  dalam `wrangler.jsonc`): order-of-magnitude latency turun daripada 20–30 ms/query kepada
  1–3 ms/query. Jika hanya satu query per request, Placement tidak menambah baik kerana
  round-trip tetap berlaku sama ada dekat user atau dekat database.
- Berhati-hati dengan Durable Objects yang pegang DB client lama: setiap client terbuka
  mengambil slot pool Hyperdrive dan boleh menghabiskan pool jika banyak DO pegang lama.
  Tutup bila tidak aktif dan guna timeout.

#### 5.1.6 Query caching — default, had & read-after-write

Query caching **default-on** untuk query read (non-mutating) yang layak. Hyperdrive parse
wire protocol untuk bezakan read vs write; hanya response baca yang di-cache, write tidak.

| Tetapan | Default | Nota |
|---|---|---|
| `max_age` | 60 saat | Maksimum boleh set 3600 saat (1 jam); cache boleh terbuang lebih awal jika jarang digunakan |
| `stale_while_revalidate` | 15 saat | Response stale boleh terus disajikan sekejap semasa revalidation di background |
| Saiz response cache | — | Response > 50 MB tidak di-cache tetapi tetap dipulangkan kepada Worker |

**Hanya fungsi `IMMUTABLE` yang cacheable.** Query yang guna fungsi PostgreSQL kategori
`STABLE` atau `VOLATILE` **tidak akan di-cache**, contohnya `NOW()`, `CURRENT_TIMESTAMP`,
`CURRENT_DATE`, `CURRENT_TIME`, `LOCALTIME`, `RANDOM()`, `LASTVAL()`, dan seumpamanya.
Penyelesaiannya: kira nilai dalam kod aplikasi dan hantar sebagai parameter:

```sql
-- Tidak cacheable (NOW() ialah STABLE)
SELECT * FROM events WHERE created_at > NOW() - INTERVAL '1 hour';

-- Cacheable: kira masa dalam Worker, hantar sebagai $1
SELECT * FROM events WHERE created_at > $1;
```

Juga: jangan guna SQL comments sebagai cache control. Nama fungsi tidak-cacheable dalam
comment (cth `-- NOW()`) boleh menyebabkan query dianggap tidak-cacheable kerana detection
berasaskan text matching; comment biasa pula tidak mengubah cache key dan boleh kongsi
entry yang sama. Elakkan menyebut nama fungsi tersebut dalam teks query langsung.

**Risiko utama — read-after-write stale:** Hyperdrive **tidak** invalidate cache apabila
aplikasi menulis ke database. `SELECT` yang sama boleh menerima result lama sehingga
`max_age` tamat (ditambah tetingkap `stale_while_revalidate`). Pilih strategi ikut kesegaran
yang diperlukan per bacaan:

- Bacaan yang boleh bertolak ansur stale sekejap (public content, katalog produk, search,
  dashboard): guna konfigurasi cache-enabled biasa; turunkan `max_age`/`swr` jika tetingkap
  stale perlu lebih pendek.
- Bacaan yang **mesti fresh** (auth, sessions, permissions, billing state, admin settings,
  bacaan serta-merta selepas write): cipta **konfigurasi Hyperdrive kedua dengan caching
  disabled** terhadap database yang sama, bind sebagai binding berasingan, dan halakan
  bacaan itu melaluinya. Jika ORM/library yang pegang SQL (cth auth library), cipta client
  berasingan untuk binding cache-disabled dan pass client itu kepadanya.

```powershell
# Konfigurasi fresh-read berasingan (cache disabled)
npx wrangler hyperdrive create bookingkuih-fresh --connection-string="<DATABASE_CONNECTION_STRING>" --caching-disabled

# Matikan caching pada konfigurasi sedia ada, atau ubah tempohnya
npx wrangler hyperdrive update <HYPERDRIVE_ID> --caching-disabled
npx wrangler hyperdrive update <HYPERDRIVE_ID> --max-age 30 --swr 5
```

```jsonc
{
	"hyperdrive": [
		{ "binding": "HYPERDRIVE", "id": "<CACHE_ENABLED_ID>" },
		{ "binding": "HYPERDRIVE_CACHE_DISABLED", "id": "<CACHE_DISABLED_ID>" }
	]
}
```

Caching hanya menjejaskan capaian ke database asal; connection pooling dan edge setup
tetap berfungsi walaupun caching dimatikan. Query yang di-cache tetap dikira sama dalam
kuota pricing (lihat §5.1.10). Untuk debug stale read, semak metrics Hyperdrive mengikut
`cacheStatus` (`hit`/`miss`/`disabled`/`uncacheable`) — lihat §5.1.12.

#### 5.1.7 Local development (3 mod)

| Mod | Konfigurasi | Tingkah laku |
|---|---|---|
| **A. Direct local (default projek ini)** | `localConnectionString` dalam `wrangler.jsonc`, atau env var `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_<BINDING_NAME>` | Worker jalan lokal, sambung **terus** ke database (lokal atau remote dengan TLS). Pooling & caching Hyperdrive **tidak** aktif. Env var mengambil precedence jika kedua-duanya di-set. |
| **B. Remote binding** | `"remote": true` pada binding Hyperdrive (perlu Wrangler 4.152.0+) | Worker jalan lokal, tetapi guna konfigurasi Hyperdrive deployed (pooling + caching aktif). Guna konfigurasi ujian — jangan tulis ke database production. |
| **C. Remote penuh** | `wrangler dev --remote` | Seluruh Worker jalan dalam network Cloudflare dengan konfigurasi deployed. `localConnectionString` tidak digunakan. **Awas:** semua writes menyentuh data remote/production sebenar. |

Untuk PowerShell (env var disyorkan supaya credentials tidak masuk git):

```powershell
$env:CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE="postgres://bookingkuih:bookingkuih@127.0.0.1:5432/bookingkuih"
npm run dev:backend
```

Remote database pula mesti sertakan mod TLS jika diperlukan, cth
`postgres://user:password@remote-host:5432/database?sslmode=require`.

**Dalam projek ini:** `npm run pg:start` menjalankan embedded PostgreSQL setempat di
`.pgdata` (`127.0.0.1:5432`, database `bookingkuih` + `bookingkuih_test`), dan
`npm run dev:local` menjalankannya bersama frontend + backend. `localConnectionString`
dalam `wrangler.jsonc` menunjuk ke situ. Integration tests pula guna database ujian
berasingan: `vitest.config.ts` membaca `TEST_DATABASE_URL` dari `.env` dan setkannya
sebagai `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` — suite tests
drop/recreate tables, jadi jangan sekali-kali halakan `TEST_DATABASE_URL` ke database
development/production.

#### 5.1.8 Migrations — guna DATABASE_URL direct, bukan Hyperdrive

Migrations dan seed dijalankan oleh **Drizzle Kit di luar Worker** terhadap connection
direct ke database sasaran melalui `DATABASE_URL` (lihat `drizzle.config.ts` dan
`.env.example`) — bukan melalui `env.HYPERDRIVE.connectionString`:

```powershell
npm run db:generate   # jana SQL daripada schema Drizzle (src/database/schema/index.ts)
npm run db:migrate    # apply ke DATABASE_URL — untuk production, halakan ke DB production
```

Connection string direct untuk provider managed biasanya perlukan `?sslmode=require`.
Aliran deploy: generate → review SQL → migrate lokal → tests → migrate production →
deploy Worker (lihat §41 dalam `AGENTS.md`). Jangan edit migration yang sudah applied;
cipta migration baharu untuk correction.

#### 5.1.9 Operasi harian: CLI, tune pool & rotate credentials

Wrangler commands untuk konfigurasi Hyperdrive (akaun remote sahaja):

```powershell
npx wrangler hyperdrive list
npx wrangler hyperdrive get <HYPERDRIVE_ID>
npx wrangler hyperdrive create <NAME> --connection-string="<DATABASE_CONNECTION_STRING>"
npx wrangler hyperdrive update <HYPERDRIVE_ID> --caching-disabled
npx wrangler hyperdrive delete <HYPERDRIVE_ID>
```

**Tune connection pool** — saiz pool origin boleh diubah tanpa resend credentials:

```powershell
npx wrangler hyperdrive update <HYPERDRIVE_ID> --origin-connection-limit=<MAX_CONNECTIONS>
```

Amalan terbaik rasmi: mula dengan nilai rendah dan naikkan secara beransur mengikut
metrics; jangan melebihi had maksimum connection database asal; tetapkan **lebih rendah
daripada had database asal** kerana limit Hyperdrive ialah *soft limit* (Hyperdrive mungkin
buat connection tambahan semasa network failure demi availability); jika ada berbilang
konfigurasi ke database yang sama (cth cache-enabled + cache-disabled), kira **total
kesemua konfigurasi**. Minimum pool ialah 5 connections. Dashboard: **Storage & databases
→ Hyperdrive** → pilih konfigurasi → **Settings** → **Origin connection limit**.

**Rotate credentials** — dua cara:

1. Cipta konfigurasi baharu dengan credentials baharu, update `id` dalam `wrangler.jsonc`,
   redeploy (cara ini boleh rollback dan boleh migrate beransur — disyorkan).
2. Update konfigurasi sedia ada: `npx wrangler hyperdrive update <ID> --origin-host <HOST>
   --origin-user <USER> --origin-password <PASSWORD> --database <DB> --origin-port <PORT>`
   (guna flag individu, atau `--connection-string` penuh).

Nota: update konfigurasi **tidak** purge cache dan tidak meruntuhkan pool sedia ada;
connection baharu akan guna maklumat baharu. Untuk drain pool serta-merta, restart pool
dari dashboard Hyperdrive. Credential rotation juga mesti dikemas kini di provider database.

#### 5.1.10 Had & harga (semakan 9 Dis 2026)

| Perkara | Free | Paid |
|---|---|---|
| Konfigurasi Hyperdrive per akaun | 10 | 100 |
| Origin connections per konfigurasi | ~20 | Hingga 1,500 (Limits page); soft limit |
| Timeout connection awal / idle | 15 saat / 10 minit | Sama |
| Tempoh maksimum satu query (statement) | 60 saat (query melebihi ini ditamatkan) | Sama |
| Database queries | 100,000 / hari, reset 00:00 UTC | Unlimited |

Lain-lain: username dan nama database maksimum 63 bytes (had PostgreSQL); query
cached atau tidak, read atau write, dikira sama dalam kuota; tiada caj egress; pooling
dan caching termasuk dalam pelan Workers tanpa caj tambahan. Had per-configuration
yang boleh di-set melalui flag `--origin-connection-limit` mungkin lebih rendah daripada
angka Limits di atas mengikut versi Wrangler — semak `wrangler hyperdrive create --help`
dan halaman Limits semasa di <https://developers.cloudflare.com/hyperdrive/platform/limits/>
sebelum bergantung pada satu nilai. Had provider database asal (cth Neon/AWS) tetap
berkuat kuasa — Hyperdrive tidak menggantikannya.

#### 5.1.11 Keselamatan, TLS & database private

- **Jangan commit secrets:** password database, connection string production, dan
  `localConnectionString` production tidak boleh masuk git. Simpan dalam `.env`/process
  env setempat sahaja; konfigurasi Hyperdrive di akaun Cloudflare yang pegang credentials
  origin (password ialah write-only — API tidak memulangkan semula).
- **TLS wajib:** Hyperdrive sentiasa guna TLS. Default PostgreSQL `require` (sijil
  divalidasi berdasarkan WebPKI); `verify-ca`/`verify-full` perlukan sijil CA yang betul.
  Ralat handshake sijil bermaksud CA/hostname tidak sepadan — semak semula endpoint.
- **Firewall:** benarkan capaian dari Internet awam kepada port database (Hyperdrive
  connect dari public IP). IP private (`10.x`, `192.168.x`, loopback) **tidak** boleh
  dicapai terus (kod ralat `2009`). Jika database dalam VPC/network private, guna
  sambungan private rasmi: **Workers VPC + Cloudflare Tunnel** (disyorkan) atau Tunnel +
  Access — lihat
  <https://developers.cloudflare.com/hyperdrive/configuration/connect-to-private-database-vpc/>
  dan <https://developers.cloudflare.com/hyperdrive/configuration/firewall-and-networking-configuration/>.
- **Least privilege:** user database khusus untuk Hyperdrive dengan permission read/write
  pada database aplikasi itu sahaja (test create-config akan gagal jika user tidak boleh
  query — kod `2016`). Jangan guna superuser/provider admin.
- **Jangan dedahkan connection string Hyperdrive kepada client/browser:** ia hanya untuk
  Worker server-side melalui binding; frontend tidak pernah akses database terus.

#### 5.1.12 Troubleshooting

Semasa `create`/`update`, Hyperdrive test-connect dan jalankan query ujian `;`
PostgreSQL. Kod ralat lazim:

| Kod | Maksud | Betulkan |
|---|---|---|
| `2008` | Hostname tidak dapat resolve | Semak ejaan & wujud dalam public DNS |
| `2009` | Hostname resolve ke IP bukan public (private/loopback) | Guna IP/hostname public atau sambungan private VPC/Tunnel (§5.1.11) |
| `2010` | Tidak dapat route ke host:port | Semak DNS public, ejaan hostname dan port |
| `2011` | Connection refused | Firewall/ACL menolak — benarkan capaian public Internet ke port database |
| `2012` | TLS tidak disokong database | Enable TLS/SSL pada database (Hyperdrive perlukan TLS) |
| `2013` | Credentials tidak sah | Semak username (wujud) dan password (case-sensitive) |
| `2014` | Nama database tidak wujud | Nama **database** (bukan table) mesti tepat |
| `2016` | Test query gagal | User Hyperdrive mesti ada permission read/write pada database itu |

Ralat runtime yang kerap:

| Gejala / mesej | Punca & tindakan |
|---|---|
| `Failed to acquire a connection from the pool.` | Pool exhausted — transaction/query terlalu lama pegang connection. Pendekkan transaction, keluarkan panggilan luaran dari transaction, semak origin limit (§5.1.5, §5.1.9) |
| `Server connection attempt failed: connection_refused` | Firewall/ACL menolak, atau had connection provider asal terlebih. Semak firewall dan metrics connection database asal |
| Read lama selepas write (stale) | Query caching menyajikan bacaan lama (§5.1.6) — semak `cacheStatus` dalam metrics; guna binding cache-disabled untuk bacaan fresh |
| Query tidak di-cache | Ada fungsi `STABLE`/`VOLATILE` (`NOW()`, `RANDOM()`, dll) atau namanya dalam SQL comments — kira nilai dalam kod dan hantar sebagai parameter |
| `Connection terminated`, `Client has already been connected`, `Cannot use a pool after calling end on the pool` | Client/Pool disimpan dalam global scope atau diguna semula rentas request — cipta `Client` baharu dalam handler setiap request (§5.1.4) |
| `Uncaught Error: No such module "node:<module>"` | Flag `nodejs_compat` tiada/tidak aktif — semak `compatibility_flags` (§5.1.2) |
| `Code generation from strings disallowed for this context` (MySQL) | `mysql2` guna `eval()` — set `disableEval: true` (lihat §5.4) |

Dashboard Hyperdrive menyediakan metrics query volume, latency, nisbah cache hit dan saiz
pool per konfigurasi — guna itu dahulu untuk bezakan masalah caching vs pooling vs database
asal sebelum menukar konfigurasi.

#### 5.1.13 Checklist production & rujukan rasmi

Checklist Hyperdrive sebelum deploy production:

- [ ] Konfigurasi production dicipta (`wrangler hyperdrive create`) dan `id` sebenar
      dimasukkan dalam `wrangler.jsonc` (bukan placeholder), kemudian `npm run typegen`.
- [ ] Database asal public + TLS aktif, firewall membenarkan Hyperdrive, user database
      least-privilege dengan permission read/write pada database aplikasi sahaja.
- [ ] Keputusan caching dibuat per bacaan: bacaan fresh (auth/session/permission/billing)
      melalui binding cache-disabled jika disentuh oleh konfigurasi cache-enabled (§5.1.6).
- [ ] `--origin-connection-limit` ditetapkan di bawah had connection database asal,
      dengan kiraan total jika berbilang konfigurasi ke database sama.
- [ ] Migrations production applied melalui `DATABASE_URL` direct (`npm run db:migrate`)
      dan disemak dalam `src/database/migrations/`.
- [ ] Tiada connection string/password production dalam git; `localConnectionString`
      hanya credentials lokal.
- [ ] `npm run typecheck` dan `npm test` lulus; semakan manual satu aliran baca + satu
      aliran tulis melalui Worker deployed.

Rujukan rasmi (semakan 9 Dis 2026):

- Gambaran Hyperdrive: <https://developers.cloudflare.com/hyperdrive/>
- Getting started: <https://developers.cloudflare.com/hyperdrive/get-started/>
- Cara Hyperdrive berfungsi (pooling + caching): <https://developers.cloudflare.com/hyperdrive/concepts/how-hyperdrive-works/>
- Connection lifecycle: <https://developers.cloudflare.com/hyperdrive/concepts/connection-lifecycle/>
- Query caching: <https://developers.cloudflare.com/hyperdrive/concepts/query-caching/>
- Local development: <https://developers.cloudflare.com/hyperdrive/configuration/local-development/>
- Tune connection pool: <https://developers.cloudflare.com/hyperdrive/configuration/tune-connection-pool/>
- Rotate credentials: <https://developers.cloudflare.com/hyperdrive/configuration/rotate-credentials/>
- Contoh Drizzle + PostgreSQL: <https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-drivers-and-libraries/drizzle-orm/>
- CLI commands: <https://developers.cloudflare.com/hyperdrive/reference/cli-commands/>
- Database & fitur disokong: <https://developers.cloudflare.com/hyperdrive/reference/supported-databases-and-features/>
- Limits: <https://developers.cloudflare.com/hyperdrive/platform/limits/> ·
  Pricing: <https://developers.cloudflare.com/hyperdrive/platform/pricing/>
- Troubleshoot: <https://developers.cloudflare.com/hyperdrive/observability/troubleshooting/>
- Index penuh docs (untuk agent): <https://developers.cloudflare.com/hyperdrive/llms.txt>

### 5.2 KV — Key-Value Global

Storan key-value low-latency, edge-cached reads. Sesuai: cache API response, user preferences, auth tokens. Read-heavy workloads.

**Cipta namespace:**

```powershell
npx wrangler kv namespace create USERS_NOTIFICATION_CONFIG
```

**Config `wrangler.jsonc`:**

```jsonc
{
	"kv_namespaces": [
		{
			"binding": "USERS_NOTIFICATION_CONFIG",
			"id": "<BINDING_ID>"
		}
	]
}
```

**Operasi KV (Wrangler):**

```powershell
npx wrangler kv key put --binding=USERS_NOTIFICATION_CONFIG "user_1" "enabled"
npx wrangler kv key get --binding=USERS_NOTIFICATION_CONFIG "user_1" --text
# remote: tambah --remote
npx wrangler kv key put --binding=USERS_NOTIFICATION_CONFIG "user_1" "enabled" --remote
```

**Operasi KV (Worker):**

```ts
await env.USERS_NOTIFICATION_CONFIG.put("user_2", "disabled");
const value = await env.USERS_NOTIFICATION_CONFIG.get("user_2");
const allKeys = await env.USERS_NOTIFICATION_CONFIG.list();
await env.USERS_NOTIFICATION_CONFIG.delete("user_2");
```

**REST API (external app):**

```powershell
curl https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/storage/kv/namespaces/$NAMESPACE_ID/values/$KEY_NAME \
	-X PUT -H "X-Auth-Email: $CLOUDFLARE_EMAIL" -H "X-Auth-Key: $CLOUDFLARE_API_KEY" \
	-d '{"value": "Some Value"}'
```

Nota:
- `wrangler dev` guna local KV secara default (data production tidak terganggu). Set `"remote": true` dalam binding untuk connect ke production.
- Deployment: `npm run deploy` → URL `kv-tutorial.<YOUR_SUBDOMAIN>.workers.dev`.

### 5.3 R2 — Object Storage

Simpan data unstructured tanpa egress bandwidth fees.

**Persediaan:** Dashboard → Storage & databases → R2 → Overview (perlu R2 subscription, ada free tier bulanan).

**Cara access (pilih satu):**

| Method | Guna bila |
|---|---|
| Workers API | App Worker baca/tulis R2 |
| S3 | Guna SDK S3-compatible dalam app sedia ada |
| CLI tools | Upload/download/manage dari terminal |
| Dashboard | Manage buckets & objects dalam browser |

**Config `wrangler.jsonc`:**

```jsonc
{
	"r2_buckets": [
		{
			"binding": "BUCKET",
			"bucket_name": "my-bucket"
		}
	]
}
```

**Guna dalam Worker:**

```ts
const object = await env.BUCKET.get(event.payload.imageKey);
const data = await object.arrayBuffer();
await env.BUCKET.put(`public/${key}`, data);
```

Fitur penting: Location Hints, CORS, Public buckets, Bucket scoped tokens.

### 5.4 Hyperdrive — Akselerasi DB Luar

Ubah regional database (Postgres/MySQL) menjadi globally distributed. Sokong AWS, Google Cloud, Azure, Neon, PlanetScale, CockroachDB, Timescale. Tak perlu tulis kod baru.

> **Panduan penuh untuk projek ini ada di §5.1** (PostgreSQL melalui Hyperdrive:
> cipta konfigurasi, kitar hayat client per-request dalam `src/database/client.ts`,
> connection pooling, query caching & read-after-write, local development,
> migrations, had/harga, keselamatan, troubleshooting dan checklist production).
> Seksyen ini hanya ringkasan umum + contoh bentuk API, termasuk MySQL yang tidak
> digunakan oleh projek ini. Ikut §5.1 jika bercanggah dengan contoh di bawah.

**Config `wrangler.jsonc`:**

```jsonc
{
	"compatibility_flags": ["nodejs_compat"],
	"hyperdrive": [
		{
			"binding": "HYPERDRIVE",
			"id": "<YOUR_HYPERDRIVE_ID>",
			"localConnectionString": "<LOCAL_CONNECTION_STRING>"
		}
	]
}
```

**PostgreSQL:**

```ts
import { Client } from "pg";

export default {
	async fetch(request, env, ctx): Promise<Response> {
		const client = new Client({ connectionString: env.HYPERDRIVE.connectionString });
		await client.connect();
		const result = await client.query("SELECT * FROM pg_tables");
		return Response.json(result.rows);
	},
} satisfies ExportedHandler<{ HYPERDRIVE: Hyperdrive }>;
```

**MySQL (perlu `disableEval: true`):**

```ts
import { createConnection } from "mysql2/promise";

export default {
	async fetch(request, env, ctx): Promise<Response> {
		const connection = await createConnection({
			host: env.HYPERDRIVE.host, user: env.HYPERDRIVE.user,
			password: env.HYPERDRIVE.password, database: env.HYPERDRIVE.database,
			port: env.HYPERDRIVE.port, disableEval: true,
		});
		const [results] = await connection.query("SHOW tables;");
		return Response.json({ results });
	},
} satisfies ExportedHandler<{ HYPERDRIVE: Hyperdrive }>;
```

Query Caching: default-on untuk query read yang layak cache (`max_age` default 60 saat,
`stale_while_revalidate` 15 saat). Write tidak di-cache dan cache tidak di-invalidate
apabila aplikasi menulis — bacaan yang mesti fresh perlukan konfigurasi Hyperdrive kedua
dengan caching disabled. Perincian penuh, had keboleh-cachean fungsi SQL, dan contoh
binding berganda ada di §5.1.6. Contoh PostgreSQL di atas ialah bentuk API rasmi paling
minimum; dalam projek ini query dibuat melalui Repository sahaja dan client ditutup
dalam `finally` (lihat §5.1.4) — jangan pulangkan raw rows terus kepada client API.

### 5.5 Durable Objects — Stateful Compute + Storage

Gabungan compute + storage: setiap DO ada globally-unique name + durable storage (strongly consistent). Untuk koordinasi multi-client: collaborative editing, chat, multiplayer, live notifications. SQLite storage sekarang di Free plan.

**Cipta projek:** template `Worker + Durable Objects`.

**Definisi DO class (SQL API):**

```ts
export class MyDurableObject extends DurableObject<Env> {
	constructor(ctx: DurableObjectState, env: Env) { super(ctx, env); }

	async sayHello(): Promise<string> {
		let result = this.ctx.storage.sql
			.exec("SELECT 'Hello, World!' as greeting").one();
		return result.greeting;
	}
}
```

**Panggil dari Worker:**

```ts
export default {
	async fetch(request, env, ctx): Promise<Response> {
		const stub = env.MY_DURABLE_OBJECT.getByName(new URL(request.url).pathname);
		const greeting = await stub.sayHello();
		return new Response(greeting);
	},
} satisfies ExportedHandler<Env>;
```

**Config bindings + exports:**

```jsonc
{
	"durable_objects": {
		"bindings": [
			{ "name": "MY_DURABLE_OBJECT", "class_name": "MyDurableObject" }
		]
	},
	"exports": {
		"MyDurableObject": { "type": "durable-object", "storage": "sqlite" }
	}
}
```

**Deploy:**

```powershell
npx wrangler dev
npx wrangler deploy
```

Nota:
- DO tidak terima request dari Internet terus — mesti melalui Worker.
- RPC methods: public method pada class DO boleh dipanggil Worker lain.

#### SQLite Storage dalam Durable Objects

Setiap DO boleh ada **private SQLite database** (storage backend `"sqlite"`) — akses hanya oleh DO itu sendiri.

- SQLite storage + Storage API (`ctx.storage.sql`) telah **GA** (bukan lagi beta).
- SQLite-backed DO kini tersedia di **Workers Free plan** (dengan had tertentu, rujuk pricing/limits).
- Setiap DO instance = satu SQLite DB sendiri, jadi tiada contention antara instances.
- Transactional, strongly consistent, serializable storage.

**Akses SQL dalam DO:**

```ts
export class MyDurableObject extends DurableObject<Env> {
	constructor(ctx: DurableObjectState, env: Env) { super(ctx, env); }

	async saveAndCount(name: string): Promise<number> {
		this.ctx.storage.sql
			.exec("INSERT INTO names (name) VALUES (?)", name);
		const row = this.ctx.storage.sql
			.exec("SELECT COUNT(*) as count FROM names").one();
		return row.count as number;
	}
}
```

**Isytihar storage backend dalam `wrangler.jsonc`:**

```jsonc
{
	"exports": {
		"MyDurableObject": {
			"type": "durable-object",
			"storage": "sqlite"
		}
	}
}
```

Nota penting:
- Class DO baru disyorkan guna config `exports` untuk SQLite storage.
- Jika guna legacy `migrations` array (cth `new_sqlite_classes`), ia cara lama untuk declare DO class.
- `migrations` masih diperlukan untuk mengurus lifecycle class (rename, delete, transfer) bagi projek sedia ada.

**Bila pilih SQLite storage vs KV-style storage (`storage: "kv"` / legacy):**

| Storage | Guna bila |
|---|---|
| `"sqlite"` | Perlu query relational dalam DO, join, aggregations, consistency kuat |
| `"kv"` (legacy default) | Simpan value ringkas sahaja, tak perlu SQL query |

---

## 6. Compute Tambahan

### 6.1 Queues — Messaging (Guaranteed Delivery)

Cipta queue → producer Worker (send) → consumer Worker (terima). Tiada caj egress.

**Cipta queue:**

```powershell
npx wrangler queues create <MY-QUEUE-NAME>
```

Nama: 1-63 chars, hanya huruf/nombor/dash, start & end dengan huruf/nombor. Tidak boleh tukar selepas cipta.

**Config producer:**

```jsonc
{
	"queues": {
		"producers": [
			{ "queue": "MY-QUEUE-NAME", "binding": "MY_QUEUE" }
		]
	}
}
```

**Producer Worker (send):**

```ts
export default {
	async fetch(request, env, ctx): Promise<Response> {
		const log = { url: request.url, method: request.method, headers: Object.fromEntries(request.headers) };
		await env.MY_QUEUE.send(log);
		return new Response("Success!");
	},
} satisfies ExportedHandler<Env>;
```

**Consumer Worker (terima) + config:**

```ts
async queue(batch, env, ctx): Promise<void> {
	for (const message of batch.messages) {
		console.log("consumed:", JSON.stringify(message.body));
	}
}
```

```jsonc
{
	"queues": {
		"consumers": [
			{ "queue": "MY-QUEUE-NAME", "max_batch_size": 10, "max_batch_timeout": 5 }
		]
	}
}
```

- `max_batch_size` (default 10): call consumer bila 10 messages masuk.
- `max_batch_timeout` (default 5s): call consumer tiap 5 saat walaupun <10 messages.
- Satu queue = satu consumer Worker sahaja.
- Message expire default 4 hari.
- Features: batching/retries/delays, Dead Letter Queues, pull consumers (HTTP-based).

### 6.2 Workflows — Durable Multi-Step

Chained steps, auto-retry, persist state minit/jam/minggu. Untuk AI apps, data pipelines, user lifecycle, human-in-the-loop approval.

- Durable step execution tanpa timeouts
- Pause untuk external events / approvals
- Automatic retries + error handling
- Built-in observability

**API penting:** `step.do()`, `step.sleep()`, `step.sleepUntil()`, `step.waitForEvent()`.

```ts
export class ImageProcessingWorkflow extends WorkflowEntrypoint {
	async run(event: WorkflowEvent, step: WorkflowStep) {
		const imageData = await step.do('fetch image', async () => {
			const object = await this.env.BUCKET.get(event.payload.imageKey);
			return await object.arrayBuffer();
		});
		await step.waitForEvent('await approval', { event: 'approved', timeout: '24 hours' });
		await step.do('publish', async () => {
			await this.env.BUCKET.put(`public/${event.payload.imageKey}`, imageData);
		});
	}
}
```

### 6.3 Containers — Serverless Containers

Run kod apa-apa bahasa/runtime sebagai container image. **Available on Workers Paid plan.** Container instances spin up on-demand, dikawal Worker.

**Kegunaan:** workload resource-intensive, perlu full filesystem/runtime/Linux env, apps sedia ada sebagai image.

**Config `wrangler.jsonc`:**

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
	},
	"migrations": [
		{ "new_sqlite_classes": ["MyContainer"], "tag": "v1" }
	]
}
```

**Worker:**

```js
import { Container, getContainer } from "@cloudflare/containers";

export class MyContainer extends Container {
	defaultPort = 4000;
	sleepAfter = "10m";
}

export default {
	async fetch(request, env) {
		const { "session-id": sessionId } = await request.json();
		const containerInstance = getContainer(env.MY_CONTAINER, sessionId);
		return containerInstance.fetch(request);
	},
};
```

**Deploy dari mesin:**

```powershell
npx wrangler deploy
```

Nota deploy:
- Jika `image` = Dockerfile path, perlu Docker running.
- Jika `image` = registry reference (Cloudflare Registry, Docker Hub, Amazon ECR, Google Artifact Registry) — tak perlu Docker.
- Deploy pertama boleh ambil beberapa minit (provisioning image).
- Deploy tidak transactional: image build/push error boleh jadi selepas Worker live.
- `wrangler versions upload` = upload code sahaja (non-production). `wrangler deploy` = publish image + rollout.
- Preview URLs TIDAK dijana untuk Workers dengan Durable Objects (termasuk Containers).
- Cek: `npx wrangler containers list`, `npx wrangler containers images list`.

---

## 7. AI & Agents

### 7.1 Workers AI — Serverless Inference

Run ML models pada serverless GPUs. Free & Paid plans. 50+ open-source models. Pay-for-what-you-use.

**Arahan model:**

```powershell
npx wrangler ai models
```

**Config binding:**

```jsonc
{ "ai": { "binding": "AI" } }
```

**Run inference:**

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

**Deploy:**

```powershell
npx wrangler dev
npx wrangler login
npx wrangler deploy
```

Nota: Workers AI local development masih caj usage (akses akaun untuk run models).

Related: AI Gateway (caching, rate limiting, retries, model fallback), AI Search, Vectorize.

### 7.2 Vectorize — Vector Database

Globally distributed vector database untuk semantic search, recommendations, anomaly detection, RAG. Embeddings boleh dari Workers AI atau bawa sendiri (OpenAI, dll). Vectors boleh rujuk images di R2, dokumen di KV, profil di PostgreSQL.

### 7.3 Agents SDK — Build AI Agents

Stateful agents dengan durable identity, SQL storage lokal, real-time WebSockets, scheduled tasks, recoverable execution. Scale hingga puluhan juta instances.

**Starter (3 arahan):**

```powershell
npx create-cloudflare@latest --template cloudflare/agents-starter
cd agents-starter && npm install
npm run dev
```

4 komponen:
1. **Communication channels** — chat, voice, email, Slack, webhooks
2. **Agent harness** — model call, tool selection, response flow (Project Think atau build sendiri)
3. **Agents SDK runtime** — Agent class, state, sessions, routing, WebSockets, scheduling, fibers, observability
4. **Tools** — Browser automation, Sandbox code execution, AI Search, MCP, Payments

### 7.4 Browser Run — Headless Browser

Headless Chrome di global network untuk automation, scraping, testing, content generation.

- **Quick Actions**: stateless tasks (screenshot, PDF, scrape, Markdown, JSON, crawl) — no code deployment, single HTTP request.
- **Browser Sessions**: full control via Puppeteer, Playwright, CDP, Stagehand.

| Use case | Guna |
|---|---|
| Simple screenshot/PDF/scrape | Quick Actions |
| Browser automation | Playwright / Puppeteer / CDP |
| AI-powered extraction | JSON endpoint |
| Site-wide crawling | Crawl endpoint |
| AI agent browsing | Playwright MCP / CDP + MCP |
| Direct control dari mana-mana env | CDP |

---

## 8. Media

### 8.1 Images — Pipeline Imej

Resize, optimize, manipulate imej di edge secara dinamik. Free & Paid.

Dua integrasi:
1. **Bring your own storage** — transform imej pada mana-mana origin (termasuk R2/S3).
2. **Hosted Images** — upload terus ke Images untuk managed solution.

Features: Optimization (compress/crop/resize), Flows (auto rules), Storage, Predefined variants.

### 8.2 Stream — Video Streaming

Upload, store, encode, deliver live & on-demand video dengan satu API. H.264 adaptive bitrate, 360p-1080p. Global network.

Features: Signed URLs (kawal akses), Direct Creator Uploads (one-time upload URL), play di mana-mana device, analytics per-creator.

### 8.3 Realtime — WebRTC

Suite untuk real-time apps:

| Produk | Untuk siapa | Effort |
|---|---|---|
| **RealtimeKit** | Dev yang nak cepat tambah video/voice tanpa WebRTC complexity | Rendah |
| **Realtime SFU** | Dev WebRTC expert yang nak full control media streams | Tinggi |
| **TURN Service** | Sambungan untuk pengguna di belakang firewall/NAT | Rendah |

---

## 9. Deployment Check & Troubleshooting

### Prosedur Check Deploy

1. Sahkan Worker deployment aktif dalam dashboard.
2. Hantar request yang mesti sampai ke resource (DB/container) dan sahkan tingkah laku.
3. Untuk Containers: `npx wrangler containers list` / `npx wrangler containers images list`.

### Troubleshooting Cepat

| Masalah | Penyelesaian |
|---|---|
| `523 errors` pada workers.dev baru | Tunggu 1 minit, errors settle sendiri |
| Build fail | Semak nama Worker = `name` dalam `wrangler.jsonc` |
| Container deploy gagal (Docker missing) | Start Docker, atau guna registry image, atau `--containers-rollout=none` |
| Container instances tak berubah | Gradual rollout masih berjalan, atau `versions upload` dipakai |
| Preview URL tak ada (Containers/DO) | Normal — guna local dev atau staging Worker |
| KV read return null dalam `wrangler dev` | Local KV kosong — set `"remote": true` atau tulis dulu lokal |

### Arahan Penting Ringkas

| Arahah | Tujuan |
|---|---|
| `npm create cloudflare@latest my-app` | Cipta projek baru |
| `npx wrangler dev` | Test lokal (localhost:8787) |
| `npx wrangler login` | Login OAuth |
| `npx wrangler deploy` | Deploy ke production |
| `npx wrangler tail` | Live logs |
| `npx wrangler versions upload` | Upload version sahaja (tanpa activate) |
| `npx wrangler hyperdrive create X --connection-string="..."` | Sambungkan Worker kepada pangkalan data PostgreSQL (panduan penuh: §5.1) |
| `npx wrangler hyperdrive list` / `get <ID>` | Senarai / semak konfigurasi Hyperdrive |
| `npx wrangler hyperdrive update <ID> --caching-disabled` | Matikan query caching (bacaan fresh) / tukar `--max-age`, `--origin-connection-limit`, atau rotate credentials |
| `npx wrangler hyperdrive delete <ID>` | Padam konfigurasi Hyperdrive (database asal kekal) |
| `npm run pg:start` / `npm run pg:stop` | Embedded PostgreSQL lokal projek ini (`.pgdata`, `127.0.0.1:5432`) |
| `npm run db:migrate` | Jalankan migrations Drizzle terhadap `DATABASE_URL` direct (bukan Hyperdrive) |
| `npx wrangler kv namespace create X` | Cipta KV namespace |
| `npx wrangler kv key put/get --binding=X "K" "V"` | Tulis/baca KV |
| `npx wrangler queues create X` | Cipta queue |
| `npx wrangler containers list` | Senarai container instances |

---

## 10. Observability & Monitoring (Workers)

Observability = log, metric, dan trace untuk troubleshoot, diagnose, dan monitor kesihatan aplikasi.

### 10.1 Enable Observability

Config dalam `wrangler.jsonc`:

```jsonc
{
	"observability": { "enabled": true }
}
```

### 10.2 Logs — 4 Tahap

| Tool | Fungsi | Guna bila |
|---|---|---|
| **Workers Logs** | Auto-ingest + filter + analisa logs dalam dashboard | Logging harian, search logs lama |
| **Real-time logs** | Log events hampir masa nyata | Debugging immediate |
| **Tail Workers** (Beta, Paid/Enterprise) | Custom filter, sampling, transform telemetry | Perlukan log logic tersendiri |
| **Workers Logpush** (Paid) | Hantar logs ke destination luaran (R2, storage, logging provider) | Log retention luaran, analisis pihak ketiga |

#### 10.2.1 Workers Logs (Dashboard)

- Enable `observability` → logs auto-ingest ke dashboard Workers.
- Logs = `console.log()` + uncaught exceptions + metadata request/response.
- Data boleh dikekalkan sehingga 3 bulan (metrics).

#### 10.2.2 Real-time Logs — `wrangler tail`

```powershell
npx wrangler tail
```

- Stream log events hampir masa nyata ke terminal.
- Untuk investigate exceptions, guna `wrangler tail`.

#### 10.2.3 Tail Workers (Custom Processing)

Tail Worker = Worker khas yang menerima info execution Worker lain (producer). Available on **Paid & Enterprise**, billing by CPU time.

- Terima: HTTP statuses, data `console.log()`, uncaught exceptions, sub-requests.
- Boleh filter, ubah format, hantar ke mana-mana HTTP endpoint.
- Boleh tulis aggregated metrics ke **Analytics Engine**.

```js
export default {
	async tail(events) {
		await fetch("https://example.com/endpoint", {
			method: "POST",
			body: JSON.stringify(events),
		});
	},
};
```

Config producer Worker:

```jsonc
{
	"tail_consumers": [
		{ "service": "<TAIL_WORKER_NAME>" }
	]
}
```

Nota: Worker dalam `tail_consumers` MESTI ada `tail()` handler.

#### 10.2.4 Workers Logpush (Export Logs)

Hantar Workers Trace Event Logs ke destination luaran. Available on **Workers Paid plan**.

Enable logging pada Worker:

```jsonc
{
	"logpush": true
}
```

Dataset: `workers_trace_events` — metadata request/response, `console.log()` messages, uncaught exceptions.

Cipta Logpush job (dashboard):
1. **Logpush** → **Create a Logpush job**
2. Pilih destination (R2, S3, dll)
3. Pilih dataset **Workers trace events**

Sokong **filters** + **sampling rate** untuk kawal volume data.

Nota penting: `logs` + `exceptions` fields had 16,384 aksara — selepas itu dipotong (`<<<Logpush: truncated>>>`).

### 10.3 Metrics & Analytics (Dashboard)

#### Workers Metrics (per Worker)

View: dashboard → **Workers & Pages** → pilih Worker → Metrics.

| Chart | Fungsi |
|---|---|
| **Requests** | Total / Success / Errors / Subrequests |
| **Subrequests** | `fetch()` dalam Worker: cached vs uncached |
| **Wall time per execution** | Masa JS context buka (termasuk I/O + `waitUntil()`) |
| **CPU time per execution** | Penggunaan CPU quantiles |
| **Execution duration** (GB-seconds) | Duration per invocation |
| **Memory usage** | V8 isolate memory (P50-P999) — **128 MB limit** |
| **Request duration** | Hanya bila **Smart Placement** diaktifkan |

**Invocation statuses** (bukan HTTP status):

| Status | Maksud | Error code |
|---|---|---|
| Success | Worker berjaya | — |
| Client disconnected | Browser putus sebelum siap | — |
| Worker threw exception | Unhandled JS exception | 1101 |
| Exceeded resources | Melebihi runtime limits (lazimnya CPU) | 1102, 1027 |
| Internal error | Runtime internal failure (jarang) | — |

Metrics retention: sehingga 3 bulan, maksimum increment seminggu.

#### Zone Analytics (per zone)

Aggregate semua Workers dalam zone:
- Subrequests (cached/uncached)
- Bandwidth (cache status)
- Status codes
- Total requests

#### Custom Analytics — Analytics Engine

Untuk metrics aplikasi sendiri (bukan runtime):
- Custom business metrics (signups, purchases)
- Per-customer analytics (high-cardinality: customer IDs, API keys)
- Usage-based billing
- Performance tracking

Writes non-blocking (tak tambah latency). Query guna SQL API atau Grafana.

```js
env.ANALYTICS.writeDataPoint({
	blobs: [event.scriptName, event.outcome],
	doubles: [1],
	indexes: [event.event?.request?.cf?.colo ?? "unknown"],
});
```

### 10.4 Troubleshooting Errors

| Error code | Maksud | Tindakan |
|---|---|---|
| 1101 | Worker threw exception | Semak unhandled JS exception, guna `wrangler tail` |
| 1102 | Exceeded resources (CPU/startup) | Optimize kod, kurangkan CPU time |
| 1027 | Exceeded resources (free tier) | Upgrade plan atau optimize |
| 523 | workers.dev baru belum ready | Tunggu seminit |

---

## 11. Fail Konfigurasi Rujukan (`wrangler.jsonc` Lengkap)

```jsonc
{
	"$schema": "node_modules/wrangler/config-schema.json",
	"name": "my-app",
	"main": "src/index.ts",
	"compatibility_date": "2025-02-04",
	"compatibility_flags": ["nodejs_compat"],
	"observability": { "enabled": true },

	"vars": { "APP_NAME": "my-app" },

	"kv_namespaces": [
		{ "binding": "KV", "id": "<id>" }
	],
	"r2_buckets": [
		{ "binding": "BUCKET", "bucket_name": "my-bucket" }
	],
	"hyperdrive": [
		{ "binding": "HYPERDRIVE", "id": "<id>", "localConnectionString": "<conn>" }
	],
	"ai": { "binding": "AI" },
	"queues": {
		"producers": [ { "queue": "my-queue", "binding": "MY_QUEUE" } ],
		"consumers": [ { "queue": "my-queue", "max_batch_size": 10, "max_batch_timeout": 5 } ]
	},
	"durable_objects": {
		"bindings": [ { "name": "MY_DO", "class_name": "MyDurableObject" } ]
	},
	"exports": {
		"MyDurableObject": { "type": "durable-object", "storage": "sqlite" }
	},
	"containers": [
		{ "class_name": "MyContainer", "image": "./Dockerfile", "max_instances": 5 }
	]
}
```

---

## 12. Suggestion Penggunaan Produk

Jadual rujukan cepat: pilih produk mana untuk guna bagi setiap keperluan.

### Pilih Storage / Database

| Produk | Guna bila | Contoh use case | Jangan guna bila |
|---|---|---|---|
| **PostgreSQL + Hyperdrive** | Perlukan data relational, query kompleks, joins dan transaksi | Users, orders, transactions dan data aplikasi berhubungan | Simpan fail/binary besar (guna R2) |
| **KV** (key-value) | Read-heavy, nilai kecil, low-latency global | Cache API response, user preferences, routing config, auth tokens | Data besar, write-heavy, perlu consistency ketat |
| **R2** (object storage) | Simpan file besar / unstructured | Gambar, video, dokumen, backup, data lakes, ML artifacts | Data yang perlu di-query relational |
| **Durable Objects** | Perlukan state bersama + real-time coordination + SQLite private storage setiap instance | Chat, multiplayer, collaborative editing, live notifications, rate limiting per-user | State ringkas yang tak perlu coordination |
| **Hyperdrive** | Sambungkan Worker kepada pangkalan data relational luaran | PostgreSQL atau MySQL yang dihoskan seperti Neon atau AWS RDS | Data berbentuk objek/fail (guna R2) |
| **Vectorize** | Perlukan semantic search / similarity | RAG, recommendation, anomaly detection, search embeddings | Perlukan search keyword biasa sahaja |

### Pilih Compute / Background Jobs

| Produk | Guna bila | Contoh use case | Jangan guna bila |
|---|---|---|---|
| **Workers** | HTTP handler, API, full-stack apps | REST API, frontend + backend, webhooks | Perlukan long-running process dengan state |
| **Queues** | Kerja background asynchronous | Email send, image processing, log pipeline, data batching | Kerja yang perlu jawapan segera (synchronous) |
| **Workflows** | Multi-step durable, boleh retry, tahan lama | Data pipelines, user onboarding, human approval, trial expiry | Simple task sekali jalan — Queues lebih ringan |
| **Containers** | Perlukan runtime/full filesystem, workload berat | Kod Python/Ruby legacy, CPU-intensive, apps yang dah ada image | Boleh buat dalam Worker biasa (lebih murah & cepat) |

### Pilih AI / Agents

| Produk | Guna bila | Contoh use case | Jangan guna bila |
|---|---|---|---|
| **Workers AI** | Perlukan ML inference serverless | Text generation, image classification, object detection | Perlukan model custom/private (guna Workers AI custom atau API luar) |
| **Vectorize** | Perlukan embedding search | Semantic search, RAG dengan data sendiri | Search biasa tanpa embeddings |
| **Agents SDK** | Perlukan AI agent stateful dengan memory + tools | Chat agent, email agent, browser agent, Slack agent | Perlukan satu-off inference sahaja (guna Workers AI) |
| **Browser Run** | Perlukan headless browser | Screenshot, scraping, PDF, web testing, crawl | Perlukan rendering server-side sahaja |

### Pilih Media

| Produk | Guna bila | Contoh use case | Jangan guna bila |
|---|---|---|---|
| **Images** | Perlu optimize/resize/deliver imej | Avatar, product images, responsive images | Perlukan video playback |
| **Stream** | Perlu video upload/streaming | Video platform, live streaming, on-demand video | Imej statik sahaja |
| **Realtime** | Perlu live video/voice (WebRTC) | Video call, voice chat, live streaming interaktif | Streaming video biasa (guna Stream) |

### Pilih Gabungan (Senario App Penuh)

| Senario | Gabungan Produk |
|---|---|
| **Full-stack web app** | Workers + PostgreSQL melalui Hyperdrive + KV (cache/session) + R2 (uploads) |
| **AI Chatbot** | Workers + Workers AI (LLM) + PostgreSQL (history) + Vectorize (knowledge base) |
| **Media platform** | Workers + R2 + Stream + Images |
| **E-commerce** | Workers + PostgreSQL melalui Hyperdrive (orders/products) + KV (cart/cache) + Queues (email/order processing) + R2 (product images) |
| **Real-time collaboration** | Workers + Durable Objects + Realtime |
| **AI agent dengan tools** | Agents SDK + Workers AI + Browser Run + PostgreSQL + Vectorize |

---

## 13. Nota & Catatan Lanjut

- Dokumen index lengkap setiap produk boleh diambil: `<produk>/llms.txt`
  (cth: `https://developers.cloudflare.com/workers/llms.txt`)
- Setiap produk ada page pricing & limits tersendiri.
- Gunakan dashboard pautan terus untuk akses cepat:
  - Workers & Pages: https://dash.cloudflare.com/?to=/:account/workers-and-pages
  - KV: https://dash.cloudflare.com/?to=/:account/workers/kv/namespaces
  - R2: https://dash.cloudflare.com/?to=/:account/r2/overview
  - Stream: https://dash.cloudflare.com/?to=/:account/stream
  - Containers: https://dash.cloudflare.com/?to=/:account/workers/containers