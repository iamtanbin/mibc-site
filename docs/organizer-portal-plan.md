# One roof for all organizer tools: findings and plan

Written 2026-12-11. Draft for discussion; nothing here is built yet.

## 1. What we have today

The club runs four organizer tools. They grew one at a time, so each has its own door.

| Tool | Address | Login | Who can do what |
| --- | --- | --- | --- |
| Ticket desk (scan, event setup, ticket emails, help desk) | `/ticketmanagement/` | Organizer account, stored with the tickets | Everyone can do everything |
| Case files | `/casemanagement/` | Same organizer account as the ticket desk | Everyone can do everything |
| Email campaigns (team lists, emails, activity, help desk) | `/admin/` | A separate campaign account, stored in the campaign database | Main admin: everything. Helper: team lists and help desk only |
| Usage dashboard | separate address | A shared key | Anyone with the key |

Behind them:
- **Two account systems.** Ticket desk and case files use "organizers". Campaigns use "admins" with an admin or helper role. One person needs two logins.
- **Two databases:** `mibc-site-db` (tickets, mail queue, cases, help desk) and `mibc-site-campaigns` (team lists, campaign emails).
- **Two email senders** on GitHub Actions, one for tickets and one for campaigns. Both use the same Hostinger mailbox and share its 900-a-day limit, but neither knows about the other.

How we got here: the ticket desk came first (Nov 11 to 12), then campaigns and case files (Nov 27), then the help desk (Dec 3 to 8). On Dec 11 everything moved to the new repo and Cloudflare account, and the old home page and help bubble were left behind.

## 2. Problems found (from using each tool)

### Biggest: it does not feel like one product
1. **Two logins, two looks.** The ticket desk has a full-width red sign-in button and tabs at the bottom. The campaign tool has a small card, a cream button and tabs at the top. Organizers can't tell these belong together.
2. **No way to move between tools.** Nothing in the ticket desk links to case files or campaigns, and nothing links back.
3. **The help desk appears twice**, once in the ticket desk (Support tab) and once in campaigns (Help desk tab). The two copies don't agree on who may answer.
4. **The help desk has no visitors.** The help bubble was left off the new website, so both help desk screens wait for chats that can never arrive.

### Ticket desk
5. **An old event shows up in an empty system.** "Orientation Ceremony of Recruitment 10.0" appears as the current event and in the header, even with no data.
6. **A step is ticked that nobody did.** "Banner design" shows as done on a brand-new event.
7. **Sign out is hard to find.** It sits at the very bottom of the Event tab and nowhere else.
8. **Technical error text.** The Mail tab can say "Set the MAIL_RUNNER_TOKEN secret on the Worker and on GitHub", which means nothing to an organizer.
9. **On a laptop it is a stretched phone screen.** There's a wide empty middle, and the tabs stay pinned to the bottom of a big screen.
10. **Labels aren't tied to their boxes** on the sign-in form, so screen readers and password managers may not know which box is which.

### Campaigns
11. **A raw "Choose File" button.** It's the browser's plain grey file picker, unlike the drag-and-drop box in case files.
12. **Starting a send needs a trip to GitHub.** After Send, someone has to open GitHub and press Run workflow. The screen explains it, but it's an easy step to miss.
13. **A crowded phone header.** The logo, Sign out and the role text are squeezed together, and the role shows as "Test Helper (helper)".

### Case files
14. **It looks like a third product:** different header, different buttons, and a "Case desk" name that matches neither tool.

## 3. The plan: one organizer area

### One door
- One address, **`/organizer/`**, with one sign-in page.
- After sign-in, one menu on the left on a laptop and at the bottom on a phone: **Today**, **Events and tickets**, **Check-in**, **Emails**, **Case files**, **Help desk**, **Team** (super admin only), **Settings** (super admin only).
- One look for everything: the club colours, the same buttons, the same header.
- The old addresses forward to the matching page in the new area, so old bookmarks keep working.

### One kind of account, two roles
Every organizer gets one account, and each account is either a Super admin or a Helper.

| Can they... | Super admin | Helper |
| --- | --- | --- |
| Scan tickets at the door | Yes | Yes |
| Look up and search attendees, including phone numbers and other personal details | Yes | Yes |
| Fix an attendee's details, resend one ticket | Yes | Yes |
| Answer help desk chats | Yes | Yes |
| Fix rows in team lists | Yes | Yes |
| See case files and copy their links | Yes | Yes |
| Create or change events, import attendee lists | Yes | No |
| Send ticket emails or campaign emails to everyone | Yes | No |
| Upload, hide or delete case files | Yes | No |
| Delete anything, empty the trash | Yes | No |
| Export attendee lists (personal data) | Yes | No |
| Add, remove or reset organizer accounts | Yes | No |
| See the usage dashboard and settings | Yes | No |

Everything in the Helper column is a draft to agree on together.

Accounts would be managed from the Team page, so nobody needs to run commands to add a helper. A super admin types a name, and the page makes a one-time sign-in link for the helper, who sets their own password.

### What changes behind the scenes
1. **One account list** in `mibc-site-db`, with a role on each account. Today's organizers and campaign admins move into it.
2. **One sign-in** made by the main site. The campaign backend stops having its own logins and trusts the site, which tells it who is asking and what role they have.
3. **Role checks on the server, not only in the screens.** A helper who types a hidden address still gets "not allowed".
4. **One email budget.** Ticket and campaign emails count against the same 900-a-day allowance, and the Today page shows what's left.
5. **One help desk,** in one place. The help bubble goes back on the website, or the help desk is hidden until it does.

### Build order (each step ships on its own)
1. Shared look and the `/organizer/` shell, with links into the existing tools. This alone fixes "can't move between tools".
2. One account list and one sign-in, with the two roles. Move existing accounts.
3. Move each tool inside the shell: ticket desk, then case files, then campaigns, then help desk.
4. Team page for managing accounts; retire the old sign-in pages.
5. Clean up the quick-fix items (problems 5 to 13) as each tool moves.

## 4. What could go wrong, and the fallback

| Risk | What we do |
| --- | --- |
| The new sign-in breaks on event day | Every step ships behind the old pages, which stay working until the new one is proven at a real event. Cloudflare can roll the site back to the previous version in one click. |
| Moving accounts loses someone's login | Copy, don't move: the old account tables stay until everyone has signed in to the new area. |
| A helper sees or deletes something they shouldn't | Roles are checked on the server for every action, and every action is written to an activity log with who did it. |
| GitHub stops running the email senders | The senders can still be started by hand from GitHub. The plan also allows a later move to an email service Cloudflare can reach directly, such as Brevo, which the campaign sender already supports. |
| The daily email limit runs out mid-send | One shared budget, shown on the Today page. Sends pause and pick up the next day instead of failing. |
| Phone signal is weak at the venue | The check-in page keeps working offline for already-loaded attendees and syncs later. This is a new feature, to confirm with you. |
| Cloudflare or GitHub account trouble | Weekly database export to a file the super admin can download, and setup steps written down in `docs/setup.md`. |

## 5. Questions for our talk
1. Is the Helper column above right? In particular: can helpers fix attendee details? (Decided 2026-12-16: helpers can see personal details such as phone numbers.)
2. Should there be more than one super admin? Recommended: two, so one person being away never blocks the club.
3. Should the help desk stay? If yes, the help bubble needs to go back on the website.
4. Is the usage dashboard for super admins only, or should it go away?
5. Should the "Today" page show one event at a time or everything coming up?
