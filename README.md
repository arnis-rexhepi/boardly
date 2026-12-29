# Boardly

**A Kanban board that teams use together, live.** Move a card and it moves on everyone's screen. You can see who is on the board, where their cursor is and which card they are editing.

**[See an example board](https://boardly-demo.vercel.app/share/XcExmDsqmdG7UEslg99duAirszpyO5da)**: no account needed. Open a card or the whiteboard; the people on it are made up.

**[Try it yourself](https://boardly-demo.vercel.app)**: sign up, create a workspace and start a board from a template. It is a demo, so due-date reminders are off and notification emails are not sent to visitors.

![A Boardly board. Jane is editing a card and Maya's cursor is on the board.](docs/screenshots/board.png)

**Contents:** [What you can do](#what-you-can-do) · [Run it on your computer](#run-it-on-your-computer) · [How it works](#how-it-works) · [Interesting problems I solved](#interesting-problems-i-solved) · [Tests](#running-the-tests) · [Project layout](#project-layout) · [Put it online](docs/deployment.md)

## What you can do

- **Work in teams.** Create a workspace and invite people by email. Each person has a role (see below).
- **Plan with boards.** Drag cards between lists with a mouse, a finger or the keyboard. Start from a blank board or a template: Sprint, Content calendar or Hiring.
- **Work at the same time.** See changes, cursors and who is editing what, without reloading.
- **Put the details on a card.** Description (several people can type in it at once), checklists, labels, members, due date, files and a cover.
- **Talk about it.** Comments with @mentions and emoji reactions.
- **Stay informed.** Notifications in the app and by email when someone mentions you, assigns you a card, or a card is due within 24 hours.
- **Find things.** Filter a board by keyword, label, member or due date, or search all your boards with ⌘K.
- **Fix mistakes.** Undo and redo, a history for every card and board, and an archive you can restore from.
- **Keep working offline.** Changes to the board are saved in your browser and sent when you are back online.
- **Share a board** through a public, view-only link. No account needed to open it.
- **Think on a whiteboard.** Every board has one, with shared sticky notes that can be turned into cards.

| A card | The whiteboard |
|---|---|
| ![An open card with a description, a checklist and comments](docs/screenshots/card.png) | ![Sticky notes on the whiteboard, with another person's cursor](docs/screenshots/whiteboard.png) |

### Roles

| | Admin | Member | Guest |
|---|:-:|:-:|:-:|
| See boards | ✓ | ✓ | ✓ |
| Create and edit boards, lists and cards, and comment | ✓ | ✓ | |
| Turn a public link on or off | ✓ | ✓ | |
| Invite and remove people, change roles | ✓ | | |

## Run it on your computer

You need [Node.js](https://nodejs.org) 24 or newer, [pnpm](https://pnpm.io/installation) and [Docker](https://www.docker.com/products/docker-desktop/).

**1. Install the packages and create your settings file**

```bash
pnpm install
cp .env.example .env.local
```

**2. Add your Clerk keys.** Clerk handles sign-in and is the only service you must set up. It has a free plan.

1. Create an application at [clerk.com](https://clerk.com).
2. Turn on **Organizations**. Boardly uses them as workspaces.
3. Under **User & authentication → User model**, tick **Require first and last name**. Otherwise people who join by invite are never asked for their name.
4. Copy the two keys from **API keys** into `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` in `.env.local`.

**3. Start the database and the app**

```bash
pnpm db:up        # starts Postgres in Docker, on port 5434
pnpm db:migrate   # creates the tables
pnpm dev
```

Open <http://localhost:3000> and sign up.

### Turn on more features

Each of these is optional and has a free plan. Copy the key from the service's **API keys** page into `.env.local`, then restart the app. For UploadThing, copy the token shown for **SDK v7+**.

| Service | What it adds | Without it | Setting |
|---|---|---|---|
| [Liveblocks](https://liveblocks.io) | Live updates, cursors, writing together, the whiteboard | Boards work, but you reload to see other people's changes | `LIVEBLOCKS_SECRET_KEY` |
| [UploadThing](https://uploadthing.com) | Files and cover images on cards | The attach button is disabled | `UPLOADTHING_TOKEN` |
| [Resend](https://resend.com) | Notification emails | Emails are printed in the terminal instead | `RESEND_API_KEY` |
| [Inngest](https://www.inngest.com) | Due-date reminders, and trying again when an email fails | No reminders; other emails are sent once | `INNGEST_DEV=1` |

Invite emails are sent by Clerk, so they don't need Resend. Until you verify a domain in Resend, it only delivers to your own address.

**Reminders** run every 15 minutes. Locally, they also need Inngest's dev server running next to the app. No Inngest account is needed:

```bash
npx --ignore-scripts=false inngest-cli@latest dev --no-discovery -u http://localhost:3000/api/inngest
```

You can watch each run at <http://localhost:8288>.

## How it works

| Part | Built with |
|---|---|
| App | Next.js, React, TypeScript |
| Look and feel | Tailwind CSS, shadcn/ui, dnd-kit (drag and drop) |
| Sign-in and teams | Clerk |
| Live updates | Liveblocks, Yjs, Tiptap (text editor) |
| Database | Postgres with Drizzle ORM |
| Files, email, scheduled jobs | UploadThing, Resend, Inngest |
| Tests | Vitest, Playwright, GitHub Actions |

```mermaid
flowchart LR
  You[Your browser] -- "1: change" --> Server[Next.js server]
  Server -- "2: check and save" --> DB[(Postgres)]
  Server -- "3: announce" --> Live[Liveblocks]
  Live -- "4: show it" --> Others[Everyone else's browser]
  You <-- "cursors, shared text, sticky notes" --> Live
  Live -- "copy of the text" --> Server
  Server -- "emails and reminders" --> Jobs[Inngest and Resend]
```

What happens when you move a card:

1. **The card moves on your screen at once**, and the change is sent to the server.
2. **The server checks it.** Is the input valid, and may this person do this? If so, it saves the change in Postgres.
3. **The server announces it** through Liveblocks to everyone who has the board open.
4. **Their browsers show it.** If the server said no, your screen goes back to how it was.

Postgres is the main record of boards, lists, cards and comments. Cursors, shared text and sticky notes change many times a second, so they go straight through Liveblocks. The text is then copied to Postgres so that search can find it.

## Interesting problems I solved

### 1. Two people move cards at the same moment
If cards were numbered 1, 2, 3, every move would renumber the list and two moves could clash. Instead, each card has a **sort key that always leaves room for another between two neighbours** (fractional indexing), so a move changes one card only. The server locks the board while it picks the key, and a unique index makes sure no two cards in a list share one. The browser asks for "after card X" rather than sending a key. If X has gone, the card goes to the end of the list instead of failing.

### 2. Moves feel instant, but the server can still say no
Every change is a small command, such as `moveCard`. The browser applies it right away and puts it in a queue, which sends commands **one at a time, in order**. Before each one, it keeps a copy of what will change. If the server refuses, the copy is put back and the board is loaded again.

### 3. Old news must not overwrite new
Updates can arrive late or twice. Each one carries the full record and the time it was changed, and the browser **ignores anything older than what it has**. While your own change is on its way, updates for that same card wait. Otherwise the card you just dropped could jump back for a moment.

### 4. Working offline
The same queue is saved in the browser, so changes survive a lost connection or a sign-in that has run out. Sending one twice is harmless, because the browser chooses the ids and commands say "checked" or "unchecked", never "flip it". Once back online, the queue is sent and the board is loaded again to catch up. Descriptions use Yjs, which merges text that several people wrote at the same time.

### 5. Searching text that lives somewhere else
Descriptions are written in Liveblocks, but search runs in Postgres. When a description changes, Liveblocks calls the app (a webhook), which saves the plain text in Postgres. Closing a card does the same, so search also works locally, where webhooks can't reach you.

### 6. Guests really can't edit
Hiding buttons is not security. **Every change is checked on the server**, and Liveblocks gives guests and public visitors read-only access. When someone's role changes or they are removed, their open pages reload and ask for access again. A board you may not see answers "not found", so nobody can find out which boards exist.

One limit: Liveblocks access lasts up to an hour and can't be cancelled early. Someone who tampers with their browser to ignore the reload could edit descriptions and sticky notes until it runs out. They could not change anything else.

### 7. Testing live features
The browser tests open **two browsers as two different people** on one board. One adds, moves and undoes changes while the test checks that the other sees each one without reloading. Another test goes offline, makes a change, and checks that it is saved after reconnecting.

## Running the tests

```bash
pnpm lint
pnpm typecheck
pnpm test         # rules such as ordering, permissions and filters
pnpm build
pnpm test:e2e     # real browser; needs your Clerk keys
```

Before the first `pnpm test:e2e`, install the browser with `pnpm exec playwright install chromium`.

The two-person tests also need a Liveblocks key and two Clerk users in the same workspace. Put their emails and the workspace's name from its address (the part after `/w/`) in `E2E_USER_A_EMAIL`, `E2E_USER_B_EMAIL` and `E2E_WORKSPACE_SLUG`. Without these settings, the two-person tests are skipped.

GitHub Actions runs everything except the browser tests on every pull request. To include those, set the repository variable `RUN_E2E` to `true` and add the keys and test users listed in [ci.yml](.github/workflows/ci.yml).

## Project layout

```
src/
  app/              pages and API routes
  components/
    board/          the board: drag and drop, live updates, offline queue
    whiteboard/     sticky notes
    app/            header, search, notifications
    workspace/      boards list, members, invites
    ui/             basic building blocks (buttons, dialogs)
  lib/              rules without a screen or database: ordering, permissions, filters
  server/
    actions/        every change a person can make starts here
    db/             database tables and connection
    inngest/        scheduled and background jobs
  emails/           email template
drizzle/            database migrations
docs/               deployment guide and screenshots
tests/unit/         unit tests
e2e/                browser tests
```

To run Boardly on your own domain, follow [Putting Boardly online](docs/deployment.md).
