# ConnectX

Live room status for one campus. Students open a link (no login) to see which meeting rooms are free and how many seats are taken. Groups check in by scanning the QR code on the room's door. An operator (admin) adds rooms and amenities, corrects any room, prints QR codes and watches the pilot numbers.

Design: `docs/superpowers/specs/2026-12-14-connectx-mvp-design.md`. Plan: `docs/superpowers/plans/2026-12-14-connectx-mvp.md`.

## Pages

| Path | Who | What |
| --- | --- | --- |
| `/` | Students | Room list with seat counts, time picker (next 4 h), filters, Share |
| `/r/<room id>?c=<code>` | Students at the door | Room page with check-in, extend, "We're leaving", "This room is actually empty" |
| `/r/<room id>` | Anyone | Same page, view only |
| `/operator` | Operator | Rooms, set status, add/edit/retire rooms, new QR code |
| `/operator/qr` | Operator | Printable QR cards (one per room) |
| `/operator/metrics` | Operator | Gate 1 pilot numbers + CSV download |

## Run it locally

Needs Node 20 or newer. No database server needed: without `DATABASE_URL` the app uses a local PGlite database in `./.pglite`.

```bash
npm install
cp .env.example .env.local      # then set OPERATOR_PASSWORD and SESSION_SECRET
npm run db:migrate
npm run db:seed                 # 5 sample rooms; replace them from /operator
npm run dev                     # http://localhost:3000
```

`npm test` runs the test suite (in-memory database, no setup).

## Settings

| Env var | Meaning |
| --- | --- |
| `DATABASE_URL` | Postgres connection string. Empty = local PGlite |
| `OPERATOR_PASSWORD` | The shared operator password |
| `SESSION_SECRET` | Long random string used to sign the operator cookie |
| `PUBLIC_BASE_URL` | The site's public address, used inside the QR codes (for example `https://connectx.vercel.app`) |

Campus name, hours (8 AM to 11 PM), freshness thresholds (30 min / 2 h), check-in length (15 min to 3 h) and the near-term window (4 h) live in the `settings` table.

## Put it online (free tiers)

1. **Supabase**: create a project. Click **Connect** and copy the **Transaction pooler** connection string (port 6543), with your database password filled in. That is `DATABASE_URL`.
2. **GitHub**: put this code in a private repository.
3. **Vercel**: import the repository and add the four env vars above (`PUBLIC_BASE_URL` = the address Vercel gives you, for example `https://connectx-xyz.vercel.app`). Deploy. Vercel runs `npm run vercel-build`, which creates the tables and sample rooms in Supabase before building, so no terminal is needed.
4. Open `/operator`, sign in, replace the sample rooms with the real ones, then **Print QR codes** and stick each card on its door.

If a printed QR code leaks (for example someone shares a photo of it), press **New QR code** for that room and print a new card. The old one stops working for check-in.

## How status works

Everything is derived from an append-only `status_events` table: check-ins, check-outs, extensions, "actually empty" reports and operator settings. Seats taken = the sum of active check-ins' group sizes. Unavailable beats occupied; with no recent events a room shows "may be out of date" after 30 min and "Status unknown" after 2 h.
