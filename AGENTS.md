# Repository workflow

- Before editing, switch to `main` and pull the latest `origin/main`. Preserve local work when syncing and incorporate other contributors' changes.
- After each completed website update, run the appropriate checks, commit the intended source and asset changes, and push directly to `origin/main`.
- GitHub `main` must contain the latest completed website updates. Do not leave deployed changes only on the local machine.
- GitHub has a Cloudflare CI deployment pipeline. Prefer that pipeline; direct Wrangler deployment is also authorized, but does not replace committing and pushing to GitHub.
- Use normal pushes. Never force-push or overwrite another contributor's work.
- Keep all layout changes mobile friendly.
- Do not use em dashes in website copy, metadata, alt text, or project documentation. Use normal sentence punctuation instead.

# Local tools

- Node.js runs directly on the computer. There is no Docker. Run `npm ci` once after cloning or when packages change.
- Live preview: `npm run dev` (http://localhost:3000). Worker preview: `npm run preview:worker` (http://localhost:8787). Website pages only: `npm run site:preview`.
- The check before every push is `npm run build`.
- Several people edit this repository, some with their own Claude. Pull before editing, commit only the files you changed, and leave other people's uncommitted work alone.

# Where things live

- The club website is in `site/`. Read `site/WEBSITE.md` first. The build copies it into `out/` (`scripts/build-site.mjs`), with `site/10-home.html` as the home page.
- Setup, secrets and Cloudflare resources: `docs/setup.md`.
- The site runs at https://mibc-site.tanbinislam35.workers.dev. Never deploy to nsumibc.online without being told to.
