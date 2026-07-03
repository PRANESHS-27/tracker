$ErrorActionPreference = "Stop"
$base = "http://127.0.0.1:3000"
$loginHtml = (Invoke-WebRequest "$base/login" -UseBasicParsing -TimeoutSec 30).Content
# Find the app/layout.js script src
$matches = [regex]::Matches($loginHtml, '/_next/static/chunks/app/layout\.js\?v=\d+')
if ($matches.Count -eq 0) {
  $matches = [regex]::Matches($loginHtml, '/_next/static/chunks/app/layout\.js')
}
if ($matches.Count -eq 0) {
  Write-Host "Could not find layout.js in served HTML"
  exit 1
}
$layoutUrl = $matches[0].Value
Write-Host "layout.js URL: $layoutUrl"
$js = (Invoke-WebRequest "$base$layoutUrl" -UseBasicParsing -TimeoutSec 30).Content
if ($js.Contains("Initial session check")) {
  Write-Host "FOUND: 'Initial session check' is in the served bundle"
} else {
  Write-Host "MISSING: 'Initial session check' is NOT in the served bundle"
}
if ($js.Contains("setReady")) {
  Write-Host "FOUND: 'setReady' is in the served bundle"
} else {
  Write-Host "MISSING: 'setReady' is NOT in the served bundle"
}
