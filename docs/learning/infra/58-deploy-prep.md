# 58 — Getting the code ready to deploy

Milestone 10, step 10a · Dec 3, 2026

## What happened

Before any server exists, a few things in the code had to change, or they would break, or be unsafe, once the app runs behind Cloudflare on a public domain:

- **Next.js 16.4.6.** 16.4.2 had a published security advisory, and `next build` refused to finish every other run because of it.
- **`CLIENT_IP_HEADER`.** The API can read the visitor's address from a header the proxy sets (`CF-Connecting-IP`).
- **A slim `migrate` image** (188 MB): the compiled migrate script and migration files only, without the whole toolchain.
- **Web build arguments** for the `NEXT_PUBLIC_*` values, and a separate web build stage.
- **Two security fixes:**
  - venue map links must be `http(s)`;
  - the sign-in return path is parsed the way browsers parse it.

## Key ideas

- **Behind a proxy, the address you see is the proxy's.** Each request reaches the API from a Cloudflare edge server, so `req.ip` would be Cloudflare's address. Then every visitor routed through the same edge would share one rate-limit bucket. Cloudflare puts the real address in `CF-Connecting-IP`, and the API now reads it when `CLIENT_IP_HEADER` names that header.
- **A header is only as trustworthy as the path it came by.** Anyone who can reach the server directly can send `CF-Connecting-IP: <anything>`. So the setting is safe only if the server accepts traffic from Cloudflare alone, which is why the server setup closes every other way in.
- **`NEXT_PUBLIC_*` is baked in at build time.** Next.js writes those values into the JavaScript sent to browsers, so environment variables set when the container starts are too late. They become Docker build arguments instead, which means the web image is built for one domain.
- **Order stages for the cache.** The web build was in the same stage as the API build, so every image (even `migrate`) waited for Next.js, and changing the API URL rebuilt everything. Now `web-build` starts from `build`: the API, worker and migrate images never depend on it.
- **`??` versus `||`.** `process.env.X ?? fallback` keeps an empty string. An empty build argument would have produced an API URL of `""`. `||` treats empty as missing.
- **Parse URLs the way browsers do.** The old return-path check looked at the first characters. Browsers drop tabs and newlines and read `\` as `/`, so `/<tab>/evil.com` slipped through as `//evil.com`. Resolving the value with `new URL(value, base)` and requiring the same origin catches every spelling, because it uses the same rules as the browser.

## What testing taught us

- **Check the bundle, not the config.** Building the web image with `NEXT_PUBLIC_API_URL=https://api.example.test` and searching `.next/static` showed the new URL in the chunks and no `localhost:4000` left.
- **Run the image, not just the build.** The new `migrate` image ran against the local Postgres (`host.docker.internal` from inside Docker on a Mac) and printed "Migrations applied".
- **Look at a flaky test before blaming your change.** A db test failed once in the full parallel run and passed on its own and in its package. The code it covers wasn't touched, so it's noted as flaky, not "fixed".
