# Project status

Last updated: Dec 29, 2026 · Updated at the end of every working step.

## Current focus

**Now: milestone 10, deployment** on `feat/m10-deployment`. Every MVP milestone is built and merged (PRs #1 and #2 squashed, #3–#10 rebase-merged).

### Start here (next session)

1. **Live since Dec 29** at <https://planmyevent.run.place>, demo data loaded, on a stopgap server:
   - Oracle `VM.Standard.E2.1.Micro` (x86, 1 GB, Mumbai), with `infra/prod/compose.small.yml` (README "On a 1 GB server"). Files are in `~/pme` on the server; images are built on the Mac and copied over SSH. Good for a demo with a few people, not for real events.
   - The user can't sign in to the Oracle console. Until that's fixed, a stopped server or a lost public IP can't be recovered.
   - Next: get the console login back and move to an A1 server (1 OCPU / 6 GB is enough), or rent a 4 GB server.
   - Not checked: a server reboot. There are no backups yet.
   - The PR from `feat/m10-deployment` to `main` is open; the user rebase-merges it.
   - Known bug: on a long public event page, everything below the title stays invisible until the visitor scrolls. `RevealGroup` (`apps/web/src/components/motion/reveal.tsx`) waits for 20% of the group to be visible, which a group taller than about four screens can't reach at first. Fix it, then rebuild and redeploy the web image.
2. Then 10d, 10e and 10f.

### Milestone 10 (in progress)

Branch `feat/m10-deployment`. Hosting decided Dec 3 ([decision 012](decisions/012-self-hosted-on-oracle-free-tier.md)): one Oracle Cloud Always Free ARM server running everything in Docker Compose (Hetzner CX22 as the fallback). Amended Dec 5, when the user chose ₹0 and going live first:
- free DNSExit domain `planmyevent.run.place` (not on the Public Suffix List, so no Cloudflare zone);
- Caddy serving one address (`/v1` and `/socket.io` go to the API) plus `s3.<domain>`;
- SeaweedFS on the server instead of R2, and Gmail SMTP with an app password (Resend refuses free domains);
- images built on the server.

CI-built images, backups and monitoring come after go-live.

| Step | What | Status |
| --- | --- | --- |
| 10a | Ready the code: Next.js 16.4.6 (security advisory); `CLIENT_IP_HEADER` on the API (`cf-connecting-ip` behind Cloudflare; rate limits, Turnstile and Better Auth read the visitor, not the proxy); `migrate` image is the compiled `@pme/db` (`dist/migrate.js`, 188 MB, no toolchain); web builds in its own `web-build` stage with `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_GOOGLE_SIGN_IN`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` build arguments (an empty one falls back); venue `mapUrl` http(s) only; `safeReturnTo` resolves with `new URL` and requires the same origin | Done |
| 10b | Production stack, `infra/prod/`: `compose.yml` (project `pme-prod`; Caddy 2.11.9 is the only service with ports, 80/443; Postgres, Redis, SeaweedFS with its S3 users from a compose `configs` block; migrate, api, worker, web built from `infra/Dockerfile`; `tools` profile with the full toolchain for `pnpm db:seed`); Caddy has network aliases `<domain>` and `s3.<domain>`, so containers calling the public addresses reach it directly; the API signs upload links for `https://s3.<domain>`, and the worker and seed use `http://seaweedfs:8333`; `Caddyfile`; `.env.example`; `README.md` runbook (Oracle instance and Security List, DNSExit A records, Oracle's own iptables rules, key-only SSH, unattended upgrades, Docker, day-to-day commands). Worker `EMAIL_SKIP_RESERVED` (unset: on for Resend only; prod sets it true for either transport); prod email is `EMAIL_TRANSPORT` smtp (Gmail) by default; resend for a paid domain later. Smoke-tested on this Mac (ARM) with `DOMAIN=localhost`: all healthy, migrations, pages, `/v1`, socket.io, the sign-in email, the seed through `tools`, photos processed and served from `s3.`, the private bucket refusing anonymous reads. The public page's server render can't reach `https://localhost` from inside the container, which is a test artifact | Done |
| 10c | Go live: the user creates the Oracle server, adds DNS, sets up the server and starts the stack following the README; then the hosted seed and a check by hand. Live on the 1 GB Micro with `compose.small.yml`; the Dockerfile now compiles on the building machine's own chip and only the final stages are for the target. Checked: HTTPS, pages, public event page render, WebSocket, sign-in email through Gmail, photos | Done (stopgap server) |
| 10d | After go-live: Sentry, Google sign-in (test mode), R2 if wanted | |
| 10e | CI/CD: GitHub Actions builds arm64 images, pushes to GHCR, deploys over SSH, migrates, health-checks, rolls back | |
| 10f | Operations: nightly `pg_dump` to R2 and a restore drill, uptime monitor, logs, runbook | |

Working style: a step at a time with a pause for the go-ahead; one learning note per step in `docs/learning/`; STATUS updated every step; one-line commits staged by file name; PRs rebase-merged.

### Milestone 9 (done)

Branch `feat/m9-seed-data`. `pnpm db:seed` writes the demo directly (fixed ids, one transaction, safe to rerun; re-running resets the demo events), with dates relative to the day it runs. Used locally (sign in as a demo user through Mailpit) and on the hosted site (demo users are plus-addresses of `DEMO_EMAIL_BASE`; real visitors sign up with their own email and make their own events). Design: `docs/superpowers/specs/2026-12-02-m9-seed-data-design.md`. Decided Dec 2: no plan documents per step; steps are built directly.

| Step | What | Status |
| --- | --- | --- |
| 9a | Seed framework: `packages/db/src/seed/` with `seedId(key, namespace)` (UUIDv7-shaped, from a hash; the namespace keeps tests apart), `createSeedClock(today, timeZone)` on contracts' time helpers, `demoEmail` and `parseEmailBase` (`DEMO_EMAIL_BASE`; without it `@demo.test`), `runSeed` in one transaction; six demo users (Priya, Rahul, Meena, Arjun, Ananya, Kabir) with personal workspaces, reusing an account already signed up with a demo email; `SEED_TODAY` override. Worker skips `.test`, `.example`, `.invalid`, `.localhost` addresses when sending through Resend (decision 011); Mailpit still gets everything | Done |
| 9b | Sharma Wedding (`seed/wedding.ts`, shared pieces in `seed/event-shell.ts`): starts 18 days after the seed runs, Asia/Kolkata, budget ₹40 lakh, guests per sub-event; three venues and five sub-events (Haldi, Mehendi, Sangeet, Wedding invite-only; Reception dinner RSVP), the mehendi's capacity set so it is 94% full; standard roles plus "Card distributor"; seven members (Priya owner, Rahul admin, Kavya Joshi editor, Meena, Sunita Sharma and Vikram Rao card distributors, Arjun helper on the sangeet only; the three extras are `@demo.test`); 120 households (392 guests) with contacts on made-up `+91 99999 0xxxx` numbers and `@demo.test` emails; invitations (family to all five, relatives from the mehendi, the rest to the wedding and reception; delivered in person, sent digitally, 15 not sent) with links derived from `INVITATION_LINK_KEY` and attendance answered per sub-event; 40 tasks (the template's 12, mostly done, plus 28; 3 overdue, 5 due this week, 2 blocked, 4 subtasks); the template's 12 categories and 25 expenses in every payment state (4 due within 6 days); back-dated activity and six notifications. Seeded randomness is reproducible (`seed/random.ts`). `deleteEvents` moved from the test helpers to `seed/reset.ts` (now also clears the event's outbox rows); a re-run resets the event. The CLI prints a sample guest link. Tests check the dashboard numbers, Arjun's and Meena's scoped views, the link hash and the reset | Done |
| 9c | DevFest Bhopal 2026 (`seed/devfest.ts`): one day 10 days after the seed runs, open registration, public page `/e/devfest-bhopal-2026`; three halls and 12 sessions (4 slots × Web, AI and ML, Cloud; 150, 120 and 100 places), all public with `groupLabel` as the track; Ananya owner, Rohit Nair editor (`@demo.test`), Kabir helper; 400 registrants written as the public form writes them (contact tagged `registered`, invitation sent digitally, a `registered` row per session; at most one session per slot; a few cancelled), most in the last fortnight, filling exactly the two morning AI talks; 20 tasks (2 overdue), the template's 8 categories and 9 expenses; activity (registrations through links) and notifications. Gallery: six "stage lights" photos drawn in code (`seed/photos.ts`, a small PNG encoder; no image files or licences in the repo) uploaded to storage (`seed/storage.ts`, S3 env like the worker's) as pending media with `media.process` outbox rows, so the real worker makes the WebP versions; the job id carries the run time so a re-seed processes them again. A re-seed first removes the files of every photo in the demo events. Without reachable storage the gallery is skipped with a warning. `@aws-sdk/client-s3` added to `@pme/db` dev dependencies. The CLI prints the public page, a registrant's link and the full sessions | Done |
| 9d | Review, docs, PR: seeded RSVPs are logged as `attendance.respond` like real ones (were `attendance.update`, which the feed offered to undo); seed tests get 60 s timeouts (a whole seed takes seconds under the full parallel run, and a timed-out seed raced its own clean-up); CLAUDE.md status and `db:seed` row; DatabaseDesign "Seed data" describes what the seed does and needs; full unit and API suites; learning note 57; PR to `main` | Done |

### Milestone 8 (done)

Branch `feat/m8-registration-dashboard`. Backend step, then web step, per feature; a review step ends with the PR. Screens without Stitch designs (public page, registration, gallery, notifications) are built from DESIGN.md (decided Nov 18). Task comments and due-date reminders stay V2 (PRD lists them there); "task due" notifications come from a daily scan instead.

| Step | What | Status |
| --- | --- | --- |
| 8a | Notifications and the scheduled queue: `notifications` (migration 0009, `dedupe_key` with a partial unique index); actions write the rows in their own transaction through core's `notify()` (task assigned on create and on new assignees, role changed when the roles really change; never to the person acting) and `notification.new` to `user:{id}` through the outbox; `GET /v1/notifications` (cursor, `unread`, `unreadCount`) and `POST /v1/notifications/read` (`ids` or `all`); worker `scheduled` queue with `upsertJobScheduler`: outbox cleanup (published over 7 days) and idempotency cleanup hourly, read notifications over 90 days daily, and a 30-minute `task_due` scan (events past 08:00 local with assigned unfinished tasks due on the local date, one transaction per event, deduped per task and day); `SCHEDULED_JOBS_ENABLED` | Done |
| 8b | Dashboard backend: `GET E/dashboard` (route needs `event.view` anywhere): countdown (days to go in the event's time zone, next sub-event), tasks (top-level counts, overdue, due this week, 5 upcoming), budget (totals, payments due within 6 days, by category), headcounts per scope, sub-events with capacity and `taken`, invitation distribution, registrations (people, waitlist, 14 days by day), team size; each section null without its permission and filtered to the caller's sub-event scope. One aggregate per event split by sub-event (`loadDashboardAggregate`), projected per member by core's `dashboardFor`; cached at `dash:v1:{eventId}:{generation}` for 30 s with a stampede lock (others wait up to 0.5 s) and Postgres fallback. The relay bumps `dash-gen:{eventId}` on task, expense, category, invitation, attendance, sub-event, event and member changes and sends `dashboard.changed`, throttled across workers to once a second per event with a trailing signal. "Needs your attention" is derived on the web | Done |
| 8c | Dashboard and notifications web: event home is the dashboard (Stitch dashboards; MOTION.md 6.5): countdown chip and next sub-event; "Needs your attention" derived on the web (overdue tasks, payments due this week, sub-events at 90% of capacity) with ListPresence; stat cards (tasks ring, budget committed, guests confirmed of expected, team) in a RevealGroup with CountUp and ProgressFill; upcoming deadlines with All / This week / Overdue and tick-off (row collapses out, API refusal brings it back); sub-events with capacity fill; budget by category (top 5, BudgetBar); registrations this week (7-day bars, hidden table) or invitation distribution when there are no registrations; each card only when the API sent its section. `dashboard.changed` and `notification.new` handled in `useLiveEvent`. Bell in the event top bar (unread badge pops with `overshoot`, one 8° wiggle when the count rises) opens notifications in a side panel or sheet: newest first, unread tint, mark one by opening it, mark all, show older; links to the task or the team page. Playwright `dashboard.spec.ts` (two people; desktop and phone) | Done |
| 8d | Open registration backend: `GET /v1/public/events/{slug}` (`publicEventPage`: public sub-events with venues, capacity, places left and registration state open/full/closed/not_open; whole-event guests get one event-level state with the fewest places left; 404 for draft, archived, unknown, or nothing public; `Cache-Control: public, max-age=60`, 120/min per IP) and `POST …/registrations` (5/min per IP, Cloudflare Turnstile via `TURNSTILE_VERIFIER` → `captcha_failed`, Idempotency-Key scoped per event page; core `registerForEvent` as a new `visitor` actor: contact matched by email, else phone (a phone match never takes a typed email), already-listed people get the link re-sent with the same response, capacity checked with sub-events locked `for update` in id order, invitation `sent_digitally` with rows `registered`, `registration-confirmed` email with the magic link through the outbox). Registrants cancel through their link (RSVP attending false → cancelled, `canCancel` on the invite page) and registering again reopens the same rows. `POST E/attendance` walk-ins (`createAttendance`: new or existing contact, an existing row for the guest or their household takes the new status, no capacity check). Error codes `captcha_failed`, `registration_closed`; `TURNSTILE_SECRET_KEY` (dev default: Cloudflare's always-pass test secret) | Done |
| 8e | Public event page and registration web (built from DESIGN.md; Registrations tab after Stitch "DevFest Bhopal 2026 — Registrations"): `/e/{slug}` server-rendered (fetch revalidated every 60 s, metadata from the event, 404 page for nothing public) with the invite page's header, public schedule with places left and state chips, and the register form (name, email, phone, sessions with per-sub-event guests, party stepper 1–10, Cloudflare Turnstile widget via `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, Idempotency-Key per send, capacity_full re-renders the page); invite page shows "Your registration" with a two-step Cancel and "Register again" (`event.slug` added to the invite contract); Settings enables Open registration (a sub-event set to it also becomes public) and shows the public link with Copy and Open; People → Registrations tab (registered count, per-session capacity cards, searchable registrants with sessions and time, Register attendee panel → `POST E/attendance`). The API skips Cloudflare for its always-pass test secret, so dev and e2e run offline. Playwright `registration.spec.ts` (register, emailed link, cancel; organizer tab and walk-in; private event 404) | Done |
| 8f | Media backend: `media` (migration 0010: bucket, storage_key, variants, uploaded_at, version) and `expenses.receipt_media_id` (composite FK); `POST E/uploads` (gallery: photos, gallery.upload; receipt: photos or PDF, budget.edit; scope from subEventId; 15 MB) creates the row and returns a presigned PUT (10 min); `POST E/media/{id}/complete` checks the object with HEAD (409 `not_uploaded`, 413) and queues `media.process`; worker `media` queue (concurrency 3): real type from the bytes, WebP 320/1600 px upright without EXIF/GPS, original deleted, PDF receipts kept, anything else failed and deleted; `finishMediaProcessing` sends entity.changed; `GET E/media` (ready + my own pending; albums), `GET …/{id}`, `GET …/{id}/url` (5 min signed link, receipts need budget.view there), `PATCH`/`DELETE` (gallery.manage, If-Match); daily `media-cleanup` (unconfirmed after a day, deleted after 30 days: files, then rows, clearing receipt links). S3 env on API and worker (SeaweedFS defaults); SDK checksums `WHEN_REQUIRED` so presigned PUTs work on R2 and SeaweedFS | Done |
| 8g | Gallery web and receipts (built from DESIGN.md): Gallery page replaces the last section placeholder (the `[section]` route and `SectionPlaceholder` are gone): album chips (all, whole event, each sub-event), multi-file upload straight to storage with XHR progress (three at a time, JPEG/PNG/WebP, 15 MB), processing and failed tiles, grid of 320 px WebP thumbs that arrive live (`entity.changed` for media, plus a 5 s poll while any is processing), full-screen viewer (1600 px, previous/next and arrow keys, caption edit and two-step delete for gallery.manage); expense form gets a Receipt field (photo or PDF to the private bucket, processing state, View opens a 5-minute signed link, Remove). Playwright `gallery.spec.ts` runs the real worker: photo processed, captioned, deleted; PDF receipt attached and saved | Done |
| 8h | Review, fixes, PR: receipt details (`GET E/media/{id}`, `?kind=receipt`) limited to budget viewers where they belong; deleting a photo now queues `media.purge`, which removes its files at once (a deleted photo stopped being public only after 30 days); full unit, API and Playwright suites; learning note 53; PR to `main` | Done |

### Milestone 7 (done)

Contacts, households, CSV import; invitations, magic links, RSVP; guest-scope switch; the People pages and the guest's invite page. Merged as rebase of PR #8.

| Step | What | Status |
| --- | --- | --- |
| 7a | Contacts and households backend: `households` and `contacts` (migration 0007, trigram and tag indexes), phones normalized to E.164 (+91 for Indian numbers), create, update, delete and restore actions with undo, primary contact from the household's own, `E/households` and `E/contacts` with search (name, email, phone), tag and household filters; guest entries hidden from activity feeds of members without `guests.view` | Done |
| 7b | CSV import: `POST E/contacts/import` checks the file and mapping (422) and queues a job through the outbox (Idempotency-Key, 10 per hour per event); the worker's `imports` queue imports 500 rows per transaction as the member who started it, matching guests by phone or email and only filling blanks, households from a column; progress over `job.progress` and `GET /v1/jobs/{id}`; per-row errors with line numbers | Done |
| 7c | Invitations and attendance backend: `invitations`, `invitation_sub_events` and `attendance` (migration 0008); links derived with HMAC from id and token version under `INVITATION_LINK_KEY`, only their SHA-256 stored; invite a household or contact (sub-events when guests are per sub-event), bulk invite up to 200 with skipped guests reported, no double invites through a household; delivery status and distributor (who may mark their own cards delivered without `guests.invite`), bulk delivery updates; share link with a WhatsApp message to the primary contact's phone; regenerate; withdraw cancels attendance and undo brings answers back; `E/attendance` list and corrections in sub-event scope | Done |
| 7c.1 | Guest scope switch: `POST E/guest-scope` (event.settings) checks at once, answers 202 and queues the switch on the imports queue; one per event at a time (409 `job_already_running`); the worker runs it in one transaction holding the event row: copies every whole-event answer onto each sub-event, or merges each guest's answers (most committed status, largest party), relinks invitations and sets sub-event response modes; RSVP and invitation actions read the event `for share` so they wait for it; one activity entry and `entity.changed` make every screen re-read. `responseMode` on `PATCH E`. Settings "People and responses": switch with dialog, job progress and check; response mode for the event or per sub-event | Done |
| 7d | Public invite and RSVP: `GET /v1/public/invites/{token}` (the event, the guest's name, their scopes with times, venues and answers; never other guests or headcounts; opening noted at most hourly) and `POST …/rsvp` (Idempotency-Key scoped to the link, last answer wins, only invite + RSVP scopes on the invitation); 404 for an unknown or regenerated link, 410 `link_revoked` for a withdrawn one; rate limits per IP and per link (reads fail open, RSVPs fail closed); answers logged as "Sharma family (link)" on channel `public_link` and pushed live to organizers | Done |
| 7e | People web: Guests (households or everyone, search, tag, invitation and distributor filters, bulk invite and distributor), guest panel (household with members and primary contact, expected-count stepper, single person, invitation card with delivery, distributor, share, new link, withdraw with undo, replies an organizer can correct), Invitations (delivered or sent bar, by distributor with progress rings, mark delivered then move, send on WhatsApp one by one), Responses (headcounts, per sub-event), CSV import in four steps with live progress, "Cards to deliver" for distributors linked from the event home; guest entries named in Activity | Done |
| 7f | Invite page web: `/i/{token}` with no account; cover in the event accent, greeting, the guest's own schedule in the event's time zone with maps, yes or no and how many per scope (invite-only parts listed), a new Idempotency-Key per reply, confirmation with drawn check and confetti once per invitation, change reply, calendar file built in the browser; withdrawn, unknown and busy links explained; no referrer and noindex so the token stays private. `Button asChild` now renders its icon (ten links had lost theirs) | Done |
| 7g | Review: undo refuses invitation and attendance changes made before a guest-scope switch (409 `conflict`, reason `guest_scope_changed`); a Postgres lock timeout answers 503 `service_unavailable` with `Retry-After: 2` instead of 500, and the invite page says the hosts are updating | Done |

Contacts and households need whole-event `guests.view` and `guests.edit`; members scoped to sub-events see guests through invitations and attendance only. Guests never see other guests.

### Milestone 6 (done)

Tasks with a list and keyboard-draggable board, budget categories and expenses with payments, quick add, subtasks inline, and the review fixes. Merged as rebase of PR #7 (`7eb24fd`).

### Milestone 5 (done)

Activity log with undo, live updates through the outbox and Socket.io, the Activity page and the undo bar. Merged as rebase of PR #6 (`311e4e8`).

### Review fixes (done)

The 7 major findings from the milestone 1–4 reviews, each with a test that failed first; the milestone 4 QA spec in `apps/web/e2e/qa-m4.spec.ts`. Merged as rebase of PR #5 (`9545c75`). Minor findings are under Follow-ups.

### Milestone 4 (done)

Members, roles and permissions with sub-event scopes, the permission guard and cache, the Team page, roles, the role editor and the join page. Merged as rebase of PR #4 (`fb4dff4`).

### Milestone 3 (done)

Events from templates, sub-events, venues, modules; the web app's My events, wizard, Schedule and Settings. Merged as rebase of PR #3 (`b999f80`).

### Milestone 2 (done)

Sign-in with Google and email codes, personal workspaces, the outbox relay with email delivery (decisions 009, 010). Merged as `c70f574`.

### Milestone 1 (done)

Working style: since Oct 26, larger steps (a feature or milestone slice each), short summaries, a pause between steps; one learning note per feature in [`docs/learning/`](learning/README.md), grouped by topic.

**Current track: home page with motion** (changed Oct 24 from the backend-first order). Steps, each reviewed before the next:

| Step | What | Status |
| --- | --- | --- |
| A | Web foundation: Next.js, Tailwind tokens (light + dark), fonts, next-intl, icons, `/dev/ui` | Done |
| B | Motion tokens (`src/lib/motion.ts`, `src/styles/motion.css`) | Done |
| C | `MotionConfig reducedMotion="user"` + `LazyMotion`, reduced-motion override on `/dev/ui` | Done |
| D | Motion components (MOTION.md §4) on `/dev/ui` with a reduced-motion toggle | Done |
| E | Base UI components: Button, Badge, Card, Tabs, Accordion | Done |
| F | Home page with its MOTION.md §6.2 motion (header + hero `4a638d3`, problem `34f4b71`, palette `e8a4c27`, remaining sections in one commit at your request) | Done |
| G | Playwright (normal + reduced motion), Lighthouse mobile ≥ 90, no layout shift | Done |

After the home page: item 9 (Docker Compose) → 10 (CI) → 11 (backend tests) → 12 (docs) → rest of item 8 (app shell) → milestone 2 (auth).

**Home page track complete.** Items 9 (compose, Dockerfiles) and 10 (CI) done; draft PR [#1](https://github.com/parva-jain/PlanMyEvent/pull/1), CI green in about 1.5 min. Item 11 backend tests done: 11a unit tests, 11b API tests against the real app, Postgres and Redis. Item 12 docs done (CLAUDE.md commands, README getting started); root `db:*` scripts now build `@pme/db`'s dependencies first, since a fresh clone failed without them. Item 8 app shell done (Oct 26). **Milestone 1 is complete**: next, mark PR #1 ready and merge, then milestone 2 (auth).

Step G (Oct 24): `pnpm test:e2e` runs 8 Playwright smoke tests on desktop and phone (16 runs, all pass) against a production build on port 3100: every section renders, CLS 0 and no console errors in normal and reduced motion, header scroll state, use-case tabs (mouse and keyboard), FAQ, AI teaser typing, and reduced motion leaving drift and typing off. Lighthouse mobile over five runs at load average ~5: performance 92–96 (median 96), accessibility, best practices and SEO 100, CLS 0, TBT 50–150 ms, simulated LCP 2.7–3.3 s, observed LCP 103–197 ms.

**Stitch:** read directly through the Stitch MCP server (project "Plan My Event Design System"). Screens are references, rebuilt with our tokens, components and translation keys (CLAUDE.md rule 14).

## Milestone 1 checklist

| # | Item | Status | Commit |
| --- | --- | --- | --- |
| 1 | Root tooling: pnpm workspaces, Turborepo, tsconfig, ESLint, Prettier, Husky + lint-staged, `.nvmrc`, engines | Done | `5bff76e` |
| 2 | `packages/config`: tsconfig presets, ESLint presets, Zod env validation (`defineEnv`, `devDefault`) | Done | `d5d5375` |
| 3 | `packages/contracts`: problem+json schema and error codes, health schemas, value sets | Done | `5b2d109` |
| 4 | `packages/db`: Drizzle + node-postgres, migrate/seed scripts, citext + pg_trgm migration, UUIDv7 helper | Done | `79b0092` |
| 5 | `packages/core`: `ActionContext`, `runAction` with placeholder permission/activity/outbox hooks, tests | Done | `050da31` |
| 6 | `apps/api`: env config, pino + request ids, `/v1` prefix, health live/ready, problem+json filter, Zod validation, OpenAPI 3.1 at `/v1/docs`, CORS, graceful shutdown, optional Sentry, `/live` gateway stub | Done | `5eaf00c` |
| 7 | `apps/worker`: BullMQ connection, sample queue/producer/processor, graceful shutdown | Done | `7e5f995` |
| 8 | `apps/web`: tokens, fonts, shadcn components, Lucide, Motion, next-intl, TanStack Query, favicons, app shell, `/dev/ui`, status widget | Done: foundation (step A, `c9896b5`), home page track above, app shell at `/app` (sidebar, rail, bottom bar, event switcher, quick add, API status widget) | |
| 9 | `infra/`: docker-compose (Postgres 17, Redis 7, SeaweedFS + bucket, Mailpit), Dockerfiles, `.env.example` | Done: compose, `infra/Dockerfile` (targets api, worker, web, migrate), `app` profile; `.env.example` for api and worker | |
| 10 | CI: GitHub Actions with install cache, lint, typecheck, test, build, Postgres/Redis services, migration check | Done: `.github/workflows/ci.yml`, jobs `verify` and `e2e`; runs on pull requests and pushes to `main` | |
| 11 | Tests: Vitest in packages, api, worker; Playwright smoke test of the shell at phone and desktop sizes | Backend done: Vitest unit tests in every package and app; API tests boot the real app against Postgres and Redis (health, 503 when a dependency is down, problem+json 404/400/413, `X-Request-Id`); 46 tests in all. Playwright home-page smoke tests (step G) and shell tests (navigation, event switcher, quick add, status widget states, sheet motion and reduced motion) | |
| 12 | Docs: CLAUDE.md Commands section, README "Getting started" | Done; verified from a fresh clone | |

**Milestone 1 is done when**, from a fresh clone: `pnpm install`, `docker compose -f infra/docker-compose.yml up -d`, `pnpm db:migrate` and `pnpm dev` start everything; the web app shows the shell on localhost:3000; `/v1/health/ready` returns ok; the worker logs a processed sample job; lint, typecheck, test and build pass; CI is green.

## What runs today

| Check | Result |
| --- | --- |
| `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test` | Pass |
| `pnpm test:e2e` (Playwright, builds web, API and worker first) | All pass in CI (desktop and phone) through milestone 7; locally the first test of a run sometimes misses its Mailpit code on a loaded laptop. Tests run the real API and worker (codes from Mailpit) |
| `docker compose -f infra/docker-compose.yml --profile app up -d --build --wait` | migrate exits 0 ("Migrations applied"); API ready with Postgres and Redis up, `/v1/docs` 404 in production; worker processes its sample job; web serves the home page and CSS, `/dev/ui` 404; containers run as `node` |
| `docker compose -f infra/docker-compose.yml up -d --wait` | All four healthy in about 12 s; migrations apply; API ready reports Postgres and Redis up; worker processes its sample job; S3 auth and public/private access verified; Mailpit receives SMTP; data survives restart |
| `pnpm db:migrate` against Postgres 17.11 | Applies `0000_extensions` (citext, pg_trgm); idempotent |
| API `GET /v1/health/live` / `ready` | 200; ready → 503 + `Retry-After` when Postgres or Redis is down, recovers automatically |
| API errors | problem+json for 404, bad JSON (400), >1 MB (413), unknown errors (500); every response has `X-Request-Id` |
| API OpenAPI | 3.1 at `/v1/docs` (not in production) |
| Worker | Enqueues and processes `sample-hello` at boot; exits cleanly on SIGTERM |
| Web `/app` shell | Phone, tablet and desktop layouts; sample events; status widget reads the API's readiness ("All systems normal" with the API running, "Can't reach the server" without) |

Local services: `docker compose -f infra/docker-compose.yml up -d --wait` (Postgres, Redis, SeaweedFS, Mailpit; see [`infra/README.md`](../infra/README.md)).

## Decisions taken in milestone 1

| Decision | Why | Recorded in |
| --- | --- | --- |
| NestJS 11.2.7, not 12 | nestjs-zod 5.5 (named in APIDesign) supports Nest ≤ 11; bump when it catches up | This file |
| TypeScript 6.0.3, not 7 | typescript-eslint and @nestjs/swagger don't support TS 7 yet | This file |
| pnpm 12.14.0 installed via npm, corepack's pnpm shim disabled | Corepack (≤ 0.36) can't launch pnpm 12's new package layout | This file |
| Node 22 in `.nvmrc`, engines `>=22.12.0` | Your choice; vitest and nestjs-pino need ≥ 22.12 | `.nvmrc` |
| SeaweedFS replaces MinIO locally (`weed mini`, buckets `pme-public` and `pme-private` created on startup, anonymous read on public only) | MinIO community images discontinued (Oct 2025), repo archived | [Decision 008](decisions/008-seaweedfs-local-storage.md) |
| Event accents keyed by DB `event_type`; `custom` = #7C3AED; "College fest" is a template using `custom` | DESIGN.md, BRAND.md and DatabaseDesign disagreed | DESIGN.md fix due with item 8 |
| Dark-mode tokens missing from DESIGN.md derived in code only, provisional | To be revisited against your Stitch designs | Item 8 |
| Job ids joined with `-` via `jobId()`, never `:` | BullMQ rejects most ids containing `:` | [Decision 005](decisions/005-job-id-format.md) |
| Custom health checks instead of `@nestjs/terminus` | Response must match the `HealthReady` contract | This file |
| Toast via Sonner | shadcn deprecated its Toast component | Item 8 |
| Next.js 16.4.2, not 16.4.3 | 16.4.3 was under a day old and failed pnpm's `minimumReleaseAge`; bump once it ages (now 16.4.6, Dec 3) | This file |
| ~~Dark tokens from the Stitch dark UI kit~~ superseded by decision 007; status, accent and event tints in dark are derived and marked provisional in `globals.css` | Neither DESIGN.md nor Stitch defines them | `apps/web/src/styles/globals.css` |
| DESIGN.md `text` tokens are `fg`, `fg-secondary`, `fg-muted` in code | Avoids classes like `text-text-secondary` | `globals.css` comment |
| next-intl without locale routing (English only) | Routing arrives with Hindi | `src/i18n/request.ts` |
| `/dev/ui` returns 404 in production | Internal showcase only | `src/app/dev/ui/page.tsx` |
| motion 14.6.0 | Current stable, past pnpm's release-age window | `apps/web/package.json` |
| `motion.css` also defines `--dur-instant`, `--dur-deliberate`, `--press-scale`, `--lift` | Listed in MOTION.md's token tables but missing from its CSS sample; `Pressable` needs `instant` | `src/styles/motion.css` |
| Reduced-motion override (`user` / `always` / `never`) in React context, mirrored to `<html data-reduced-motion>` | Lets `/dev/ui` compare both modes for Motion and CSS effects | `src/components/motion/motion-provider.tsx` |
| CSS-only effects share one `--motion` variable (1 normal, 0 reduced) that scales their distances | One switch for the OS setting and the override; reduced keeps colour and shadow changes | `src/styles/motion.css` |
| Pressable and HoverLift are Tailwind utilities (`pressable`, `hover-lift`); HoverLift only on hover-capable devices | MOTION.md says CSS; avoids sticky hover on touch | `src/styles/globals.css` |
| CountUp renders the final number in server HTML; resets to 0 only if it starts off-screen, and reserves the final width | Correct for SEO, no-JS and reduced motion; no flash for numbers visible at load; no layout shift | `src/components/motion/count-up.tsx` |
| ProgressFill handles reduced motion explicitly | MotionConfig only skips transform animations, not the ring's `pathLength` | `src/components/motion/progress-fill.tsx` |
| LogoMark rebuilt with Motion from `mark-animated.svg`'s shapes and timings; a `<head>` script marks "intro pending" so it never flashes | The SVG's CSS ignores the `/dev/ui` override and can't play once per session | `src/components/motion/logo-mark.tsx`, `src/lib/logo-intro.ts` |
| canvas-confetti 1.9.4 loaded on first use; once-per-milestone keys in localStorage | Keeps it out of the initial bundle; MOTION.md principle 5 | `src/components/motion/confetti.tsx` |
| Typewriter caret blinks every 1 s and is removed 2 s after typing ends | Nothing blinks indefinitely (WCAG 2.2.2); added to MOTION.md §4 | `docs/MOTION.md` |
| Effects that start animations wait for hydration | Otherwise they start with `reduced = false` and freeze mid-way when the real value arrives | LogoMark, AmbientFloat |
| UI components written by hand on `radix-ui` 1.8.1, styled with our tokens; shadcn CLI used only to read sources (`add --view`); `components.json` kept for future `add` runs | shadcn's generated classes and colour variables don't match DESIGN.md | `src/components/ui/` |
| `cn()` extends tailwind-merge with our type scale, radii and shadows | Otherwise `text-h1` is dropped next to `text-fg` | `src/lib/utils.ts` |
| Tabs pill animated with clip-path and two `snappy` springs, not `layoutId` | No `domMax` bundle on the home page; keeps rounded ends | `src/components/ui/tabs.tsx` |
| `reduce-motion:` Tailwind variant; overrides use `!` | Attribute-scoped animation classes outrank a plain variant | `src/styles/globals.css`, `accordion.tsx` |
| Derived `--event-*-text` tokens (accent + 30% ink in light, + 45% white in dark) for event badges | Raw accents as text fail WCAG AA on their tints | `globals.css` (marked provisional) |
| Playwright 1.64.1 added to apps/web now | Used to verify motion behaviour (computed styles mid-animation) before step G's smoke tests | `apps/web/package.json` |
| Home page: softened feature claims, placeholder pricing, "© 2026 Plan My Event", flat indigo banner, `surface-muted` instead of peach, served at `/` | Stitch copy and styling conflicted with PRD and DESIGN.md | Step F |
| Cool "Mist Deep" neutrals replace the warm palette (light #F2F3FB / #E7E9F7 / #12142B, dark #090B1C / #11142B); Stitch screens stay warm and are read through DESIGN.md's colour map; large amber backgrounds become neutral | Warm palette felt heavier than intended; repainting Stitch adds nothing tokens don't give | [Decision 007](decisions/007-cool-mist-deep-palette.md), DESIGN.md |
| Four text colours adjusted for WCAG AA: accent-text #9F650D, text-muted #736C62 (light) and #9E958A (dark), dark primary #6265F0 | Below 4.5:1 on their surfaces | [Decision 006](decisions/006-aa-contrast-tokens.md), DESIGN.md |
| MOTION.md §6.2 adapted to the Stitch layout; `AmbientFloat` and `Typewriter` added to §4 | Stitch has no device mockups, marquee strip or sticky showcase | `docs/MOTION.md` |
| Hero entrance in CSS (`.rise-in` in `motion.css`, token durations, `--motion` switch), not the JS `Reveal` | The headline is the LCP element; a JS entrance keeps it invisible until hydration. Below-the-fold sections keep `Reveal` | `src/styles/motion.css` |
| Header on phone: logo + "Start free" only (no menu); nav links from `lg` | One-page site; Stitch's phone header overflowed. Revisit if more pages arrive | `src/components/home/site-header.tsx` |
| "See how it works" uses an arrow-down icon, not Stitch's play icon | It scrolls to the section; there is no video | `hero.tsx` |
| `/sign-in` links use `prefetch={false}` | The route arrives in milestone 2; prefetching it logged a 404 | Header, hero |
| Pill highlight starts and ends on Conferences; live card goes from a "before" state (task due, +18) to "after" (ticked, +24) | Server HTML and reduced motion show a sensible state with no jump | `event-type-pills.tsx`, `live-plan-card.tsx` |
| Scroll-linked effects write progress to a CSS variable and let CSS apply it, scaled by `--motion` | One code path for reduced motion and the `/dev/ui` override; Motion doesn't remove styles it already wrote, so a JS `reduced` switch left the section frozen mid-drift | `problem-solution.tsx`, `motion.css` |
| Problem section: the dietary row ("12 Jain meals, auto-tallied") became "Guest list · 412 guests, updated live" | Dietary tracking isn't in the PRD | `messages/en.json` |
| `surface-band` token for alternate sections (light #D7DBEF, dark #1E2244), separate from `surface-muted` | Bands needed more separation (1.24:1 vs 1.09:1) without darkening inputs and in-card fills; chosen from four previewed steps | DESIGN.md, `globals.css` |
| Remaining home sections built in one commit: how it works, features, use cases, guest experience, AI teaser, pricing, FAQ, final call to action, footer | Your request after the palette change | `src/components/home/` |
| Feature copy limited to the PRD MVP (no vendor logins, QR check-in, photo proof, task dependencies, `.ics` invites, custom branding, CSV export); AI and WhatsApp marked as coming | Marketing must not promise features that aren't planned for launch | `messages/en.json` |
| Pricing: Free ₹0 and Pro ₹1,499 placeholders with a "may change" note; Pro button is "Start free, upgrade later" (no waitlist exists) | PRD leaves prices open | `pricing.tsx` |
| How it works: numbered step markers above the cards on desktop, connector drawn between them | A line behind the cards would only show in the 24 px gaps | `how-it-works.tsx`, `step-connector.tsx` |
| Use-case accent fades via `@property`-registered colour variables | Tab panels remount, so element transitions never run | `motion.css` (`.case-accent`) |
| Tabs pill layer matches the active tab at rest, widens only while sliding | Contrast checkers ignore clip-path and flagged inactive tabs (false positive) | `src/components/ui/tabs.tsx` |
| Typewriter gained `onDone`; its caret is a new element per character | Result cards follow the typing; a moving caret counted as layout shift | `typewriter.tsx` |
| Fraunces not preloaded | Only used below the fold; preloading competed with the hero (LCP) | `src/app/layout.tsx` |
| Footer has product and use-case links only | Privacy, terms and company pages don't exist yet | `site-footer.tsx` |
| Compose: images pinned (postgres 17.11-alpine, redis 7.4.11-alpine, seaweedfs 4.48, mailpit v1.31.6), each released at least 10 days earlier; ports bound to 127.0.0.1; named volumes; health checks so `up --wait` returns when ready | Same release-age caution as npm packages; nothing exposed on the network | `infra/docker-compose.yml` |
| CI actions pinned to commit SHAs (checkout v7.0.1, setup-node v7.1.0, pnpm/action-setup v6.1.0, upload-artifact v7.0.2); `permissions: contents: read`; newer pushes cancel older runs | A moved tag can't change what runs; least privilege | `.github/workflows/ci.yml` |
| Unit tests sit next to the code (`src/**/*.test.ts`); Vitest 5.0.5 in every package and app | Same pattern as core; tests read as documentation of the file beside them | `package.json` `test` scripts |
| API tests in `apps/api/test/` boot `AppModule` through `@nestjs/testing` and `configureApp`, with supertest and the real compose (or CI) Postgres and Redis; env overridden through the `API_ENV` provider; `unplugin-swc` keeps decorator metadata in Vitest | Tests the wiring unit tests can't (middleware order, filters, body limits); a dependency is "down" by pointing it at port 1 | `apps/api/test/create-app.ts`, `apps/api/vitest.config.mts` |
| `@nestjs/testing` 11.2.7, not 12.2 | Must match `@nestjs/core` | `apps/api/package.json` |
| Nest SWC builds ignore `**/*.test.ts` (`nest-cli.json` builder options) | Nest's SWC builder doesn't read `tsconfig.build.json` excludes, so tests were compiled into `dist` and Vitest 5 ran them | `apps/api/nest-cli.json`, `apps/worker/nest-cli.json` |
| CI Playwright job runs in `mcr.microsoft.com/playwright:v1.64.1-noble` (tag must match `@playwright/test`) | Installing browsers and apt dependencies on the runner took over 9 minutes | `.github/workflows/ci.yml` |
| CI migration check: migrate twice, `drizzle-kit check`, and `db:generate` must produce no new files | Catches schema edits without a migration and non-idempotent migrations | `.github/workflows/ci.yml` |
| CI smoke step starts the built API and worker against Postgres and Redis services | Proves the builds boot and connect, not just compile; first real use of the Redis service | `.github/workflows/ci.yml` |
| One `infra/Dockerfile` with targets `api`, `worker`, `web`, `migrate`; Node apps packaged with `pnpm deploy --prod --legacy`, web from Next's standalone output; run as `node` user | One shared build stage; production images carry no dev dependencies or pnpm | `infra/Dockerfile` |
| Node 22.23.4 in images although only 4 days old | Security release (seven CVEs); exception to the release-age wait | `infra/Dockerfile` |
| `migrate` image is the compiled `@pme/db` deployed with `pnpm deploy` (Dec 3; was the full build stage running tsx) | Production runs it once per deploy; no toolchain in it | `infra/Dockerfile` |
| `@pme/config`'s ESLint presets moved to devDependencies; apps list `"files": ["dist"]` | Lint tooling was shipping in production images (API image 407 → 343 MB); without `files`, deploy skipped the git-ignored `dist` | `packages/config/package.json` |
| Redis with `noeviction` and append-only file | BullMQ requirement; queued jobs are never evicted | `infra/docker-compose.yml` |
| Floating hero cards on desktop only | No room around the card on phones | `hero.tsx` |
| App shell lives at `/app` with sample events (`preview-events.ts`) and section placeholders | No events or auth yet; milestone 3 moves it to `/events/[eventId]` and loads real events | `apps/web/src/app/app/`, `src/components/shell/` |
| Phone: bottom bar + More screen; tablet: icon rail; desktop: 248 px sidebar with the event switcher; quick add is a + button (phone, tablet) or "Add" in the top bar (desktop) | DESIGN.md "Layout" and the Stitch dashboard screens | `src/components/shell/` |
| `Sheet` (Radix Dialog + Motion drag) and `Popover` (Radix + CSS keyframes scaled by `--motion`) | MOTION.md section 4 and 6.1; Radix handles focus, Escape and aria | `src/components/motion/sheet.tsx`, `src/components/ui/popover.tsx` |
| TanStack Query 5.104.3 (11 days old; 5.104.4/5 too new); `QueryProvider` only in the `/app` layout | Marketing pages don't need it; release-age rule | `src/components/query-provider.tsx` |
| Event dates always day-month ("Sat, 14 Nov 2026") via `formatEventDate` | DESIGN.md date style; the `en` locale would give US order | `src/lib/format.ts` |
| Milestone 2 gets a minimal outbox relay (outbox table, relay into BullMQ, email queue) so sign-in OTP emails follow rule 2; milestone 5 adds activity log, undo and sockets on top. Configurable through env: relay on/off, poll interval, batch size, email transport (SMTP to Mailpit locally, Resend in production) | Approved Oct 26; avoids a temporary exception for auth emails. A decision record and the CLAUDE.md milestone list change come with the milestone 2 commit | This file |
| Event templates are code in `packages/core` (modules, response mode, starter sub-events in the event's time zone); starter tasks and budget categories wait for their tables (milestone 6) | Templates are data that core uses inside the create transaction | `packages/core/src/events/templates.ts` |
| Core actions reach the database through ports core defines (`CoreTx`: users, workspaces, events, venues, sub-events); `packages/db` implements them, tests use an in-memory fake | Keeps core free of Drizzle and lets action tests run without Postgres | `packages/core/src/ports.ts`, `packages/core/src/testing/memory-tx.ts` |
| API reads go through `eventQueries` in `packages/db` | Every query keeps its `event_id` filter in one place; avoids Drizzle's CJS/ESM type split in the API | `packages/db/src/queries/events.ts` |
| Deleting a venue clears it from its sub-events (bumping their versions) instead of refusing | Matches what people expect; sub-events keep their times | `packages/db/src/stores/events.ts` |
| Idempotency keys: stored per user for 24 h; the route's status is stored (Nest sets it after interceptors); failures release the key | APIDesign "Idempotency-Key" | `apps/api/src/http/idempotency.interceptor.ts` |
| Worker Vitest runs on `src/` only | `nest start --watch` compiles test files into `dist/` | `apps/worker/vitest.config.mts` |
| Better Auth's origin and callback-URL checks are forced on (`disableOriginCheck: false`) | It skips them under `NODE_ENV=test`, so tests would pass for redirects production refuses | `apps/api/src/auth/auth.ts`, `apps/api/test/google.test.ts` |
| Signed-in routes: `/app` is My events, `/events/new` the wizard, `/events/[eventId]/…` the shell; sample events removed | Real events replace the preview data; URLs carry the event so links and reloads work | `apps/web/src/app/(signed-in)/` |
| Time-zone helpers and starter sub-event placement live in `@pme/contracts` | The wizard previews exactly what the API creates; core can't be bundled for the browser (node:crypto) | `packages/contracts/src/time.ts`, `templates.ts` |
| Wizard leaves out Stitch's College fest card, attendee size and per-day toggles | Five PRD templates; the create API has no fields for the rest yet | `components/events/create-event-wizard.tsx` |
| New motion pieces: `Skeleton`, `ListPresence`/`ListItem`, `SidePanel`/`EditPanel` | MOTION.md section 4 patterns, built when first needed | `src/components/motion/` |
| Time-zone pickers always include the current zone | Chrome lists India as Asia/Calcutta, so Asia/Kolkata silently fell back to the first option | `src/lib/format.ts` (`timeZoneOptions`) |
| Unknown event sections render not-found with status 200 | Next streams the dynamic `[eventId]` layout before the page calls `notFound()`; signed-in pages are noindex anyway | `app/(signed-in)/events/[eventId]/[section]/page.tsx` |
| Standard role presets: Admin = all but `event.delete`; Editor = plan content (sub-events, tasks, budget, guests, registrations, check-in, gallery upload) plus `members.view` and `activity.view`; Helper = view, `tasks.update_own`, `checkin.perform`, `gallery.upload`; Viewer = every `.view` permission | PRD gives one-line summaries only | `packages/contracts/src/permissions.ts` |
| Any `event.view` grant, even one scoped to a sub-event, opens the event (GET E, modules, venues, members, roles) | Otherwise a member scoped to Mehendi couldn't open the event at all | `apps/api/src/events/event-access.ts` (scope `'list'`) |
| Changing or removing a member needs at least their permissions; the Owner's roles change only by transfer | Extends PRD rule 3, so a narrow role holding `members.manage` can't demote an Admin | `packages/core/src/team/member-actions.ts` |
| Email invites are single use and need the invited address on accept (403 with a masked hint); shareable links take any signed-in user, up to `maxUses` | An emailed link forwarded to someone else shouldn't let them in | `packages/core/src/team/invite-actions.ts` |
| Accept re-checks the invite: deleted roles or sub-events drop out, the inviter must still hold `members.manage` and cover the grants, otherwise 410 `link_revoked` | DatabaseDesign "re-validated then" | Same file |
| Transfer ownership takes `keepRoleId`, the role the old owner keeps for the whole event (usually Admin) | Standard roles have no fixed key once renamed; the UI defaults to Admin | `TransferOwnershipSchema` |
| Removing a member deletes their role assignments and keeps the member row (status `removed`); re-joining reuses the row | DatabaseDesign "Removed members keep their history" | `packages/db/src/stores/team.ts` |
| Permissions are read inside the action's transaction; only the API guard uses the Redis cache (`perm:{event}:{user}:{roles_version}`, 10 min); non-members aren't cached | SystemDesign 5.5; a just-committed role change must count for writes | `apps/api/src/events/permission-cache.ts` |
| Migration 0003 backfills existing events (five roles, owner as member with Owner), ids from a SQL UUIDv7 function | Owners of earlier events would otherwise get 404 | `packages/db/drizzle/0003_members_and_roles.sql` |
| The shell loads `GET E/me` with the event; nav sections, quick add and edit controls show only what the member can use; a section opened by URL that they can't use says which permission is missing | MOTION.md 6.9 "rows hidden by role are absent"; APIDesign "Permissions the client can read" | `components/shell/current-event.tsx`, `nav.ts`, `no-access.tsx` |
| Sign-in returns to where you came from via `?next=` (email code, Google callback, Welcome, session gate); only same-site paths | Join links must survive sign-in; no open redirect | `src/lib/return-to.ts` |
| Join page lives in the `(auth)` layout and works signed out; email-invite mismatch offers "Use another account" | Stitch "Team invite sign-in" / "Accept team invite" | `app/(auth)/join/[token]/page.tsx`, `components/team/join.tsx` |
| Invite panel offers one role (plus scope) per invite; the member panel edits several | Stitch shows one role per invite; the API takes up to 10 | `components/team/invite-panel.tsx` |
| Revoke invite, remove member, transfer and leave use tap-twice confirmation instead of MOTION.md's UndoSnackbar | Team changes aren't undoable (milestone 5 decision below) | `components/team/` |
| Playwright: 2 workers, 10 s expect timeout | Each worker drives the real API, worker and database; more starved a busy laptop into timeouts | `apps/web/playwright.config.ts` |
| Web session check runs in the browser (`SessionGate` on GET /v1/me), not in Next middleware | The session cookie belongs to the API host, which the web server never sees in production | `src/components/auth/session-gate.tsx` |
| Sign-in uses Better Auth's client; everything else `apiFetch` with problem+json errors | Decision 010 | `src/lib/auth-client.ts`, `src/lib/api.ts` |
| Google button shows only with `NEXT_PUBLIC_GOOGLE_SIGN_IN=true` | The API enables Google only when its credentials are set | `apps/web/.env.example` |
| Code entry is one real input under six boxes (`autocomplete="one-time-code"`), no on-screen keypad; no "end-to-end encrypted" badges | Paste and SMS autofill work; the phone keyboard is better than a keypad; the badge claim isn't true | `src/components/auth/code-input.tsx` |
| Playwright starts the API (port 4100) and worker from their builds; CI's e2e job gets Postgres, Redis and Mailpit services | Sign-in can only be tested end to end with the real stack | `apps/web/playwright.config.ts`, `.github/workflows/ci.yml` |
| Activity entries store `<entityType>.<verb>` (`sub_event.update`); updates keep only changed fields, creates and deletes the whole row, list snapshots (modules) whole | DatabaseDesign "Changed fields only"; one naming rule for every module | `packages/core/src/action.ts` (`changedOnly`) |
| The actor's name is stored as `actor_label` when the entry is written; entity names in the feed come from the snapshot, else the row (deleted rows keep their names) | No schema column for the entity name; the log reads right after renames and deletes | `packages/db/src/queries/activity.ts` |
| Undo runs the reversing action (update with the old values, delete, or a new restore) with its own permission check, sub-event scope included, and version check; the author or `event.settings` may undo | SystemDesign 5.8 "undo is a normal action"; a scoped Editor can't undo outside their scope | `packages/core/src/activity/undo.ts` |
| Undoable now: event details, modules, venues, sub-events. Not undoable: event create, team changes (roles, members, invites), and undo entries themselves | Reversing team changes touches other people's access; redo isn't designed | Same file |
| Undo errors use existing codes: changed since → 409 `version_conflict` with `current`; already undone or not undoable → 409 `conflict` with `reason` | No new codes in APIDesign's list | Same file |
| Feed cursors name the last entry; the next page compares `(created_at, id)` in SQL | A JS Date would round Postgres's microseconds and skip or repeat rows | `packages/db/src/queries/activity.ts` |
| runAction derives the live signals from the activity entries (one `entity.changed` each; `permissions.changed` for role and member changes; leave room + `member.removed` when a member goes) | No action can log a change and forget the signal; CLAUDE.md rule 11 | `packages/core/src/live.ts` |
| Live signals are outbox rows (`live.signal`) the relay publishes with `@socket.io/redis-emitter`; each publish is awaited, so a Redis failure retries the row | The emitter doesn't wait for its own publishes: a lost signal, or an unhandled rejection | `apps/worker/src/live/live-publisher.ts` |
| Sockets authenticate with the session cookie and must come from `WEB_ORIGIN`; refusals are `connect_error` `unauthenticated` / `csrf_failed` / `too_many_sockets`. Bearer tokens wait for the mobile app (no Better Auth bearer plugin yet) | CORS doesn't protect WebSockets, so a cookie-carrying socket from another site must be refused | `apps/api/src/live/live.gateway.ts` |
| `event:join` answers like REST: `not_found` for non-members, `forbidden` without `event.view` anywhere; at most 10 rooms per socket, 10 sockets per user per API instance | APIDesign "Real-time contract"; a cluster-wide socket count would need a Redis round trip on every connect | Same file |
| The web app sends `X-Request-Id: web_<uuid>` on writes only and remembers the last 200; signals carrying one of them are skipped | APIDesign "Skip if requestId is its own"; a custom header on GETs would add a CORS preflight to every read | `apps/web/src/lib/api.ts` |
| One socket per tab, opened by the event shell; each signal invalidates the queries its entity type touches plus the feed (unknown types: the whole event); signals older than a cached version are ignored; after a reconnect everything on screen re-fetches | Signals aren't stored, so a gap is covered by re-fetching, not replaying | `apps/web/src/lib/live.ts`, `lib/activity.ts` |
| The undo bar finds a delete's entry by its request id (`GET E/activity?entityId=…`), then undoes it; offered only with `activity.view` (every role that can delete has it) | No API change: DELETE stays 204 with no body | `components/events/schedule.tsx`, `lib/activity.ts` |
| The undo bar's countdown pauses on hover and focus; with reduced motion it fades only and hides the bar (the 5 s still run) | WCAG 2.2.1; MOTION.md section 5 | `components/motion/undo-snackbar.tsx` |
| Task order uses fractional indexes (`fractional-indexing` 4.0.0, `positionBetween` in contracts); queries sort with `collate "C"`; a status change without a position goes last in the new column | Moving a card writes one row; locale collations would sort `a0V` wrongly | `packages/contracts/src/tasks.ts`, `packages/db/src/stores/tasks.ts` |
| `tasks.update_own` lets an assignee change `status` and `position` (APIDesign says status or checklist items); position so a Helper can drag their card across the board | Checklist items are subtasks, which are tasks with their own assignees | `OWN_TASK_FIELDS` in contracts |
| PATCH E/tasks/{id} has no guard permission (any member); the action decides between `tasks.edit` and `tasks.update_own` from the task and the body. Other task routes check the permission anywhere ('list') and the action checks the task's own sub-event | The right permission depends on the row and the body | `apps/api/src/tasks/tasks.controller.ts` |
| Assignees must be active members who can see the task (`tasks.view` in its sub-event); `GET /v1/me/tasks` also drops tasks my current roles no longer cover | A scoped helper would otherwise be given tasks they can't open | `packages/core/src/tasks/task-actions.ts` |
| Deleting a task deletes its subtasks with the same `deleted_at`; restore brings back exactly those; a subtask whose parent is deleted can't be restored alone | Undo of a delete puts the whole card back, not subtasks deleted earlier | `packages/db/src/stores/tasks.ts` |
| Starter tasks: due `daysBefore` the start date, left without a date when that's already past; linked to a starter sub-event by name | An event planned at short notice shouldn't start with everything overdue | `packages/core/src/events/templates.ts` |
| Task lists are cursor-paginated by id (UUIDv7), 200 per page by default (500 max); the client orders by column and position | One stable cursor key; a board needs most tasks at once | `packages/db/src/queries/tasks.ts` |
| Budget tables: `budget_categories` and `expenses` (migration 0006) with the status–amount rule as a check constraint, unique live category names (ignoring case) and unique live transaction refs per event; `receipt_media_id` waits for the media table | DatabaseDesign "Planning"; the database backs up the action | `packages/db/src/schema/budget.ts` |
| Committed = the sum of all expense amounts (planned lines included), paid = the sum paid so far; category totals count only the expenses the caller can see | DatabaseDesign "Budget vs. actual"; a scoped Editor's totals shouldn't reveal other sub-events' spending | `packages/db/src/queries/budget.ts` |
| An expense takes a status, an amount paid, or both; the missing one is filled in (`settlePayment` in contracts). On edit, "paid" follows a changed amount, and advance or partly paid is kept while it still fits | Clients send what the person chose; the server owns the rule | `packages/contracts/src/budget.ts`, `packages/core/src/budget/budget-actions.ts` |
| `POST E/expenses` without an Idempotency-Key is 400 `bad_request` (`@RequireIdempotencyKey()`) | APIDesign makes the key required but names no code for a missing one | `apps/api/src/http/idempotency.interceptor.ts` |
| Deleting a category with live expenses is 409 `conflict`, reason `category_in_use`; restoring one whose name was taken, or an expense whose category is gone, is 409 `conflict` with a reason | APIDesign "refused while expenses exist"; no new codes | `packages/core/src/budget/budget-actions.ts` |
| Unique violations run in a savepoint and come back as answers (`name_taken`, `duplicate_ref`) | Otherwise the error aborts the whole action's transaction | `packages/db/src/stores/budget.ts` |
| Task and expense lists load whole (pages of 500) into one cached array; screens filter, group and sort locally | Boards and grouped lists need every row; events stay far below 500 tasks | `apps/web/src/lib/tasks.ts`, `apps/web/src/lib/budget.ts` |
| Ticking a task, dropping a card and toggling a subtask update the cache first and roll back if refused | A checkbox or a drop shouldn't wait for the network | `apps/web/src/lib/tasks.ts` |
| The open task lives in the URL (`?task=…`); quick add opens new tasks and expenses with `?add=1` | My tasks links straight to a task; quick add reaches a form | `apps/web/src/components/tasks/tasks.tsx` |
| Board collisions use overlap first, then nearest corners | Columns stretch, so corners alone kept keyboard moves in the same column | `apps/web/src/components/tasks/task-board.tsx` |
| Edit panels send only changed fields; an expense sends status and paid-so-far together whenever any amount changed | An untouched deleted sub-event isn't sent back and refused; the server re-checks the payment rule | `apps/web/src/components/tasks/task-panel.tsx`, `apps/web/src/components/budget/expense-form.tsx` |
| dnd-kit 6.3.1 / sortable 10.0.0 for the board | MOTION.md section 3: dnd-kit for logic, keyboard dragging included | `apps/web/package.json` |
| pnpm override `socket.io: 4.8.4` | `@nestjs/platform-socket.io` pins 4.8.3; two copies made the server's and our types differ | `pnpm-workspace.yaml` |
| Playwright runs against `next build` + `next start` on port 3100, projects `desktop` (1280 × 860) and `phone` (Pixel 7); reduced motion via `test.use({ reducedMotion: 'reduce' })`; expected text read from `messages/en.json` | Production behaviour; own port so a dev server is never tested by mistake | `apps/web/playwright.config.ts` |
| Contacts and households are whole-event: their actions and reads need `guests.*` without a sub-event scope | They have no sub_event_id; per-sub-event visibility comes from invitations (7c) | `packages/core/src/guests/guest-actions.ts` |
| A deleted household leaves its contacts in place, read as not in a household; restoring it links them again | Undo needs no bookkeeping, and nobody's details are lost by deleting a group | `packages/db/src/stores/guests.ts` |
| A contact moving out of its household, or deleted, stops being its primary contact, logged as a household update | The primary contact must be one of the household's own | `packages/core/src/guests/guest-actions.ts` |
| Phones are stored in E.164; a bare 10-digit number is Indian | India first, international guests type their + prefix | `packages/contracts/src/guests.ts` |
| The activity feed leaves out household and contact entries for members without whole-event `guests.view` | Those entries carry phones and emails | `apps/api/src/activity/activity.controller.ts` |
| CSV import matches a guest by phone or email and only fills what they lack, adding new tags | Re-importing a corrected file never overwrites what someone typed or duplicates guests | `packages/core/src/guests/import-actions.ts` |
| Import payloads go through the outbox as sensitive rows (deleted once published, job removed when done) | They hold guests' phones and emails | `packages/contracts/src/outbox.ts` |
| Job status lives in Redis for a day, written by the API (queued) and the worker; only the starter may read it | Progress information only; the imported contacts and the activity entries are in Postgres | `apps/api/src/jobs/`, `apps/worker/src/imports/` |
| The worker depends on `@pme/core` and runs imports through `runAction` as the member who started them | Every write goes through a core action; permissions are re-checked per chunk | `apps/worker/src/imports/imports.processor.ts` |
| Guests never see other guests or headcounts, even when invited to the same sub-event | Product rule (Oct 31); APIDesign "What a guest can see" | 7d |
| Invitation links come from HMAC(INVITATION_LINK_KEY, id:tokenVersion), computed inside the db store; core never sees the key | A database leak can't produce links; organizers can re-share any time; regenerating bumps the version | `packages/db/src/invitation-links.ts`, `packages/db/src/stores/invitations.ts` |
| Inviting and managing invitations needs whole-event `guests.invite`; the card's distributor may change its delivery status and list their own cards | PRD flow C: distributors mark cards delivered from their phones without seeing the guest list | `packages/core/src/guests/invitation-actions.ts` |
| Members with `guests.view` scoped to sub-events see invitations covering those sub-events and their attendance rows; contacts and households stay whole-event | Lets a Mehendi coordinator see the Mehendi guest list | `apps/api/src/guests/invitations.controller.ts` |
| A guest is invited once: a contact whose household is invited, or a household one of whose people has their own invitation, is refused (409 `conflict`, reason) or reported as skipped in bulk | Headcounts would count them twice | `packages/core/src/guests/invitation-actions.ts` |
| Withdrawing an invitation cancels its attendance rows; undo restores their statuses from the log; inviting the guest again reopens the same row | Attendance has no soft delete (DatabaseDesign), so history and headcounts stay intact | `packages/db/src/stores/invitations.ts` |
| The public invite page isn't cached in Redis yet | Its answers change with every RSVP and `content_version` isn't bumped by program edits yet; one indexed lookup per view is cheap at MVP scale | `apps/api/src/public/public-invites.controller.ts` |
| A guest's Idempotency-Key is scoped to their link (`invite:<sha256 of token>`) | Public routes have no user to scope by | `apps/api/src/http/idempotency.interceptor.ts` |
| A guest-scope switch is a job on the `imports` queue, one transaction holding the event row `for update`; guest actions read the event `for share`; one switch per event at a time through a Redis job key (fails open) | DatabaseDesign "Switching guest scope"; a second switch to the same scope finds nothing to do | `packages/core/src/events/guest-scope-actions.ts`, `apps/api/src/jobs/job-statuses.ts` |
| Undo refuses invitation and attendance entries older than the event's last guest-scope switch (409 `conflict`, reason `guest_scope_changed`); households and contacts still undo | The switch reshapes those rows; undo would bring back the old shape | `packages/core/src/activity/undo.ts` |
| A Postgres lock timeout (55P03, after the 2 s `lock_timeout`) is 503 `service_unavailable` with `Retry-After: 2` | Busy, not broken: an RSVP waiting on a long switch can simply retry | `apps/api/src/errors/problem.ts` |

## Open questions

None right now.

## Follow-ups

- Seeded wedding guests have made-up `+91 99999 0xxxx` phones and `@demo.test` emails. When V2 adds WhatsApp messages, skip those numbers the way decision 011 skips reserved email domains.
- Deleting an event (202 job) is designed but not built.
- `src/tasks.test.ts` (db) failed once under the full parallel `pnpm test` (Dec 3) and passed alone; watch for a timeout like the seed tests had.
- The compose `app` profile sets `NODE_ENV=production` without `INVITATION_LINK_KEY`, `TURNSTILE_SECRET_KEY` or `S3_*`, so its API won't start; 10d's production compose replaces it or it gets those values.
- Registration re-sends the link to someone already registered on every matching submit; Turnstile and 5/min per IP limit abuse, but a per-invitation cooldown (one resend an hour) would stop someone flooding a known address.
- Free-plan event limits (402 plan_limit_reached) once limits are set before launch.
- Google sign-in before launch: publish the OAuth consent screen (Google verification; until then only test users can sign in) and add the production redirect URI `{API_URL}/v1/auth/callback/google`.
- Google linked to an existing email account doesn't copy the profile photo (Better Auth leaves user info alone on linking). Fill `avatar_url` on link only when it's empty, without overwriting the name.
- Only home-page messages need to reach the browser; today all namespaces (including `devUi`) are sent. Trim if step G needs the bytes.
- Footer privacy and terms links once those pages exist.
- Rate limits on `GET /v1/member-invites/{token}` and accept (APIDesign lists none for member invites; tokens are 32 random bytes).
- Undo of a sub-event deletion (milestone 5) won't bring back the scoped role assignments it removed.
- Team list search, role filter chips, "online" dots and CSV export from Stitch "Team" (online needs presence in the socket contract).
- Nightly consistency check (owner has an Owner assignment, no scope-less assignments left by deletes) arrives with scheduled jobs.
- `@sentry/nestjs` 11.8 pulls in `@sentry/bundler-plugins`, whose webpack peer brings webpack, SWC, esbuild and lightningcss (~60 MB) into the API image. Revisit with a Sentry update or a pnpm override.
- From the milestone 1–4 reviews (minor):
  - `/v1/health/ready` returns the raw Postgres or Redis error text (internal hosts and ports). Return a fixed reason and log the detail (M1 #4).
  - `/live` sockets accept any client with no auth or connection cap; fix with the gateway's auth in milestone 5 (M1 #5).
  - No general rate limit or per-user event cap outside sign-in; `POST /v1/events` makes a venue and sub-events per call. Add a throttle with a Redis store that fails open, and the free-plan cap above (M1 #6, M3 #8).
  - `formatEventDate` hard-codes `en-IN` and trusts its input; take the locale and validate `YYYY-MM-DD` before Hindi (M1 #8).
  - `PATCH /v1/me` has no `ETag` or `If-Match` (`users` has no `version`). Add them, or record a decision that `/me` is exempt (M2 #4).
  - Plaintext secrets in outbox rows: the sign-in code (and its BullMQ job) and the raw join URL in member-invite emails. Published rows are deleted, but failing rows keep them. Clear the payload of failed or expired sensitive rows and keep it out of `last_error` (M2 #5, M4 #3).
  - Welcome sends `phone: null` when the field is blank, erasing a saved number on a second visit. Prefill it, or send `phone` only when touched (M2 #7).
  - Soft-deleted users keep their sessions and can sign in again; check `users.deleted_at` in the session guard and at sign-in (M2 #8).
  - An idempotency key left `in_progress` (crash or lost release) blocks retries for 24 hours; give in-progress rows a short lease (M3 #2).
  - The idempotency request hash uses `JSON.stringify(body)`, so the same fields in a different order get 422; hash canonical JSON (M3 #3).
  - Changing an event's dates doesn't check its sub-events, and sub-events aren't checked against the event's dates (M3 #5).
  - Saving a sub-event someone else deleted says "Couldn't save"; map `not_found` to "was removed" and refresh (M3 #6).
  - A role manager can trim `roles.manage` from their own role and lock themselves out; warn or refuse (M4 #2).
  - Opening a used-up email invite again as the member who used it shows "expired" instead of "you're already in" (M4 #5).
  - A double tap on Leave can write two `leave` activity rows if both pass the member check; stop when `members.remove` returns false (M4 #6).
- Undo of a venue delete brings the venue back but doesn't re-attach the sub-events it was cleared from (that clearing writes no entries of its own).
- Undo for team changes (role edits, removing a member, revoking an invite) and redo of an undo.
- Cache the public invite page by content version (APIDesign), once program edits bump `content_version`.
- RSVP deadlines (`rsvp_closed`) are V2.
- Invitation share messages are English only; Hindi with the rest of the app's languages.
- Bulk invitations above 200 as a job (APIDesign); the web sends batches of 200 meanwhile.
- `POST E/attendance` for walk-ins and manual registrations comes with open registration (milestone 8).
- Invite page: the stubbed e2e reply tests stay for the per-sub-event shape; `guest-settings.spec.ts` now replies through a real link. Stitch's "note for the hosts" isn't in the RSVP contract, and the page has no host contact or accommodation section.
- Guest scope switch: progress is a stage bar (queued, running, done), not row counts, since the switch is one transaction. Open registration as a response mode waits for milestone 8. The Activity feed still offers Undo on entries a switch made un-undoable; clicking explains why.
- E2e: the first test of a run sometimes misses its sign-in code in Mailpit (30 s wait) on a loaded laptop; it passes on retry and in CI.
- People web: the guest list joins households, contacts and invitations in the browser (fine up to the 5,000-guest limit; a server-side joined list if it gets slow). Bulk tag and bulk delete aren't built; tags are edited per person.
- Distributors without `guests.view` reach their cards from the event home, not the nav; the nav could show People when someone has cards.
- The People list's first load doesn't stagger rows (RevealGroup) like MOTION.md 6.15 says; filters and changes reflow with ListPresence.
- CSV import: the full error list as a downloadable CSV (APIDesign) waits for file storage; the job keeps the first 100 errors with line numbers. Imports can't be undone in one step.
- An import retried after a crash resumes after its last finished chunk only while Redis holds the status; otherwise it reruns from the start, where phone and email matching avoid most duplicates (contacts with neither could repeat).
- The activity feed's entity filter takes any string; restrict to `ACTIVITY_ENTITY_TYPES` once every module records its type.
- Deploy: the R2 buckets need a CORS rule allowing PUT (and GET) from the web origin with the Content-Type header, or browser uploads fail; SeaweedFS allows it locally. The gallery has no bulk delete or download-all yet.
- Media: event covers (`kind: cover`, `events.cover_media_id`) and free-plan photo limits per event aren't built; HEIC uploads fail in the worker (the prebuilt sharp has no HEVC decoder), so the web converts or asks for JPEG.
- Registration: someone already invited who registers for a sub-event not on their invitation gets their link re-sent, not the extra sub-event (adding to an invitation stays the organizer's job). Registrants change party size by cancelling and registering again. Confirmation emails go through `email-critical` until `email-bulk` exists (V2).
- The bell lives in the event shell only; My events (`/app`) has no top bar yet, and notifications there arrive only on the next visit to an event. Socket-less fallback polling refreshes event data, not the bell.
- `next build` prints a Next.js security advisory for 16.4.2 and fails every other run ("retry to continue"); upgrading Next is a separate step.
- Dashboard: an event-wide `whole_event` guest list counts toward every sub-event's `taken`; registration counts are 0 until open registration lands (8d). If many events are busy at once each change costs a Redis INCR and a SET NX; fine at MVP scale.
- Presence ("Vikram is viewing") from MOTION.md 6.12 isn't in the socket contract yet.
- Receipts on expenses (`receipt_media_id`, uploads) arrive with the media table in milestone 8.
- Budget by sub-event has no endpoint; the web adds it up from the expense list (fine at MVP sizes).
- Expenses, like tasks, keep their `sub_event_id` when that sub-event is deleted.
- Tasks and expenses keep their `sub_event_id` when that sub-event is deleted; the web shows "Deleted sub-event" and the edit panel moves them. A server-side cleanup could move them to the whole event instead.
- Tasks bulk-select bar (MOTION.md 6.6) isn't built.
- Board drop settle uses dnd-kit's own 250 ms ease-out, not the `snappy` spring.
- Playwright and the db package's tests are flaky on an overloaded laptop (load average near 20 during the 6c/6d runs and the 6e review): requests took 5–9 s and a few desktop tests timed out; each passed when run alone.
- The task panel's checklist shares one save for all its subtasks, so ticking two quickly can send a stale version on the second (409, rolled back). The row's subtasks wait for the save in flight.
- Assignees who leave or are removed stay in `task_assignees` (hidden while inactive) and reappear if they rejoin.
- The activity feed shows every task change to anyone with `activity.view`, even ones outside their sub-event scope; filter the feed by scope.
- Task comments and mentions (V2). Due-date reminders and "task assigned" notifications are done (8a); a `job_failed` notification type exists but nothing sends it yet.
- Undo bar for team changes (revoke invite, remove member) once those are undoable; MOTION.md 6.10 asks for it.
- The polling fallback has no Playwright test (it needs 30 s with the socket blocked); the reconnect re-fetch is untested end to end too.
- MOTION.md 6.12's "Item deleted by someone else" (the open panel fades and offers Restore) and the conflict banner's "Use theirs / Keep mine" aren't built; an edit panel still shows the latest version with a note.
- Activity entries show the actor's initials; their photo needs `avatarUrl` in the feed.
- Socket bearer-token sign-in (`auth: { token }`) for the mobile app.
- Logo SVG/PNG files and app icons still use the warm ink #1F1B16 and warm white #FAF8F5 (BRAND.md note); regenerate in a brand pass.

## Known warnings (harmless)

- `pnpm peers check` reports an unmet `webpack` peer inside `@nestjs/cli`'s own dependencies; unused because we build with SWC.
- `eslint-config-next`'s React, import and jsx-a11y plugins don't declare ESLint 10 support yet; lint runs correctly.
- `next start` warns that it doesn't work with `output: 'standalone'`; it serves the build correctly for tests and Lighthouse. The standalone server is used in the Docker image (item 9).
- `@parcel/watcher` and `unrs-resolver` install scripts are denied in `allowBuilds`; both use prebuilt binaries.

## Learning notes

Index by topic: [`docs/learning/README.md`](learning/README.md) (backend, frontend, infra). Latest: [58 Getting the code ready to deploy](learning/infra/58-deploy-prep.md).
