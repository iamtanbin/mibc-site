# One roof for all organizer tools: findings and plan

Written 2026-12-11. Decisions agreed 2026-12-17. Build steps 1 to 6 are built. Still open: some of problems 5 to 13, the separate case desk look, and automatic sender start, which needs the `GITHUB_DISPATCH_TOKEN` secret (see docs/setup.md). The Team page gives a new password to pass on instead of a sign-in link. Section 1 below describes the tools as they were before this work.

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
- **Two email senders** on GitHub Actions, one for tickets and one for campaigns. Both use the same Hostinger mailbox and shared its 900-a-day limit (2,700 since 2026-12-17), but neither knows about the other.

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

The Helper column was agreed on 2026-12-17. There are five super admins.

Accounts would be managed from the Team page, so nobody needs to run commands to add a helper. A super admin types a name, and the page makes a one-time sign-in link for the helper, who sets their own password.

### What stays in sync
1. **Accounts.** One account per organizer, with a role. Today's organizers and campaign admins move into it.
2. **Events.** One event list, used by tickets, emails and case files.
3. **People.** One list of people, so fixing a phone number or email once fixes it everywhere.
4. **Email limit.** Ticket and information emails count against the same 2,700 a day. The Today page shows what is left. A send bigger than what is left continues the next day.

### One email screen (agreed 2026-12-17)
One flow for every event. An event can send any number of information and ticket emails.

1. Create the event and upload the team CSV.
2. The system lists errors, such as a missing or repeated email. Fix them, then save the list.
3. **Emails**, **New email**, choose the event.
4. Choose who gets it: every member, team leaders only, chosen teams, or a few people.
5. A **Ticket** switch. When on, upload the ticket design, and every member being ticketed gets their own QR code by email. A ticket is never sent to a leader only.
6. Write the email, send a test to yourself, then send. The screen shows how many emails will go out.
7. At the door, choose the event on the scan screen, then scan. A code from another event is reported as the wrong event.

- A case goes out as a link to the case page, not as an attachment.
- Pressing **Send** starts the sending. Nobody has to open GitHub.
- Failed addresses are listed and can be fixed and resent on their own.
- Resending a ticket gives the person the same QR code.

### Team lists live inside events (agreed 2026-12-17)
- There is no separate team list. Every list of people belongs to an event.
- A person in a team event also has a team name and may be its leader. Workshop attendees do not.
- The menu becomes Home, Check-in, Events, Emails, Case files, Help desk.
- Current team lists are copied into events. The old ones are kept until the copy has been checked.

### Chat
- The help bubble goes on the public website first, before the other steps. Its ready-made answers are checked before it goes live.
- Any helper or super admin can answer. Visitors are told a reply may take up to a day.
- There is one help desk screen for organizers.

### Other decisions
- Only the current tools are included. No new systems for now.
- The existing tools move into the shared frame one at a time. Old pages keep working until the new area has worked at a real event.
- The usage page is for super admins only.
- After sign-in, a **Today** page shows upcoming events, unanswered chats and emails left today.
- Roles are checked on the server for every action.

### Build order (each step ships on its own)
1. Chat on the public website.
2. Shared look and the `/organizer/` frame and menu, with links into the existing tools.
3. One account list and one sign-in, with the two roles.
4. One event list and one people list.
5. The single email screen.
6. Move the remaining tools into the frame, add the Team page and retire the old sign-in pages.

Problems 5 to 13 are fixed as each tool moves. No date is fixed yet. Ticket scanning is not changed in the two weeks before an event.

## 4. What could go wrong, and the fallback

| Risk | What we do |
| --- | --- |
| The new sign-in breaks on event day | Every step ships behind the old pages, which stay working until the new one is proven at a real event. Cloudflare can roll the site back to the previous version in one click. |
| Moving accounts loses someone's login | Copy, don't move: the old account tables stay until everyone has signed in to the new area. |
| A helper sees or deletes something they shouldn't | Roles are checked on the server for every action, and every action is written to an activity log with who did it. |
| GitHub stops running the email senders | The senders can still be started by hand from GitHub. The plan also allows a later move to an email service Cloudflare can reach directly, such as Brevo, which the campaign sender already supports. |
| The daily email limit runs out mid-send | One shared budget, shown on the Today page. Sends pause and pick up the next day instead of failing. |
| Phone signal is weak at the venue | Offline scanning is not in the first version. Revisit if the door has signal trouble. |
| Cloudflare or GitHub account trouble | Weekly database export to a file the super admin can download, and setup steps written down in `docs/setup.md`. |
