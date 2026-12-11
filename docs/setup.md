# Setting up mibc-site

Everything runs on Cloudflare account "Tanbinislam35@gmail.com's Account" and deploys from GitHub `iamtanbin/mibc-site`.

## What is where

| Part | Cloudflare | Address |
| --- | --- | --- |
| Club website and organizer tools | Worker `mibc-site` | https://mibc-site.tanbinislam35.workers.dev |
| Campaign backend (only the site talks to it) | Worker `mibc-site-campaigns` | private |
| Usage dashboard | Worker `mibc-usage-dashboard` | https://mibc-usage-dashboard.tanbinislam35.workers.dev |
| Tickets, mail queue, cases, help desk | D1 `mibc-site-db` | |
| Campaign lists and sends | D1 `mibc-site-campaigns` | |
| Ticket pictures | KV `mibc-site-ticket-images` | |

Organizer pages: `/ticketmanagement/`, `/admin/`, `/casemanagement/`, and `/case/` for teams.

## First-time setup (do once)

1. **Make a Cloudflare API token.** Cloudflare dashboard, My Profile, API Tokens, Create Token, "Edit Cloudflare Workers" template. Add D1 Edit and Account Analytics Read. Limit it to Tanbinislam35@gmail.com's Account.
2. **Give it to GitHub:** `gh secret set CLOUDFLARE_API_TOKEN --repo iamtanbin/mibc-site` and paste the token.
3. **Deploy:** GitHub, Actions, Deploy, Run workflow. This creates the three Workers and the database tables.
4. **Put `CLOUDFLARE_API_TOKEN=<token>` in a `.env` file** in the repo folder (it is gitignored), so Docker can use Wrangler.
5. **Set the other secrets:** `powershell -ExecutionPolicy Bypass -File scripts/setup-secrets.ps1`. It asks for the Cloudflare token, the Hostinger mailbox password and a dashboard key, and makes the internal tokens itself.
6. **Make organizer logins:** campaign admins with `docker compose run --rm site node scripts/campaigns.mjs user`, ticket desk logins with `docker compose run --rm site node scripts/tickets.mjs` (see docs/email-campaigns.md).

## Email senders

Ticket emails and campaign emails are sent by GitHub Actions (`mail-sender.yml`, `campaign-sender.yml`) through the Hostinger mailbox, because Cloudflare cannot reach Hostinger mail. They check every 10 minutes, but GitHub often skips those checks, so after pressing Send in the tools, press Run workflow on the sender in GitHub Actions.

## Moving to nsumibc.online later

Only when told to. Add the domain to the `mibc-site` Worker as a custom domain, change `PUBLIC_ORIGIN` in `wrangler.campaigns.jsonc` and the `MAIL_API` and `CAMPAIGN_API` addresses in the two sender workflows, and let search engines in through `public/robots.txt`.
