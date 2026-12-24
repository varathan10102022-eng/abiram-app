# One-time fix for the LIVE (Neon) database: every colour / size with 0 pieces in every showroom
# gets 1 piece at Onangudi, so it shows on the website until the physical count.
# It shows what will change first and only changes anything after you type "yes".
#
#   powershell -ExecutionPolicy Bypass -File scripts\fill-zero-stock.ps1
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

Write-Host ""
Write-Host "Abirami Home Furniture - set 0-stock items to 1 at Onangudi (live database)" -ForegroundColor Cyan
$neon = Read-Secret "Neon DIRECT connection string (postgresql://...)"
if ($neon -notmatch '^postgres(ql)?://') { throw "That doesn't look like a Postgres connection string." }
if ($neon -match '-pooler\.') { throw "That is the POOLED string. In Neon -> Connect, turn 'Connection pooling' off and copy again." }
if ($neon -notmatch 'sslmode=') { $neon = $neon + ($(if ($neon.Contains('?')) { '&' } else { '?' })) + 'sslmode=require' }

$oldUrl = $env:DATABASE_URL
$env:DATABASE_URL = $neon
try {
  Write-Host ""
  npx tsx --conditions=react-server scripts/fill-zero-stock.ts
  if ($LASTEXITCODE -ne 0) { throw "Could not read the stock (see above). Nothing was changed." }

  Write-Host ""
  $answer = Read-Host "Type yes to set them all to 1 at Onangudi"
  if ($answer.Trim().ToLower() -ne "yes") {
    Write-Host "Nothing changed." -ForegroundColor DarkGray
    return
  }
  npx tsx --conditions=react-server scripts/fill-zero-stock.ts --apply
  if ($LASTEXITCODE -ne 0) { throw "Something went wrong (see above)." }
} finally {
  if ($null -eq $oldUrl) { Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue } else { $env:DATABASE_URL = $oldUrl }
}

Write-Host ""
Write-Host "Done. Check the website, then correct quantities on the stock sheet after the physical count." -ForegroundColor Green
