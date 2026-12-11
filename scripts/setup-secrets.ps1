# Sets every secret the site needs, in Cloudflare and in GitHub, in one go.
# Run it yourself from the repo folder in PowerShell, after the first deploy has finished:
#   powershell -ExecutionPolicy Bypass -File scripts/setup-secrets.ps1
# It asks for your Cloudflare API token, the Hostinger mailbox password and a
# dashboard key. The three internal tokens the parts use to talk to each other
# are made up at random here and never shown. Guide: docs/setup.md

$ErrorActionPreference = 'Stop'
$repo = 'iamtanbin/mibc-site'

function Read-Secret($prompt) {
  $secure = Read-Host -Prompt $prompt -AsSecureString
  [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
}
function New-Token {
  $bytes = New-Object byte[] 32
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  -join ($bytes | ForEach-Object { $_.ToString('x2') })
}
function Set-WorkerSecret($name, $value, $config) {
  $cmd = @('compose', 'run', '--rm', '-T', '-e', 'CLOUDFLARE_API_TOKEN', 'site', 'npx', 'wrangler', 'secret', 'put', $name)
  if ($config) { $cmd += @('--config', $config) }
  $value | docker @cmd | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not set $name on Cloudflare" }
  Write-Host "  Cloudflare: $name set"
}
function Set-GitHubSecret($name, $value) {
  $value | gh secret set $name --repo $repo
  if ($LASTEXITCODE -ne 0) { throw "Could not set $name on GitHub" }
  Write-Host "  GitHub: $name set"
}

$env:CLOUDFLARE_API_TOKEN = Read-Secret 'Cloudflare API token'
$smtp = Read-Secret 'Hostinger password for info@nsumibc.online'
$dashKey = Read-Secret 'Pick a key for the usage dashboard (any long phrase)'

$gateway = New-Token
$mailRunner = New-Token
$campaignRunner = New-Token

Write-Host 'Setting secrets...'
Set-WorkerSecret 'CAMPAIGN_GATEWAY_TOKEN' $gateway $null
Set-WorkerSecret 'MAIL_RUNNER_TOKEN' $mailRunner $null
Set-WorkerSecret 'CAMPAIGN_GATEWAY_TOKEN' $gateway 'wrangler.campaigns.jsonc'
Set-WorkerSecret 'CAMPAIGN_RUNNER_TOKEN' $campaignRunner 'wrangler.campaigns.jsonc'
Set-WorkerSecret 'CF_API_TOKEN' $env:CLOUDFLARE_API_TOKEN 'tools/usage-dashboard/wrangler.jsonc'
Set-WorkerSecret 'DASHBOARD_KEY' $dashKey 'tools/usage-dashboard/wrangler.jsonc'

Set-GitHubSecret 'CLOUDFLARE_API_TOKEN' $env:CLOUDFLARE_API_TOKEN
Set-GitHubSecret 'SMTP_PASSWORD' $smtp
Set-GitHubSecret 'MAIL_RUNNER_TOKEN' $mailRunner
Set-GitHubSecret 'CAMPAIGN_RUNNER_TOKEN' $campaignRunner

Remove-Item Env:CLOUDFLARE_API_TOKEN
Write-Host 'Done. All secrets are set.'
