# Updates the LIVE (Neon) database after a code change, and/or sets sign-in PINs.
#   1. Applies any new database changes (prisma migrate deploy) - safe, keeps all data
#   2. Sets the PINs you list (optional)
#
# Run from the project folder BEFORE pushing code that needs the database change:
#   powershell -ExecutionPolicy Bypass -File scripts\update-cloud.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\update-cloud.ps1 9000000001=121212 9000000003=363636 9000000006=454545
#
# It asks for the Neon DIRECT connection string (Neon -> Connect -> Connection pooling OFF).
# Typing is hidden and nothing is saved to disk.

$ErrorActionPreference = "Stop"

function Read-Secret([string]$prompt) {
  $secure = Read-Host -Prompt $prompt -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim() }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

foreach ($a in $args) {
  if ($a -notmatch '^\d{10}=\d{6}$') { throw "'$a' - write each PIN as mobile=PIN, e.g. 9000000001=121212 (6 digits)." }
}

Write-Host ""
Write-Host "Abirami Home Furniture - update the live database" -ForegroundColor Cyan
$neon = Read-Secret "Neon DIRECT connection string (postgresql://...)"
if ($neon -notmatch '^postgres(ql)?://') { throw "That doesn't look like a Postgres connection string." }
if ($neon -match '-pooler\.') { throw "That is the POOLED string. In Neon -> Connect, turn 'Connection pooling' off and copy again." }
if ($neon -notmatch 'sslmode=') { $neon = $neon + ($(if ($neon.Contains('?')) { '&' } else { '?' })) + 'sslmode=require' }

$oldUrl = $env:DATABASE_URL
$env:DATABASE_URL = $neon
try {
  Write-Host ""
  Write-Host "1/2  Applying database changes..." -ForegroundColor Cyan
  npx prisma migrate deploy
  if ($LASTEXITCODE -ne 0) { throw "Database update failed (see above). The live data was not changed." }

  Write-Host ""
  if ($args.Count -gt 0) {
    Write-Host "2/2  Setting PINs..." -ForegroundColor Cyan
    npx tsx --conditions=react-server scripts/issue-access-codes.ts @args
    if ($LASTEXITCODE -ne 0) { throw "Setting PINs failed." }
  } else {
    Write-Host "2/2  No PINs given - skipped." -ForegroundColor DarkGray
  }
} finally {
  if ($null -eq $oldUrl) { Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue } else { $env:DATABASE_URL = $oldUrl }
}

Write-Host ""
Write-Host "Done. Now push the code (git push) so Vercel deploys it." -ForegroundColor Green
