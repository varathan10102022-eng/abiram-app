# One-time move of the local shop data to the cloud, for the Vercel site.
#   1. Copies the local database (Docker) into Neon
#   2. Uploads ./uploads photos to Vercel Blob (same paths, so product photos keep working)
#   3. Creates staff access codes on the cloud database and prints them once
#
# Run from the project folder, with Docker Desktop running:
#   powershell -ExecutionPolicy Bypass -File scripts\move-to-cloud.ps1
#
# It asks for two secrets (typing is hidden; nothing is saved to disk):
#   - Neon DIRECT connection string (Neon -> Connect -> turn "Connection pooling" OFF -> copy)
#   - Vercel Blob read-write token (Vercel -> Storage -> your Blob store -> .env.local tab -> BLOB_READ_WRITE_TOKEN)
#
# Re-running REPLACES the cloud database with the local data (it asks first if the cloud already
# has data), skips photos already uploaded, and makes new staff access codes. Once the live site
# is in use, don't re-run it - issue new codes with scripts/issue-access-codes.ts instead.

$ErrorActionPreference = "Stop"
$container = "furniture-shop-db"

function Read-Secret([string]$prompt) {
  $secure = Read-Host -Prompt $prompt -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim() }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

Write-Host ""
Write-Host "Abirami Home Furniture - move local data to the cloud" -ForegroundColor Cyan
Write-Host ""

$running = docker ps --filter "name=$container" --format "{{.Names}}"
if ($running -ne $container) { throw "Docker database '$container' is not running. Start Docker Desktop first." }

$neon = Read-Secret "Neon DIRECT connection string (postgresql://...)"
if ($neon -notmatch '^postgres(ql)?://') { throw "That doesn't look like a Postgres connection string." }
if ($neon -match '-pooler\.') { throw "That is the POOLED string. In Neon -> Connect, turn 'Connection pooling' off and copy again." }
if ($neon -notmatch 'sslmode=') { $neon = $neon + ($(if ($neon.Contains('?')) { '&' } else { '?' })) + 'sslmode=require' }

$blob = Read-Secret "Vercel Blob token (vercel_blob_rw_...)"
if ($blob -notmatch '^vercel_blob_rw_') { throw "That doesn't look like a Blob read-write token." }

# --- 1. Database -------------------------------------------------------------------------
# Once the live site is in use, its data is the real data: copying again would wipe it.
# (A brand-new database has no tables yet, so this check fails quietly there - that's expected.)
$ErrorActionPreference = "Continue"
$existing = docker exec $container psql $neon -At -c 'select count(*) from \"Product\"' 2>$null
$checked = $LASTEXITCODE
$ErrorActionPreference = "Stop"
if ($checked -eq 0 -and [int]$existing -gt 0) {
  Write-Host ""
  Write-Host "WARNING: the cloud database already has $existing products." -ForegroundColor Yellow
  Write-Host "Continuing REPLACES everything there (orders, leads, proformas made on the live site) with your local data." -ForegroundColor Yellow
  $answer = Read-Host "Type REPLACE to continue, anything else to stop"
  if ($answer -ne "REPLACE") { Write-Host "Stopped. Nothing was changed."; exit 0 }
}

Write-Host ""
Write-Host "1/3  Copying the database to Neon..." -ForegroundColor Cyan
$stamp = Get-Date -Format "yyyyMMdd-HHmm"
New-Item -ItemType Directory -Force "stock data\backups" | Out-Null
# Keep a local backup of exactly what is being copied.
docker exec $container pg_dump -U furniture -Fc -f /tmp/cloud-copy.dump furniture_shop
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed." }
docker cp "${container}:/tmp/cloud-copy.dump" "stock data\backups\cloud-copy-$stamp.dump" | Out-Null

docker exec $container pg_restore --no-owner --no-privileges --clean --if-exists --single-transaction -d $neon /tmp/cloud-copy.dump
if ($LASTEXITCODE -ne 0) { throw "Copying to Neon failed (see the message above). Nothing was changed there." }

# (Windows PowerShell drops plain double quotes when calling programs, so they are escaped.)
$count = docker exec $container psql $neon -At -c 'select count(*) from \"Product\"'
Write-Host "     Done - $count products are now in Neon." -ForegroundColor Green

# --- 2. Photos ---------------------------------------------------------------------------
Write-Host ""
Write-Host "2/3  Uploading photos to Vercel Blob..." -ForegroundColor Cyan
$env:BLOB_READ_WRITE_TOKEN = $blob
try {
  npx tsx scripts/upload-photos-to-blob.ts
  if ($LASTEXITCODE -ne 0) { throw "Some photos did not upload. Run this script again - finished ones are skipped." }
} finally {
  Remove-Item Env:BLOB_READ_WRITE_TOKEN -ErrorAction SilentlyContinue
}

# --- 3. Staff access codes ---------------------------------------------------------------
Write-Host ""
Write-Host "3/3  Creating staff access codes on the live database..." -ForegroundColor Cyan
$oldUrl = $env:DATABASE_URL
$env:DATABASE_URL = $neon
try {
  npx tsx --conditions=react-server scripts/issue-access-codes.ts
  if ($LASTEXITCODE -ne 0) { throw "Creating access codes failed." }
} finally {
  if ($null -eq $oldUrl) { Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue } else { $env:DATABASE_URL = $oldUrl }
}

Write-Host "Copy the codes above now - they are not shown again." -ForegroundColor Yellow
Write-Host "All done. Redeploy on Vercel if the site was already deployed." -ForegroundColor Green
