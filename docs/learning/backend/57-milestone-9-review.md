# 57 — Reviewing milestone 9

Milestone 9, step 9d · Dec 2, 2026

Milestone 9 added no endpoints and no screens, so the review asked a different question: does the seeded data behave like real data everywhere the app reads it? It found one mismatch, and the full test run found a second problem.

## Fake history has to use the real verbs

The activity feed decides what to show, and whether to offer Undo, from the entry's `action`. A guest answering through their link writes `attendance.respond`, which is shown as a reply and can't be undone. The wedding seed wrote `attendance.update`, the organizer's edit, so the feed showed seeded RSVPs as edits and offered to undo them.

Now the seed writes `respond`. The other seeded entries were checked against the actions that write them for real: `member.join`, `invitation.register`, `task.update`, `expense.create` and `event.update`.

**Lesson:** when you write history by hand, copy the verb from the action that would have written it. The reader trusts the verb.

## A test timeout can corrupt its own clean-up

Every seed test passed alone. Under `pnpm test`, where all packages share the database, three failed with a foreign-key error. Two things combined:

1. A whole seed (a few thousand rows) took longer than vitest's 5-second default, so the test timed out.
2. Vitest then ran `afterAll`, which deletes the demo events. The timed-out seed was still running in its transaction, and the clean-up raced it.

The real problem was the timeout. The foreign-key error was a side effect. The seed tests now allow 60 seconds.

**Lesson:** when a timeout and a strange error show up together, fix the timeout first. A test that "times out" hasn't stopped; only the runner has stopped waiting.

## Things that turned out fine

- **Production safety.** In production the seed refuses to start without `INVITATION_LINK_KEY` and the `S3_*` settings, the same `devDefault` rule as the apps. It only ever deletes the two demo events (by fixed id) and, in tests, users whose email carries the test namespace.
- **Caches after a reset.** The dashboard cache can show the old numbers for up to 30 seconds. Permission caches are keyed by the event's `roles_version`, and a reset rewrites the same roles and assignments, so a cached entry is still correct.
- **Email.** Seeded guests are all `@demo.test`. The worker skips that domain through Resend (decision 011), so pressing "Send invitations" on the hosted demo sends nothing real.
