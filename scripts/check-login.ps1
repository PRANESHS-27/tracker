$ErrorActionPreference = "Stop"
$base = "http://127.0.0.1:3000"

# Check that the page returns 200 and the login form HTML is in the response.
$login = (Invoke-WebRequest "$base/login" -UseBasicParsing -TimeoutSec 30)
Write-Host "GET /login: $($login.StatusCode)"
$loginBody = $login.Content
if ($loginBody.Contains("Welcome back")) {
  Write-Host "FOUND: 'Welcome back' is in /login response (login form rendered)"
} else {
  Write-Host "MISSING: 'Welcome back' is NOT in /login response"
}
if ($loginBody.Contains("Continue with Google")) {
  Write-Host "FOUND: 'Continue with Google' button is rendered"
} else {
  Write-Host "MISSING: 'Continue with Google' button is NOT in the response"
}

# Also check /
$root = (Invoke-WebRequest "$base/" -UseBasicParsing -TimeoutSec 30 -MaximumRedirection 0 -ErrorAction SilentlyContinue)
Write-Host ""
Write-Host "GET / status: $($root.StatusCode)"
if ($root.Headers.ContainsKey("Location")) {
  Write-Host "  Location header: $($root.Headers['Location'])"
}

# And /signup
$signup = (Invoke-WebRequest "$base/signup" -UseBasicParsing -TimeoutSec 30)
Write-Host ""
Write-Host "GET /signup: $($signup.StatusCode)"
if ($signup.Content.Contains("Create your account")) {
  Write-Host "FOUND: 'Create your account' is in /signup response"
} else {
  Write-Host "MISSING: 'Create your account' is NOT in /signup response"
}
