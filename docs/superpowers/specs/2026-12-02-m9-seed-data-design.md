# Milestone 9: seed data — design

Approved Dec 2, 2026.

## Intent

`pnpm db:seed` loads two demo events ("Sharma Wedding", "DevFest Bhopal 2026") so every screen from milestones 3–8 has realistic data. It is used in two places:

- **Locally**, to test by hand. You sign in as a demo user through Mailpit.
- **On the hosted site**, where the owner signs in as a demo user to show or test the app. Real visitors sign up with their own email (sent through Resend) and create their own events. They don't see the demo events.

## Goals

- Re-runnable: fixed ids. Re-running resets the demo events to their seeded state.
- Dates relative to the day the seed runs, so the countdown, overdue tasks, "this week" and the 14-day registration chart always look alive.
- Sizes from DatabaseDesign "Seed data": the wedding has 5 sub-events, 120 households, 3 card distributors, 40 tasks, 12 budget categories and 25 expenses. DevFest has 12 sessions in 3 tracks, open registration with capacity and 400 registrations.
- Demo users: Priya Sharma (wedding owner), a family member, a card distributor and a helper scoped to one sub-event; a DevFest organizer and a volunteer.

## Non-goals

- The 5,000-guest load seed.
- Showing the demo events to visitors, or a "try the demo" button.
- Per-visitor copies.

## Anti-goals

- A seeded guest must never receive a real email.
- The seed must never touch rows it didn't create.

## Approaches

| Approach | Trade-off | Chosen |
| --- | --- | --- |
| Direct inserts with fixed ids | Fast and re-runnable; can backdate rows (registration history, overdue tasks, past activity) | Yes |
| Through core actions | Follows rule 1, but every row gets the current time, and 400 registrations would queue 400 emails | No |

CLAUDE.md rule 1 is about the running app. The seed is a developer and operator tool that runs outside it.

## Decided

- **Demo user emails:** built from `DEMO_EMAIL_BASE`. For example, `you@gmail.com` gives `you+priya@gmail.com`. Without it they are `priya@demo.test`, and Mailpit catches the codes.
- **Seeded guests and registrants** get `@demo.test` addresses (`.test` is reserved and can never receive mail).
- **The worker never sends to `.test` addresses when the transport is Resend.** It logs and skips them. With SMTP (Mailpit) it still sends, so local sign-in as `priya@demo.test` works. This is decision 011.
- **Steps:**
  - 9a: framework, demo users and the email guard
  - 9b: Sharma Wedding
  - 9c: DevFest Bhopal 2026
  - 9d: review and PR

## Left to the builder

The names, the data mix and the exact distribution, within the sizes above.
