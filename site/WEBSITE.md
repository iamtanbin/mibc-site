# MIBC website: brief for a new session

Read this first. It replaces re-exploring the folder. From 2026-12-05 we only work on the website, not the design concepts.

**Website preview (where the user reviews):** https://claude.ai/artifact/1upwBDWs9y1cfkQ8hNjP8n (private to the user).
The old design library (https://claude.ai/artifact/JhgFXRpVrveeytZuZy2PUJ) is no longer updated unless asked.
Nothing here is on nsumibc.online. Never deploy there without being told to.

## Pages and their sections

| Page | Sections (ids) |
| --- | --- |
| `10-home.html` (also the preview's `index.html`) | Who we are (M, I, B, C panels and hero text), `#about` with history timeline, `#events` "Four stages. One club." covers, `#updates` event updates sign-up, `#sponsors` partner strip, `#people` group photo with four colour blocks, `#contact` crimson footer |
| `about.html` | hero, `#story` timeline, `#values`, `#mission`, `#what`, `#next` |
| `events.html` | `#story` globe story, then `#marxcellence`, `#innovade`, `#amelior`, `#intra-ignite` |
| `event-<slug>.html` | one page per event, **generated**: edit `events/events.json`, run `node build-events.mjs` |
| `people.html`, `subeb.html`, `hall-of-fame.html`, `ebm-*.html`, `story.html`, `p/*.html` | **generated**: edit `people/people.json`, run `node build-people.mjs` (then `node render-share.mjs` for share pictures) |
| `journal.html` (`/journal`), `article.html` (`/journal/<slug>`) | stories are written on `/organizer/journal/`, see "Journal" below. Samples live in `a/journal.js` |
| `faculty-advisor.html` | current advisor, `#past` advisors |
| `partners.html` | `#directory`, `#seasons`, `#partner-with-us`; partners live in `a/partners.js` |
| `contact.html` | `#doors` four doors (partner, events, press, hi), `#room` the chosen door's form and thank-you. Messages go to `/api/contact/send` (`worker/contact.mjs`), show on the organizer Messages screen, and a copy goes to the club inbox. `contact.html#press` opens a door directly. |

Shared styles: `a/lp.css`, `a/base.css`, `a/site.css` (header and footer), `a/nav-dd.css` (People menu), plus one CSS file per page family in `a/`. Every page ends with the same crimson footer.

## Workflow (keep it cheap)

1. Node is not on PATH: use `C:\Users\tanbi\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe`.
2. Local preview: `preview_start` with `landing-concepts` (port 8810). Open a page as `http://localhost:8810/<page>.html`.
3. Edit the page or data file. For generated pages, edit the JSON and rerun its build script, never the HTML.
4. Check: `node check-site.mjs <page>` for a quick check, `node check-site.mjs` for every page at desktop and phone width.
5. Publish once per batch of changes:
   - `node build-preview.mjs` prints the changed files as the list `publish_files` takes.
   - Call `get_artifact` on the preview for its live version, then `publish_files` with that `base_version` and the printed list.
   - If the publish reports a conflict, someone else published: read the files it names, merge, retry.
   - After a successful publish run `node build-preview.mjs --mark`.
6. Run one session at a time on these files. Parallel sessions overwrote each other before.

## Rules for copy and design

- No em dashes in any copy. Plain, short sentences.
- Never invent facts (names, dates, numbers, winners, partners). Use a marked placeholder; containers holding placeholder content carry `data-assumed`.
- Fully dark site in the club palette (ink #170d12, crimson #a52c35, rose #f0a3a3, cream #f4efe4, blush #e8bdb8) with DM Sans and Instrument Serif. No 3D, no ribbon or knot.
- No small uppercase labels above headings, no italic serif in every heading, no cards inside cards, text contrast at least 4.5:1, labels at least 11px, phone layout with no sideways scroll.

## Still placeholder

Member names and photos (only `a/people/president.webp` and `sub-02.webp` exist), partner names and logos, event dates and winners, history years, the sample Journal stories (they show until the first real story is published), faculty advisor details, and all photographs (Wikimedia Commons stand-ins). The newsletter Join boxes save real subscribers (see "Newsletter" below).

## Latest changes

Newest first. Add a dated entry after each published batch, and keep only the last few.

### 2027-01-02: Journal layout and photo standard

- The Journal front page keeps its shape with any number of stories, every story appears once, and ads keep their own size.
- One photo shape everywhere: 16:9. The Write screen has a framing step and saves every cover at 1600 x 900.

### 2027-01-02: Journal stories from the organizer portal

- Super admins write, arrange and publish stories on `/organizer/journal/`. Each story has its own address, `/journal/<slug>`, and its own title, summary and picture when shared.
- Old `article.html?s=<slug>` links forward to the new address. Most read is hidden for real stories, because reads are not counted.

### 2027-01-02: sub executive photo cards and personal pages

- Sub executive cards are a full photo with the name, role and fiscal year on a soft dark fade (`.pass`, `.ph`, `.tx`, `.soft` in `a/people.css`), plus Facebook, LinkedIn, email and share. Numbers, team tags, the barcode and the team filter are gone; `subeb.html` searches by name. Add `facebook` next to `linkedin` in `people/people.json`; the fiscal year is `term`.
- `p/sub-NN.html` is now that person's own page (`a/person.css`), all in one dark wine theme with cream text. It has no share button; sharing starts from the cards. Executives' links still go on to their card.
- Sub executives' story pictures and link previews use the full photo (`.full` in `a/story.css`). Link previews share the dark wine theme of the personal pages. After adding a name or photo run `node build-people.mjs`, then `node render-share.mjs sub-NN`.
- Link previews use the test address (`SITE` in `build-share-pages.mjs`), because nsumibc.online does not have the pictures yet. Change it when the site moves. `public/robots.txt` lets Facebook, WhatsApp, LinkedIn and X read `/p/` and `/share/` only.

### 2027-01-02: review fixes

- Journal is back in the menu and footer of the four event pages (`build-events.mjs`).
- Sub executive cards fit on tablets, and long email addresses no longer push the profile pages wider than a phone.
- Newsletter labels and the outlined TBA figures are easier to read.

### 2027-01-02: seven executive colour pairs

- Each executive has a two-colour pair of their own, used on the card, the profile page, the hero line-up and the share pictures: ruby and cream (President), petal and wine (General Secretary), saffron and brown (Treasurer), ember and blush (VP Internal), wine and coral (VP External), teal and mint (VP Publications), mauve and aubergine (VP Operations). They live at the top of `a/people.css` and are set by `color` in `people/people.json`.
- Saffron, ember, teal and mauve go beyond the club palette. Use them for executives only.
- Light profile pages have a dark logo, and the Share button follows the page text colour.

### 2027-01-02: home page people section

- `#people` is now a group photo carrying the heading, beside four solid colour blocks that link to the parts of the People page. The pillars, dots and name roll are gone.
- The photo is still a Wikimedia stand-in with another event's name on the screen. Replace it with a real club group photo.

### 2027-01-02: People page layout

- Removed the hero text, the numbered jump buttons, the text beside each section heading and the General Members tags. The two group blurbs are gone from `people/people.json`.
- Hero line-up has the President in the middle, General Secretary on the left, Treasurer on the right and two Vice Presidents on each side (`LINEUP` in `build-people.mjs`).
- Executive cards: General Secretary, President and Treasurer on top, four Vice Presidents below, all the same size. Phones list the President first.
- The Hall of Fame band is now a crimson hall with three lit doorways (`.hof-hall`), each linking to one of the three newest seasons.

### 2026-12-18: review fixes

- Help bubble (components/support): on phones it is a round icon and stays hidden on a page's first screen, then fades in after a scroll. Desktop unchanged.
- Newsletter field has a visible "Your email" label (`.flab` in `a/base.css`) on every page and in both build templates.
- Keyboard focus shows at once: a focused control inside a fading block appears immediately. Events filter bar draws its focus ring inside the button.
- Events globe story is shorter (290vh, 260vh on tablets), so the captions change sooner.
- "Back to top" has a 44px tap area on every page.
- Still open: event photos are 960px wide and look soft on sharp screens; larger copies need downloading from Wikimedia Commons.

### 2026-12-17: motion on the inner pages

- New shared `a/motion.js` on every page except the home page and story.html (generated pages get it from `build-people.mjs` and `build-events.mjs`). Section headings rise word by word and blocks below the fold fade up as they arrive; rows of cards arrive one by one, rows of small buttons as one piece. Only content that starts off screen is hidden, everything shows at the page bottom, the footer keeps its own motion, and it is off under reduced motion. Styles are in `a/base.css` (`.mo`, `.mrv`, `.mup`) and use `translate` so card hover lifts still work.
- Pages cross-fade when you move between them, in browsers that support it (`@view-transition` in `a/base.css`).
- `.btn` buttons now ease their hover colour and press in slightly, like `.press`.

### 2026-12-11: home scroll motion and dot-grid footer (published, preview version 1796938393-9117)

- Scroll motion modelled on auxia.io, written from scratch: headings rise word by word, blocks fade up, the history line draws with the scroll and lights its dots, event covers settle in, people cards blur in from the left. Off under reduced motion. Reveals check position on scroll so phones and jump links never leave items hidden.
- Home footer rebuilt: crimson field with a dot grid; the mouse draws a stepped path that fades (canvas #fgrid). Slim bottom bar with address, Club, People, Follow and Newsletter columns. Footer order (version 1796938629-aebd): dot-grid zone (#fzone), then a big MIBC wordmark pinned to the screen bottom for a short scroll while its letters rise (#wmpin), then the link bar. Scroll motion made larger and slower. Other pages still use the old footer in a/site.css.

### 2026-12-10: Hall of Fame (published, preview version 1796936416-d6e2)

- Every past EB has a 4:5 portrait photo frame and every sub EB a square photo tile. Save photos as `a/people/hof/<season>/<role>.jpg` or `sub-01.jpg` and rebuild; the readme in `hallOfFame` lists the names.

- New page `hall-of-fame.html`: past seasons, newest first, each with its executive body and sub executives. Data lives in `people/people.json` under `hallOfFame.seasons` (all names and season labels are placeholders).
- People menu has a fifth entry, Hall of Fame, on every page. people.html ends with a Hall of Fame link band.

### 2026-12-10: home page unslop pass (published, preview version 1796918327-f654)

- Headlines say what each section is. Hero word upright. Repeated sentences and the duplicate name placeholder removed. Partner strip dots removed.
- Event covers are bigger. One gap and one text colour token across the page. Tier cards use inner radius = outer radius minus padding.
- Timeline "Year" placeholders hidden (version 1796924344-3f43); only "Today" shows.
- Sign-up buttons show a Saving state; a bad email shakes the field. Pause icon drawn as lines like the other icons. Years and big numbers use tabular figures.

### 2026-12-06: about.html audit fixes (published, preview version 1796455774-a117)

- Timeline: removed the "Year" placeholders. Only "Today" shows a year label. Add real years when the club confirms them.
- "About us." h1 is upright now. Mission and vision use plain h3 headings, with no small uppercase labels.
- Hero photo pills and value cards can no longer be tabbed to. Hover still plays the drawing.
- "What we do" rows show a visible link label with an arrow. Competitions goes to `events.html#marxcellence`, Industry talks to `#amelior`, Workshops to `events.html`, Running events to `people.html`.
- Timeline uses the vertical layout from 1100px down, so there is no sideways scroll on tablets.
- Reduced motion now stops the card drawing, pill spring, card lifts, photo zoom, row reveal and menu wipe.
- Removed the `.concepts` page bar from about.html. "Back to top" goes to `#top`. The newsletter message now confirms the real sign-up.
- about.html now loads the shared header and footer from `a/site.css` instead of copying them. New colour tokens in `a/lp.css`: `--text-1`, `--text-2`, `--wine-1`, `--wine-2`, `--wine-3`. Sections use `.sec.flush` instead of inline `padding-top:0`.
- Footer column headings in `a/site.css` are normal case at 0.95rem.

Still to do: 10-home.html and events.html keep their own copy of the footer styles (footer headings still uppercase there) and still show the `.concepts` bar. Space Grotesk is flagged as an overused font. It is used site-wide and has not been decided.

## Journal

- Write on `/organizer/journal/` (super admins only). A newly published story goes to the top; the arrows change the order readers see. Saving a published story updates it straight away.
- `worker/journal.mjs` cleans the text, stores stories in the `journal_stories` table and places them in the page as `JOURNAL_LIVE` before it is sent. `a/journal.js` turns them into what `journal.html` and `article.html` draw.
- The address is made from the headline at the first publish and never changes after that. Unpublish a story before deleting it.
- Front page order: the top story, two beside it, the 970 x 250 ad, then the list with the newsletter box on the right. With one story the photo sits beside the headline. With three or fewer there is no list, so the newsletter box becomes a full width band.
- Ads: the 300 x 250 rail ad shows once the list has three stories. Beside a story the ad is 300 x 600, or 300 x 250 when the story is short. Phones get 320 x 100 inside the story.
- The opinion band shows once there are enough stories to keep three others in the list.
- Cover photos are 16:9 (1600 x 900), framed in `components/organizer/cover-photo.tsx`. Keep every Journal photo box at 16:9.
- While nothing is published, the pages show the sample stories. They also show in previews that run without the Worker.

## Newsletter

- Every Join box (footer `#nf`, the home page `#jf` form, the Journal box and any `form[data-join]`) is handled by `a/newsletter.js`, which the build adds to every page. One click on Join subscribes; there is no confirmation email. Pages no longer carry their own placeholder handler.
- The Events page has a "Never miss a registration" band (`#newsletter`, `.nlband`) after the four events. Its "Get updates" links jump there.
- `newsletter.html` (served at `/newsletter`) is the unsubscribe, subscribe again and one-click join page that newsletter footers and event emails link to.
- Organizers write and send newsletters at `/organizer/newsletter/`. See `docs/email-campaigns.md`.