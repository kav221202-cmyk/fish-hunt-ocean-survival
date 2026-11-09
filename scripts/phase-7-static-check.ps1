$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

Write-Host "Fish Hunt Phase 7 - static project checks" -ForegroundColor Cyan
$required = @(
  "index.html",
  "styles/main.css",
  "src/main.js",
  "src/api/fishApi.js",
  "src/events/gameEvents.js",
  "src/auth/profileAuth.js",
  "docs/phase-7-test-results.md",
  "tests/browser-regression-checklist.md"
)
$missing = @()
foreach ($relative in $required) {
  if (Test-Path (Join-Path $projectRoot $relative)) {
    Write-Host "[OK] Found $relative" -ForegroundColor Green
  } else {
    Write-Host "[MISSING] $relative" -ForegroundColor Red
    $missing += $relative
  }
}

$node = Get-Command node -ErrorAction SilentlyContinue
if ($node) {
  $jsFiles = @("src/main.js", "src/api/fishApi.js", "src/events/gameEvents.js", "src/auth/profileAuth.js")
  foreach ($relative in $jsFiles) {
    Write-Host "Checking JavaScript syntax: $relative"
    & node --check (Join-Path $projectRoot $relative)
    if ($LASTEXITCODE -ne 0) { throw "JavaScript syntax check failed: $relative" }
  }
} else {
  Write-Warning "Node.js was not found. JavaScript syntax checks were skipped; file-presence checks only were performed."
}

if ($missing.Count -gt 0) {
  throw "Static checks failed: $($missing -join ', ')"
}
Write-Host "Static checks completed. This does NOT replace browser or live API testing." -ForegroundColor Yellow
