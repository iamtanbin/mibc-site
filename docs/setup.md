# Setting up mibc-site

Everything runs on your own Cloudflare account (the one behind tanbinislam35.workers.dev) and deploys from GitHub `iamtanbin/mibc-site`.

## What is where

| Part | Cloudflare | Address |
| --- | --- | --- |
| Club website and organizer tools | Worker `mibc-site` | https://mibc-site.tanbinislam35.workers.dev |
| Campaign backend (only the site talks to it) | Worker `mibc-site-campaigns` | private |
| Journal editor (Sanity project `vl34rg4k`, code in `studio-mibc/`) | Hosted by Sanity | https://nsumibc.sanity.studio |
| Usage dashboard | Worker `mibc-usage-dashboard` | https://mibc-usage-dashboard.tanbinislam35.workers.dev |
| Tickets, mail queue, cases, help desk | D1 `mibc-site-db` | |
| Campaign lists and sends | D1 `mibc-site-campaigns` | |
| Ticket pictures | KV `mibc-site-ticket-images` | |

Organizer pages: `/ticketmanagement/`, `/admin/`, `/casemanagement/`, and `/case/` for teams.

## First-time setup (do once)

1. **Make a Cloudflare API token.** Cloudflare dashboard, My Profile, API Tokens, Create Token, "Edit Cloudflare Workers" template. Add D1 Edit and Account Analytics Read. Limit it to that account.
2. **Run the setup script:** `powershell -ExecutionPolicy Bypass -File scripts/setup-secrets.ps1`. It asks for the token, the Hostinger mailbox password and a dashboard key. It sets the GitHub secrets, runs the first deploy, then sets the Cloudflare secrets. It makes the internal tokens itself.
3. **For Wrangler commands later,** put `CLOUDFLARE_API_TOKEN=<token>` in a `.env` file in the repo folder (it is gitignored).
4. **Make organizer logins:** Organizers have one account for every tool. Add one with `npm run tickets -- organizer <id> --role helper --name "Display name" --remote` (use `--role super` for a super admin). Running it again for the same ID resets the password, signs that person out and keeps the role. The password is saved in `tickets/organizer-logins.txt`, which stays on your computer.

## Email senders

All emails are written on the organizer Emails screen and queued in the site database. To start sending the moment Send is pressed, create a fine-grained GitHub token limited to this repository with "Actions: Read and write", then run `npx wrangler secret put GITHUB_DISPATCH_TOKEN` and paste it. Without it, run the "Mail sender" workflow by hand after pressing Send: its schedule can be many hours late. The daily limit is `MAIL_DAILY_LIMIT` in `wrangler.jsonc`.

Ticket emails and campaign emails are sent by GitHub Actions (`mail-sender.yml`, `campaign-sender.yml`) through the Hostinger mailbox, because Cloudflare cannot reach Hostinger mail. They check every 10 minutes, but GitHub often skips those checks, so after pressing Send in the tools, press Run workflow on the sender in GitHub Actions.

## Protection from floods and bots

- Cloudflare blocks large traffic floods on its own. Nothing to set up.
- Request limits (`worker/protect.mjs`, `ratelimits` in `wrangler.jsonc`): per visitor address, 10 sign-in tries a minute, 20 help chat sends a minute and 600 other server requests a minute. The email sender's own routes are not limited. Over the limit, the visitor sees "Too many requests. Wait a minute and try again."
- Bot check on the help chat form: Cloudflare Turnstile widget "MIBC site help chat". Its public key is `TURNSTILE_SITE_KEY` in `wrangler.jsonc` and its private key is the `TURNSTILE_SECRET` Worker secret. Remove that secret and the check switches off. When the site moves to a new address, add that address to the widget's domains in the Cloudflare dashboard (Turnstile), or the help chat form stops working there.
- Browser safety rules are in `public/_headers`. A new outside script, font or frame must be added to its `Content-Security-Policy` line, or browsers will block it.

## Moving to nsumibc.online later

Only when told to. Add the domain to the `mibc-site` Worker as a custom domain, change `PUBLIC_ORIGIN` in `wrangler.campaigns.jsonc` and the `MAIL_API` and `CAMPAIGN_API` addresses in the two sender workflows, and let search engines in through `public/robots.txt`.
