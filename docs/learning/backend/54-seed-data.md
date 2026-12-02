# 54 — Seeding demo data

Milestone 9, step 9a · Dec 2, 2026

`pnpm db:seed` now creates six demo users, ready for the two demo events in 9b and 9c. Seeds sound simple ("insert some rows"), but the demo runs in two places, local and hosted, and gets re-run often. That shaped the design.

## Direct inserts, not core actions

Everywhere else, every write goes through a core action (CLAUDE.md rule 1). The seed doesn't, for two reasons:

- **Time.** Actions stamp rows with "now". A dashboard with a 14-day registration chart and overdue tasks needs rows from the past.
- **Side effects.** Registering 400 people through `registerForEvent` would queue 400 confirmation emails.

Rule 1 protects the running app: permission checks, activity log, outbox. The seed is an operator tool that writes a known-good snapshot, so it skips them on purpose.

## Fixed ids make it safe to re-run

`seedId('user:priya')` hashes the key into an id, so every run produces the same ids and finds the rows it made before. The ids are shaped like UUIDv7: a fixed timestamp (Jan 1, 2026), then hash bits, then the version and variant bits. Anything that checks "is this a v7 id?" treats them like ids the app makes.

The optional namespace lets tests run the whole seed against the shared dev database without touching the real demo users.

**Lesson:** a deterministic key turns "insert" into "insert or update the same thing", which is what re-runnable means.

## Dates relative to today

A demo frozen at "Dec 10, 2026" is stale by January: the countdown goes negative and nothing is "this week". `createSeedClock(today, 'Asia/Kolkata')` gives `date(+12)` and `at(-3, '18:30')`. They are built on the same `zonedTimeToUtc` the app uses, so "9:30 tomorrow" means 9:30 in the event's time zone. `SEED_TODAY=2026-12-02` pins the day for repeatable screenshots.

## Signing in as a demo user

Locally the demo users are `priya@demo.test`, and Mailpit shows their codes. On the hosted site there's no Mailpit, so `DEMO_EMAIL_BASE=you@gmail.com` makes them `you+priya@gmail.com`. Gmail delivers every plus-address to the same inbox.

One case needed care. If you sign in as `you+priya@gmail.com` *before* seeding, Better Auth creates that user with a random id. The seed looks users up by email first and keeps that account, instead of failing on the unique email.

## Never email the demo guests (decision 011)

Seeded guests get `@demo.test` addresses. `.test`, `.example`, `.invalid` and `.localhost` are reserved top-level domains that can never receive mail. When the worker sends through Resend, it now skips them. Pressing "Send invitations" on the hosted demo can't bounce 120 emails and hurt the sending domain's reputation. Locally Mailpit still receives everything.

**Lesson:** put the guard at the last point every email passes through (the transport), not in each template or action. Templates added later are then covered automatically.
