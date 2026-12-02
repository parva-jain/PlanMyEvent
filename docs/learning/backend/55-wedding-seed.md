# 55 — The Sharma Wedding seed

Milestone 9, step 9b · Dec 2, 2026

The wedding is the first demo event: 120 households, 40 tasks, 25 expenses and a month of history, written in under a second. Three ideas carried most of it.

## Design the data from the screens backwards

The seed starts from what each screen should show, then works out the rows that produce it:

- **Dashboard:** "18 days to go", three overdue tasks, five due this week, four payments due, and the mehendi under "Needs your attention".
- **Team:** a card distributor who only sees guests, and a helper who only sees the sangeet.
- **Activity:** guests RSVPing through their links.

Some numbers can't be typed in directly. The mehendi should be "nearly full", but how full it is depends on how many guests confirmed. So the seed counts the confirmations first and then sets the capacity to `ceil(confirmed / 0.94)`. Write the rule, not the number.

**Lesson:** a test that reads the seed through the real `loadDashboardAggregate` and `dashboardFor` proves the demo shows what you meant, and keeps proving it when a query changes.

## Random, but the same every time

Picking 120 names and RSVP answers by hand would be tedious. Using `Math.random` would change the demo on every run, and fixed ids would then point at different people. `createRandom(20261202)` is a tiny seeded generator (mulberry32): the same seed gives the same sequence, so the "random" data comes out identical on every run and on every machine.

## Re-running means "reset"

A demo people click around in drifts: tasks get ticked, guests deleted. Re-running the seed deletes the demo event and writes it again, all in one transaction. A failure halfway leaves the old demo in place, not half of a new one. `deleteEvents` now lives in `seed/reset.ts` and the test helpers reuse it.

Fixed ids make the reset feel seamless. The event, every invitation and every task keep their ids, so a bookmarked page or a guest's link (derived from the invitation id and `INVITATION_LINK_KEY`) still works after a reset.

## Back-dating

Core actions stamp `now()`. The seed sets `created_at`, `responded_at`, `sent_at` and `completed_at` itself. The team joined weeks ago, cards went out over the last fortnight, and RSVPs trickled in this week. Activity rows are written with their own `created_at`, and the feed sorts by it.

**Watch out:** the seed writes past dates only. A `completed_at` in the future, or a task completed before the event existed, looks wrong on screen. That's why completion dates are clamped.
