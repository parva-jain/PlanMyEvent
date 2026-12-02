# Milestone 9a: seed framework, demo users and email guard — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `pnpm db:seed` creates the six demo users and their personal workspaces. It can be re-run safely, and its fixed ids and relative-date helpers are ready for 9b and 9c. The worker never emails `.test` addresses through Resend.

**Architecture:** The new folder `packages/db/src/seed/` holds the pure helpers (ids, clock, emails) and `runSeed`, which writes everything in one transaction with direct Drizzle inserts. `src/seed.ts` stays the CLI entry point. The worker gets a transport wrapper that is applied only for Resend.

**Tech stack:** TypeScript, Drizzle, Postgres 17, Vitest, NestJS worker.

**Spec:** `docs/superpowers/specs/2026-12-02-m9-seed-data-design.md`

## Global constraints

- Ids are UUIDv7-shaped (`isUuidV7` passes). The seed's ids are deterministic from a key and a namespace.
- Reuse `addDays`, `zonedTimeToUtc` and `utcToZonedParts` from `@pme/contracts`. Don't write new time zone code.
- Demo users: `priya` Priya Sharma, `rahul` Rahul Sharma, `meena` Meena Iyer, `arjun` Arjun Mehta, `ananya` Ananya Verma, `kabir` Kabir Khan.
- Emails: with `DEMO_EMAIL_BASE=you@gmail.com`, `priya` → `you+priya@gmail.com`. Without it → `priya@demo.test`.
- Commits are one line (conventional), staged by file name, and have no Co-Authored-By trailer (memory: user preference).
- Never touch rows the seed didn't create.

## Review focus

1. **Someone signed in with a demo email before the first seed.** Better Auth created that user with a random id. The seed must reuse that user and its workspace, not fail on the unique email. Tested in Task 2.
2. **`DEMO_EMAIL_BASE` changes between runs.** The user keeps its id and gets the new email. Tested in Task 2.
3. **Malformed `DEMO_EMAIL_BASE`** (no `@`, or already contains `+`). It fails at start with a clear message. Tested in Task 1.
4. **Uppercase or other reserved domains** (`X@Demo.TEST`, `.example`, `.invalid`, `.localhost`). They are skipped too. Tested in Task 3.
5. **Running the seed twice in a row.** The second run changes nothing and creates no duplicates. Tested in Task 2.

---

### Task 1: Ids, clock and demo emails (pure)

**Files:**
- Create: `packages/db/src/seed/ids.ts`, `packages/db/src/seed/clock.ts`, `packages/db/src/seed/emails.ts`
- Test: `packages/db/src/seed/helpers.test.ts`

**Interfaces (produces):**
- `seedId(key: string, namespace?: string): string`. Bytes 0–5 are the fixed ms for 2026-01-01T00:00:00Z. Bytes 6–15 come from `sha256('pme-seed:' + namespace + ':' + key)`. The version nibble is 7 and the variant is `10`. `namespace` defaults to `''`.
- `todayIn(timeZone: string, now?: Date): string` returns `YYYY-MM-DD`.
- `createSeedClock(today: string, timeZone: string): { today: string; date(offsetDays: number): string; at(offsetDays: number, time: string): Date }`
- `demoEmail(handle: string, base?: string): string`
- `parseEmailBase(value: string | undefined): string | undefined` throws `Error('DEMO_EMAIL_BASE must be a plain address like you@gmail.com')` on a value without exactly one `@`, or with a `+` in the local part.

- [ ] **Step 1:** Write the tests:
  - `seedId('event:wedding')` is stable across calls and passes `isUuidV7`.
  - Different keys differ, and the same key differs across namespaces.
  - `createSeedClock('2026-12-02','Asia/Kolkata').at(1,'09:30').toISOString() === '2026-12-03T04:00:00.000Z'`, and `.date(-3) === '2026-11-29'`.
  - `todayIn('Asia/Kolkata', new Date('2026-12-02T20:00:00Z')) === '2026-12-03'`.
  - `demoEmail('priya','you@gmail.com') === 'you+priya@gmail.com'` and `demoEmail('priya') === 'priya@demo.test'`.
  - `parseEmailBase('nope')` and `parseEmailBase('a+b@x.com')` throw, and `parseEmailBase(undefined)` returns undefined.
- [ ] **Step 2:** Run `pnpm --filter @pme/db exec vitest run src/seed/helpers.test.ts`. Expect FAIL (modules missing).
- [ ] **Step 3:** Implement the three files.
- [ ] **Step 4:** Run the same command. Expect PASS.
- [ ] **Step 5:** Commit `feat(db): seed ids, relative-date clock and demo emails`.

### Task 2: Demo users, `runSeed` and the CLI

**Files:**
- Create: `packages/db/src/seed/users.ts`, `packages/db/src/seed/run.ts`
- Modify: `packages/db/src/seed.ts` (CLI: reads `DEMO_EMAIL_BASE` and `SEED_TODAY`, calls `runSeed`, prints the summary)
- Create: `packages/db/.env.example` entries, or add to the existing env docs: `DEMO_EMAIL_BASE=`, `SEED_TODAY=`
- Test: `packages/db/src/seed/seed.test.ts` (compose Postgres)

**Interfaces:**
- Consumes `seedId`, `demoEmail` and `parseEmailBase` from Task 1, and `personalWorkspaceName` from `@pme/core`.
- Produces:
  - `DEMO_USERS: readonly { key: DemoUserKey; name: string }[]` and `type DemoUserKey = 'priya' | 'rahul' | 'meena' | 'arjun' | 'ananya' | 'kabir'`.
  - `seedDemoUsers(tx: DrizzleTx, opts: { emailBase?: string; namespace?: string }): Promise<Record<DemoUserKey, { userId: string; workspaceId: string; email: string }>>`.
    - For each user, look it up by email first (citext). If found, keep its id and only update `name` and `emailVerified=true`.
    - Otherwise insert with `seedId('user:'+key, ns)`, with `onConflictDoUpdate` on id setting email and name.
    - Then find its personal workspace, or insert one with `seedId('workspace:'+key, ns)` and `personalWorkspaceName(name)`.
  - `runSeed(db: Database, opts: { today?: string; emailBase?: string; namespace?: string }): Promise<SeedSummary>`. One transaction. `SeedSummary = { users: Record<DemoUserKey, string /* email */> }`. 9b and 9c add events to it.

- [ ] **Step 1:** Write the tests. Each test uses `namespace = newId()` and `emailBase = \`seed-${newId()}@example.com\``, and deletes its users and workspaces in `afterAll` (via `deleteTestUser`).
  - The first run creates 6 users with `emailVerified` true and one personal workspace each. The emails match `demoEmail`.
  - A second run returns the same ids and the counts don't change.
  - A user pre-inserted with priya's email and a random id is reused: same id, workspace created, no error.
  - Re-running with a different `emailBase` keeps the ids and updates the emails.
- [ ] **Step 2:** Run `pnpm --filter @pme/db exec vitest run src/seed/seed.test.ts`. Expect FAIL.
- [ ] **Step 3:** Implement `users.ts`, `run.ts` and the CLI. The CLI prints one line per user: `name <email>`, plus a hint to read the codes at http://localhost:8025 when there's no base.
- [ ] **Step 4:** Run the test (PASS). Then run `pnpm db:seed` twice against the compose database, and check that the second run prints the same output without errors.
- [ ] **Step 5:** Commit `feat(db): seed demo users and their workspaces`.

### Task 3: Never email reserved domains through Resend

**Files:**
- Modify: `apps/worker/src/email/transports.ts`, `apps/worker/src/email/email.module.ts`
- Test: `apps/worker/src/email/transports.test.ts`
- Create: `docs/decisions/011-demo-data-never-emailed.md`. Modify: `docs/decisions/README.md` (add a row)

**Interfaces (produces):**
- `isUndeliverable(address: string): boolean` is true when the domain (lower-cased) ends in `.test`, `.example`, `.invalid` or `.localhost`, or equals one of those labels.
- `skipUndeliverable(inner: EmailTransport, onSkip: (to: string) => void): EmailTransport`.
- The module wraps only `resendTransport(...)`. SMTP stays unwrapped, so Mailpit still gets `priya@demo.test` codes.

- [ ] **Step 1:** Write the tests:
  - `isUndeliverable('x@Demo.TEST')`, `('a@b.example')` and `('a@b.invalid')` are true. `('a@gmail.com')` and `('a@test.com')` are false.
  - The wrapped transport doesn't call `inner.send` for `x@demo.test`, and it calls `onSkip` once. It does forward `a@gmail.com`.
- [ ] **Step 2:** Run `pnpm --filter @pme/worker exec vitest run src/email/transports.test.ts`. Expect FAIL.
- [ ] **Step 3:** Implement. `onSkip` logs `skipped email to a reserved domain` through the module's Logger, without the address (the processor already avoids logging addresses).
- [ ] **Step 4:** Run the test and expect PASS. Then run `pnpm --filter @pme/worker test`, all passing.
- [ ] **Step 5:** Write decision 011: context (seeded guests, Resend reputation), decision, consequences (local Mailpit still shows everything).
- [ ] **Step 6:** Commit `feat(worker): never send email to reserved domains through Resend`.

### Task 4: Docs and wrap-up

**Files:** `docs/STATUS.md` (milestone 9 section with steps 9a–9d, 9a done, "Start here" updated), `docs/learning/backend/54-seed-data.md`, and this plan's checkboxes.

- [ ] **Step 1:** Run `pnpm lint && pnpm typecheck && pnpm format:check`. All should pass.
- [ ] **Step 2:** Write the learning note: deterministic ids, why direct inserts, relative dates, the email guard.
- [ ] **Step 3:** Commit `docs: milestone 9a status, design, plan and learning note 54`.
