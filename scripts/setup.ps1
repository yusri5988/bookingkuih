param(
  [string]$DatabaseUrl = $env:DATABASE_URL
)

$ErrorActionPreference = "Stop"

if (-not $DatabaseUrl) {
  throw "Set DATABASE_URL (or pass -DatabaseUrl) to the PostgreSQL connection string."
}

$env:DATABASE_URL = $DatabaseUrl

Write-Host "Applying PostgreSQL migrations..."
npx drizzle-kit migrate

Write-Host "`nNext steps:"
Write-Host "  1. Create the production Hyperdrive config:"
Write-Host "     npx wrangler hyperdrive create bookingkuih --connection-string=`"$DatabaseUrl`""
Write-Host "  2. Copy the returned id into wrangler.jsonc (hyperdrive[0].id)."
Write-Host "  3. Set the Worker secret: npx wrangler secret put JWT_SECRET"
Write-Host "  4. Apply production migrations separately with DATABASE_URL pointing at production."
Write-Host "  5. Deploy: npm run deploy"
