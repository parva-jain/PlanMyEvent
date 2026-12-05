# 012. Self-hosted on one Oracle Cloud free server

- Status: Accepted
- Date: 2026-12-03

## Context

After milestone 9 every MVP feature is built, and the app goes live as a portfolio project that may later become a real product. The owner wants it to cost nothing, or very little, and to teach deployment properly.

Five long-running pieces have to be hosted: the web app, the API (which holds Socket.io connections), the worker (always polling BullMQ), Postgres and Redis. Storage, email and the bot check already target Cloudflare R2, Resend and Turnstile, which all have free tiers.

The options considered:

- **Free tiers of managed platforms** (Vercel, Render or Koyeb, Neon, Upstash). These cost ₹0, but free web services sleep, which drops sockets and stops the worker. Upstash's free Redis caps commands per month, and BullMQ's polling uses them up even when idle. Vercel's Hobby plan forbids commercial use. And you'd mostly learn each platform's dashboard.
- **Mixed** (web on Vercel, the rest on a server). This keeps the Vercel licence problem and has two deploy paths.
- **One server running everything in Docker.** You learn the whole stack: Linux, Docker in production, a reverse proxy, DNS and TLS, CI/CD, backups and monitoring.

## Decision

- **Server:** one Oracle Cloud Always Free ARM server (Ampere A1, up to 4 OCPUs and 24 GB, in an Indian region) runs Postgres, Redis, the API, the worker and the web app with Docker Compose.
  - If Oracle signup or ARM capacity fails, fall back to a Hetzner CX22 (about €4–5 a month). The same Compose files work there.
- **Cloudflare:** DNS for the domain and the proxy in front, plus R2 storage and Turnstile.
- **Email and monitoring:** Resend for email; Sentry and a free uptime monitor watch the site.
- **Images:** built in GitHub Actions for `linux/arm64`, pushed to GitHub's container registry and pulled by the server. The server never builds.
- **Domain:** the only fixed cost.

## Consequences

- **What it costs:** the domain, about ₹100–1,000 a year. Everything else is on free tiers, within their limits:
  - Resend: 3,000 emails a month, 100 a day.
  - R2: 10 GB.
- **Backups:** the database lives on the server, so backups are our job. A nightly `pg_dump` goes to R2, with a restore practised once.
- **Uptime:** one server is a single point of failure. That's acceptable for a portfolio project, and SystemDesign stage 1 already assumes one API and one worker container.
- **Oracle reclaims idle free servers.** A running app with real traffic avoids that, and the uptime monitor's requests count as activity.
- **The real client address:** every request arrives through Cloudflare, so the API reads it from `CF-Connecting-IP` (`CLIENT_IP_HEADER`). The server must not be reachable except through Cloudflare.
- **Moving later is cheap:** moving to managed services means changing connection strings, not code.

## Amendment (2026-12-05): no paid domain, live first

The owner chose not to buy a domain and wants the app live as soon as possible. What changed:

- **Domain:** a free DNSExit domain, `planmyevent.run.place`. Its DNS stays at DNSExit.
  - `run.place` isn't on the Public Suffix List, so Cloudflare can't take the zone, and there's no Cloudflare proxy, Tunnel or R2 custom domain.
  - The server's firewall is the only way in (SSH, 80, 443).
  - `CLIENT_IP_HEADER` stays unset, because Caddy sets X-Forwarded-For.
- **One address:** Caddy serves the web app and the API from the same address (`/v1` and `/socket.io` go to the API), with storage at `s3.<domain>`.
  - Other `*.run.place` sites can set cookies for `.run.place`, so keeping the app on one host is the safer way to run sign-in.
- **Storage:** SeaweedFS runs on the server (as it does locally) instead of R2. That's no account and no card, and switching to R2 later is only settings.
- **Email:** Gmail SMTP with an app password. Resend refuses free domains when you add them, and every provider that verifies a sending domain would do the same. The sender is the Gmail address, with a limit of about 500 a day. `EMAIL_SKIP_RESERVED=true` keeps demo addresses out of it. With a paid domain later, setting `EMAIL_TRANSPORT=resend` switches back.
- **Builds:** images are built on the server (`docker compose up --build`) to go live quickly. GitHub Actions builds, backups off the server, monitoring and Sentry come after go-live.
- **Cost:** ₹0.
