<p align="center"><img src="brand/logo/lockup-horizontal.svg" alt="Plan My Event" width="360"></p>

# Plan My Event

**Your whole event team, on the same page.** Sub-events, tasks, budget, guests, invitations and RSVPs, with live updates for everyone involved.

**Live site: <https://planmyevent.run.place>** · [See a public event page](https://planmyevent.run.place/e/devfest-bhopal-2026)

![The dashboard of a wedding: countdown, what needs attention, tasks, budget and guest numbers](docs/screenshots/dashboard.png)

Most events in India are organized through WhatsApp groups, spreadsheets and phone calls. Nobody knows the real headcount, who paid the caterer, or which tasks are still open. Plan My Event replaces that with one shared space where a family, committee or team works together. The same app handles a five-function wedding and a 400-person conference.

## Try it

1. Open <https://planmyevent.run.place> and sign in with your email. You get a 6-digit code; there's no password.
2. Create an event from a template. It starts with ready-made tasks and budget categories.
3. Invite someone, or open the same event in two windows, and watch changes appear live.

To see a page as a visitor, open the [DevFest Bhopal 2026](https://planmyevent.run.place/e/devfest-bhopal-2026) demo event. No account is needed.

> The site runs on a very small free server (1 GB of memory), so it can be slow at times. It's a demo: please don't keep real event data there.

## Features

| Area | What it does |
| --- | --- |
| **Events and sub-events** | A wedding's haldi and reception, or a conference's sessions, each with its own time, venue and capacity. Templates for weddings, conferences, fairs and celebrations. |
| **Team and permissions** | Owner, Admin, Editor, Helper and Viewer, plus custom roles. A role can cover the whole event or only some sub-events. |
| **Tasks** | List and board views, assignees, due dates, priorities and subtasks. Helpers can update their own tasks. |
| **Budget** | Planned against actual by category, advances, part payments and upcoming dues, in rupees. |
| **Guests and households** | Invite "the Sharma family (4)" once instead of four people. Import guests from CSV. |
| **Invitations** | Each one gets a private link, so guests need no account. Printed cards can be tracked too: who delivers which card, and whether it arrived. |
| **Attendance** | Three ways to count: expected numbers only, RSVP, or open registration with limited places. |
| **Public event page** | Schedule, venues and places left, with registration protected from bots. |
| **Dashboard** | Countdown, overdue tasks, payments due, nearly full sub-events and headcounts, all live. |
| **Gallery** | Photo uploads, converted to web-friendly sizes in the background. |
| **Activity and undo** | Who changed what, and a way to undo it. |
| **Notifications** | Task assignments, due tasks and role changes. |

It works on phones and desktops, in light and dark themes, and respects reduced-motion settings.

| Tasks | Budget |
| --- | --- |
| ![Task list with due dates and assignees](docs/screenshots/tasks.png) | ![Budget totals and payments due soon](docs/screenshots/budget.png) |
| **Guests** | **Public event page** |
| ![Households with tags and invitation status](docs/screenshots/people.png) | ![A public conference page](docs/screenshots/public-event.png) |

<p align="center"><img src="docs/screenshots/dashboard-phone.png" alt="The same dashboard on a phone" width="260"></p>

## How it's built

```mermaid
flowchart LR
  B[Browser] -->|HTTPS| C[Caddy]
  C --> W[Web<br/>Next.js]
  C -->|/v1, live updates| A[API<br/>NestJS]
  C -->|photos| S[(SeaweedFS<br/>S3 storage)]
  A --> P[(PostgreSQL<br/>data + outbox)]
  A <--> R[(Redis<br/>cache, queues, signals)]
  K[Worker<br/>NestJS + BullMQ] -->|reads outbox| P
  K <--> R
  K --> S
  K --> E[Email]
```

It's a TypeScript monorepo (pnpm and Turborepo) with three apps and four shared packages.

### The apps

| App | Its job |
| --- | --- |
| [`apps/web`](apps/web) | The interface, in Next.js. It holds no business logic and gets everything from the API. |
| [`apps/api`](apps/api) | The NestJS REST API under `/v1`: sign-in, permission checks, rate limits, live connections, and OpenAPI docs in development. |
| [`apps/worker`](apps/worker) | Work that shouldn't slow a request down: sending email, importing CSVs, processing photos, daily reminders and clean-up. |

### The shared packages

| Package | Its job |
| --- | --- |
| [`packages/core`](packages/core) | The business rules. Every change to an event is an "action" here, with no framework code. |
| [`packages/db`](packages/db) | The PostgreSQL schema, migrations, queries and demo data, using Drizzle. |
| [`packages/contracts`](packages/contracts) | Zod schemas and types shared by the API, worker and web app, so they can't drift apart. |
| [`packages/config`](packages/config) | Shared TypeScript, lint and environment settings. |

### The services

| Service | Its job |
| --- | --- |
| **PostgreSQL** | The only source of truth. |
| **Redis** | Cache, job queues and live-update signals. Data isn't lost if it goes down. |
| **SeaweedFS** | S3-compatible file storage for photos. |
| **Caddy** | The only public entry point. It gets and renews the HTTPS certificates. |

## What happens when someone ticks off a task

1. The web app sends the change to the API, with the version of the task it was looking at.
2. The API runs the matching action in **one database transaction**: check the permission, check the version, save the change, write the activity log, and write a row to an "outbox" table.
3. The worker picks up the outbox row and tells everyone viewing the event that something changed.
4. Their browsers fetch the new data through the API, which checks *their* permissions.

## Engineering decisions worth a look

- **No lost side effects.** Emails and live updates are saved in the same transaction as the change ([transactional outbox](docs/decisions/003-transactional-outbox.md)). A crash or a Redis outage delays them but doesn't lose them.
- **One place for rules.** All changes go through the same actions, so permission checks and the activity log can't be skipped. Future AI and WhatsApp features will use them too.
- **Live updates that can't leak data.** The socket only says "this changed". The data always comes through the API and its permission checks.
- **No silent overwrites.** If two people edit the same thing, the second one is told instead of erasing the first one's work.
- **Safe retries.** Repeating a request on a bad connection doesn't create duplicates.
- **Capacity under pressure.** Registration locks the session while it counts places, so two people can't take the last seat.
- **Private links stay private.** Invitation links are derived from a secret key, and only their hashes are stored.
- **Exact money.** Amounts are whole paise, never decimals.

The reasons behind the bigger choices are in the [decision records](docs/decisions/).

## Tech stack

| Layer | Technology |
| --- | --- |
| Web | Next.js 16, React 19, Tailwind CSS 4, shadcn/ui, TanStack Query, Motion, next-intl |
| API | NestJS 11, Zod, OpenAPI, Socket.io, Better Auth |
| Background jobs | BullMQ, sharp |
| Data | PostgreSQL 17, Drizzle ORM, Redis 7 |
| Testing | Vitest, Playwright |
| Infrastructure | Docker Compose, Caddy, GitHub Actions, Oracle Cloud |

## Testing

About 365 unit and API tests cover the business rules, permissions and database behaviour. About 70 Playwright browser tests cover the main flows. GitHub Actions runs them on every pull request, along with linting, type checks, builds and migration checks.

## Deployment

The live site runs on one free Oracle Cloud server with Docker Compose, and costs nothing to run. The images are built on a laptop and copied over, and the memory settings are tuned to fit 1 GB. The [production runbook](infra/prod/README.md) covers the whole setup.

Still to come: automatic deployment from GitHub, off-server backups, and monitoring.

## Run it locally

You need Node 22 (see `.nvmrc`), pnpm 12.14.0 (`npm install -g pnpm@12.14.0`) and Docker.

```sh
git clone https://github.com/parva-jain/PlanMyEvent.git
cd PlanMyEvent
pnpm install
docker compose -f infra/docker-compose.yml up -d --wait   # Postgres, Redis, file storage, mail catcher
pnpm db:migrate
pnpm db:seed                                              # optional: the two demo events
pnpm dev
```

| What | Where |
| --- | --- |
| Web app | <http://localhost:3000> |
| API docs | <http://localhost:4000/v1/docs> |
| Email inbox (sign-in codes arrive here) | <http://localhost:8025> |

No `.env` files are needed locally. `pnpm db:seed` prints the demo users you can sign in as.

Run the same checks as CI:

```sh
pnpm lint && pnpm typecheck && pnpm test   # API tests use the Postgres and Redis started above
pnpm test:e2e                              # first time: pnpm --filter @pme/web exec playwright install chromium
```

## What's next

Planned for version 2, not built yet: updating an event by typing a sentence ("finalized the caterer, paid 20k advance"), a WhatsApp bot, QR check-in, custom RSVP questions, and a generated event website.

## Documentation

| Document | What's in it |
| --- | --- |
| [Product requirements](docs/PRD.md) | Users, features, roles and flows |
| [System design](docs/SystemDesign.md) | Architecture, queues, caching and failure modes |
| [Database design](docs/DatabaseDesign.md) | Tables, constraints and key queries |
| [API design](docs/APIDesign.md) | Endpoints, errors and concurrency |
| [Design system](docs/DESIGN.md) and [motion](docs/MOTION.md) | Visual language and animation |
| [Decision records](docs/decisions/) | Why the key choices were made |
| [Learning notes](docs/learning/README.md) | What each step taught me |
| [Status](docs/STATUS.md) | Progress, step by step |

## Author

Parv Jain
