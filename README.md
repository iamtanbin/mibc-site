# NSU MIBC: club website and organizer tools

The website of the Marketing & International Business Club at North South University, and the tools organizers use to run events.

- `site/`: the club website (plain HTML, CSS and JavaScript). Read `site/WEBSITE.md` before editing it.
- `app/`, `components/`: the organizer tools (Next.js): ticket desk, email campaigns, case files.
- `worker.mjs`, `worker/`: the Cloudflare Workers that serve the site and the tools' data.
- `migrations/`, `campaign-migrations/`: database tables.
- `tools/usage-dashboard/`: a small page showing Cloudflare usage.

Test address: https://mibc-site.tanbinislam35.workers.dev

Setup, secrets and where everything runs: [docs/setup.md](docs/setup.md). Local work runs in Docker: [docs/docker.md](docs/docker.md).

```sh
docker compose run --rm site npm run build   # build the tools and the website, then check them
docker compose up worker                     # full site with tools at http://localhost:8787
```

Every push to `main` deploys to Cloudflare through GitHub Actions.
