# 56 — The DevFest seed and its photos

Milestone 9, step 9c · Dec 2, 2026

DevFest is the open-event demo: a public page, 400 registrations and sessions that fill up. It also needed gallery photos, which is the first time the seed touches anything outside Postgres.

## Write rows the way the app writes them

A registration isn't one row. `registerForEvent` creates:

- a contact tagged `registered`;
- an invitation marked "sent digitally";
- one `registered` attendance row per chosen session.

The seed writes exactly that shape. The organizer's Registrations tab, the registrant's link and the dashboard chart can't tell seeded registrations from real ones.

**Lesson:** read the action before writing a seed for it. A seed that invents its own shape produces data the app was never built for.

## Simulate the rule, don't fake the result

"Two sessions are full" could be faked by setting `capacity = taken`. Instead the seed runs the same rule the action runs. Each registrant picks a session per slot. If it's full, they fall back to another track, or skip the slot. Taken never exceeds capacity, because the rule makes that impossible.

The first run filled six sessions, not two. Tuning the demand (the morning AI talks are the draw) and Hall C's size got it to exactly two. A test now pins that.

## Photos without image files

A demo gallery needs pictures, but committing photos means licences and repository weight. `seed/photos.ts` draws "stage lights" instead: a dark hall, glowing circles in DevFest colours, a lit stage floor and audience silhouettes. It writes them as PNGs with a 60-line encoder (`zlib.deflateSync` for the pixels, `zlib.crc32` for the chunk checksums).

The seed doesn't make the thumbnails itself. It uploads each original to storage, inserts the media row as `pending` and adds a `media.process` outbox row, exactly like a real upload confirming. The worker then turns them into WebP. The demo exercises the real pipeline, and there's one place that knows how to process images.

One catch is the job id. BullMQ ignores a job whose id it has already seen. The outbox key is `media-<id>` for uploads, so a re-seed with the same fixed ids would be skipped as a duplicate. Seeded jobs add the run time: `media-<id>-seed-<ms>`.

## Resetting files as well as rows

Deleting the demo event's rows would leave its files in storage forever, including photos people uploaded to the demo since. Before the reset, the seed lists every media row in the demo events and deletes their files. That's best effort: storage being down shouldn't block a reset, it only leaves files behind.
