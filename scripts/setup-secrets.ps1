# First-time setup in one go: sets the GitHub secrets, runs the first deploy,
# then sets the Cloudflare secrets. Run it yourself in PowerShell:
#   powershell -ExecutionPolicy Bypass -File scripts/setup-secrets.ps1
# It asks for your Cloudflare API token, the Hostinger mailbox password and a
# dashboard key. The three internal tokens the parts use to talk to each other
# are made up at random here and never shown. Guide: docs/setup.md

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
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

Write-Host 'Step 1 of 3: GitHub secrets'
Set-GitHubSecret 'CLOUDFLARE_API_TOKEN' $env:CLOUDFLARE_API_TOKEN
Set-GitHubSecret 'SMTP_PASSWORD' $smtp
Set-GitHubSecret 'MAIL_RUNNER_TOKEN' $mailRunner
Set-GitHubSecret 'CAMPAIGN_RUNNER_TOKEN' $campaignRunner

Write-Host 'Step 2 of 3: first deploy (takes a few minutes)'
$before = gh run list --repo $repo --workflow deploy.yml --event workflow_dispatch --limit 1 --json databaseId -q '.[0].databaseId'
gh workflow run deploy.yml --repo $repo | Out-Null
# GitHub takes a few seconds to list the new run: wait until a run newer than the last one shows up.
$run = $null
for ($i = 0; $i -lt 30 -and -not $run; $i++) {
  Start-Sleep -Seconds 4
  $latest = gh run list --repo $repo --workflow deploy.yml --event workflow_dispatch --limit 1 --json databaseId -q '.[0].databaseId'
  if ($latest -and $latest -ne $before) { $run = $latest }
}
if (-not $run) { throw "The deploy did not start. Open https://github.com/$repo/actions to check, then run this script again." }
gh run watch $run --repo $repo --exit-status | Out-Null
if ($LASTEXITCODE -ne 0) { throw "The deploy failed. Open https://github.com/$repo/actions to see why, then run this script again." }
Write-Host '  Deployed'

Write-Host 'Step 3 of 3: Cloudflare secrets'
Set-WorkerSecret 'CAMPAIGN_GATEWAY_TOKEN' $gateway $null
Set-WorkerSecret 'MAIL_RUNNER_TOKEN' $mailRunner $null
Set-WorkerSecret 'CAMPAIGN_GATEWAY_TOKEN' $gateway 'wrangler.campaigns.jsonc'
Set-WorkerSecret 'CAMPAIGN_RUNNER_TOKEN' $campaignRunner 'wrangler.campaigns.jsonc'
Set-WorkerSecret 'CF_API_TOKEN' $env:CLOUDFLARE_API_TOKEN 'tools/usage-dashboard/wrangler.jsonc'
Set-WorkerSecret 'DASHBOARD_KEY' $dashKey 'tools/usage-dashboard/wrangler.jsonc'

Remove-Item Env:CLOUDFLARE_API_TOKEN
Write-Host 'Done. The site is live at https://mibc-site.tanbinislam35.workers.dev'
