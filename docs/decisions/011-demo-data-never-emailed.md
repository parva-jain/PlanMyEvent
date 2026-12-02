# 011. Demo data is never emailed

- Status: Accepted
- Date: 2026-12-02

## Context

Milestone 9 seeds two demo events, with 120 households and 400 registrants, into local and hosted databases. On the hosted site anyone signed in as a demo organiser can press "Send invitations". Resend would then try to deliver to made-up addresses. The bounces count against the sending domain's reputation and can get the account suspended.

The demo users also need to sign in. Locally Mailpit catches every email; on the hosted site the owner needs a real inbox.

## Decision

- **Seeded guests and registrants** get `@demo.test` addresses. `.test` is reserved (RFC 2606) and can never receive mail.
- **The worker drops email to reserved top-level domains** (`.test`, `.example`, `.invalid`, `.localhost`) when the transport is Resend. It logs that one was skipped (never the address) and the job succeeds. The SMTP transport (Mailpit) is not filtered, so everything still shows up locally.
- **Demo users' emails** come from `DEMO_EMAIL_BASE` as plus-addresses (`you@gmail.com` → `you+priya@gmail.com`), so one real inbox receives every demo user's sign-in code. Without it they are `priya@demo.test`, for local use.

## Consequences

- Inviting seeded guests on the hosted site "works" in the app (statuses change) but sends nothing.
- A real user who types a `.test` address gets no email in production, which is correct: it could never arrive.
- The filter sits in the transport, so every email template is covered, including ones added later.
