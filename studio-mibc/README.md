# MIBC Journal Studio

The editor for the Journal, built with Sanity. Writers use it at https://nsumibc.sanity.studio and need no code.

- The story form is `schemaTypes/story.ts`. The website reads the same fields in `../worker/journal.mjs`, so change both together.
- Run it on this computer: `npm ci` once, then `npm run dev` (http://localhost:3333). It edits the real stories.
- After changing the form: `npx tsc --noEmit`, then `npm run deploy`. Pushing to GitHub does not update the Studio. Deploying needs `npx sanity login`.
- Project and members: https://www.sanity.io/manage/project/vl34rg4k
- The dataset is public. Published stories, including ones scheduled for later, can be read by anyone who asks Sanity directly. Drafts cannot.
