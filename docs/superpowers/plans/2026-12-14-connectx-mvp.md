# ConnectX MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A phone-first web app where students see live room status with seat counts, check in/out by scanning a door QR, and an operator manages rooms and sees pilot metrics.

**Architecture:** One Next.js App Router app. Pure TypeScript logic (`src/lib/status.ts`, `src/lib/alternatives.ts`) derives everything from an append-only `status_events` table; server actions and route handlers write events. Drizzle ORM talks to Postgres (`postgres-js` in production, PGlite in tests and local dev).

**Tech Stack:** Next.js 15 (App Router, TypeScript, server actions), Drizzle ORM + drizzle-kit, `postgres` (prod), `@electric-sql/pglite` (tests/dev), Vitest, `qrcode`, `date-fns` + `date-fns-tz`, plain CSS modules.

**Spec:** `docs/superpowers/specs/2026-12-14-connectx-mvp-design.md` (copy of https://claude.ai/artifact/PuQckxkkJ2Ef6pCSVuQ4wd)

## Global Constraints

- Students never log in; the room list is reachable in one tap from a link or QR.
- All displayed times in `Asia/Kolkata`; store timestamps as UTC `timestamptz`.
- Defaults (in `settings`, editable): campus name "Altera campus", hours 08:00–23:00, freshness 30 min / 120 min, check-in length 15–180 min, near-term window 240 min in 30-min steps, max 3 alternatives.
- No personal data stored: only random device ids (cookie `cx_did`, UUID v4, 1-year, httpOnly, SameSite=Lax). One-line privacy note in the page footer: "ConnectX stores an anonymous ID on this device to count visits. No names or contacts are collected."
- Operator auth: env `OPERATOR_PASSWORD`; cookie `cx_op` = HMAC-SHA256 of `"operator"` with env `SESSION_SECRET`, 12 h.
- Env `DATABASE_URL`; if absent, use PGlite at `./.pglite` (dev) or in-memory (tests).
- Phone-first layout (works at 360 px wide); no client-side framework beyond React.
- Status labels, exact copy: "Available", "Occupied", "Full", "Unavailable", "Status unknown", "may be out of date", "Probably free since {time}", "expected".

## Review Focus

1. Two groups checking in at once for the last seats: the second must be refused ("Only N seats left"), never push seats above capacity. → Task 4 test `rejects check-in beyond free seats under concurrency`.
2. A stale or leaked QR code after the operator regenerates it: check-in must be refused with "This QR code is out of date. Scan the one on the door." → Task 4 test `rejects old code after regenerate`.
3. Time picker near closing time (e.g. 10:40 PM): offers only slots before 23:00, and none when campus is closed; check-in end time is clamped to closing ("until 11:00 PM"). → Task 2 tests `timeSlots near closing` and Task 4 `clamps end to campus close`.
4. A device with an expired check-in pressing "We're leaving" or "Extend": leave is a no-op success; extend is refused and the page offers a fresh check-in. → Task 4 test `extend after expiry is refused`.
5. Retired room still referenced by an old QR: room page shows "This room is no longer listed" with link to the list; no check-in. → Task 6 test `retired room page`.

---

## File Structure

```
src/db/schema.ts            tables
src/db/client.ts            getDb(): Drizzle over postgres-js or PGlite
src/db/migrate.ts           apply migrations (used by tests and `npm run db:migrate`)
src/db/seed.ts              sample rooms + default settings
src/lib/settings.ts         Settings type, defaults, getSettings(db)
src/lib/time.ts             IST helpers, timeSlots()
src/lib/status.ts           deriveRoomStatus() — pure
src/lib/alternatives.ts     pickAlternatives() — pure
src/lib/rooms.ts            listRoomsWithStatus(db, at) — reads + derive
src/lib/checkins.ts         checkIn/checkOut/extend/reportEmpty/operatorSet — writes
src/lib/device.ts           device id cookie helpers
src/lib/auth.ts             operator cookie sign/verify
src/lib/metrics.ts          logUsage(), computeMetrics(), usageCsv()
src/middleware.ts           sets cx_did; guards /operator
src/app/page.tsx            room list (server) + RoomList.tsx (client, polling)
src/app/api/rooms/route.ts  GET rooms JSON ?at=
src/app/r/[roomId]/page.tsx room page + actions.ts
src/app/operator/...        login, rooms, room edit, status, qr sheet, metrics, csv route
tests/...                   mirrors src
```

---

### Task 1: Project scaffold, schema, DB client, seed

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `drizzle.config.ts`, `src/db/schema.ts`, `src/db/client.ts`, `src/db/migrate.ts`, `src/db/seed.ts`, `src/lib/settings.ts`, `tests/helpers/db.ts`, `.env.example`, `.gitignore`
- Test: `tests/db/schema.test.ts`

**Interfaces:**
- Produces:
  - Tables (`src/db/schema.ts`):
    - `rooms`: `id uuid pk`, `name text`, `seats int (1..50)`, `floor text`, `locationNote text null`, `amenities text[] default {}`, `checkinCode text` (8 chars, base32), `active bool default true`, `createdAt timestamptz`.
    - `statusEvents`: `id uuid pk`, `roomId uuid fk`, `kind enum('check_in','check_out','extend','report_empty','operator_set')`, `statusSet enum('occupied','available','unavailable') null`, `startsAt timestamptz`, `endsAt timestamptz null`, `groupSize int null`, `roomsChecked enum('0','1','2+') null`, `reason text null`, `checkinId uuid null` (for check_out/extend: the check_in it refers to), `deviceId text`, `createdAt timestamptz default now()`.
    - `usageEvents`: `id uuid pk`, `deviceId text`, `type text`, `roomId uuid null`, `referrerId text null`, `meta jsonb null`, `createdAt timestamptz`.
    - `settings`: single row `id int pk = 1`, `campusName`, `openTime text 'HH:mm'`, `closeTime`, `freshMin int`, `staleMin int`, `minCheckinMin`, `maxCheckinMin`, `windowMin`, `maxAlternatives`.
  - `type Db` and `getDb(): Db` (`src/db/client.ts`); `createTestDb(): Promise<Db>` (`tests/helpers/db.ts`, in-memory PGlite, migrated).
  - `type Settings`, `DEFAULT_SETTINGS: Settings`, `getSettings(db: Db): Promise<Settings>` (`src/lib/settings.ts`).
  - `seed(db: Db): Promise<void>` inserts settings + 5 sample rooms: Room 101 (6, "1st floor"), Room 102 (5, "1st floor"), Pod A (2, "2nd floor"), Pod B (2, "2nd floor"), Room 201 (8, "2nd floor").
  - npm scripts: `dev`, `build`, `test` (vitest run), `db:generate`, `db:migrate`, `db:seed`.

- [ ] **Step 1:** `npx create-next-app@latest . --ts --app --src-dir --no-tailwind --eslint --import-alias "@/*"`; add deps listed in Tech Stack; add Vitest config (node env, `@` alias).
- [ ] **Step 2: Write failing test** `tests/db/schema.test.ts`: `seed inserts 5 rooms and default settings` → `(await db.select().from(rooms)).length === 5`, every room has an 8-char `checkinCode`, `getSettings(db)` deep-equals `DEFAULT_SETTINGS`.
- [ ] **Step 3:** Run `npm test` → FAIL (modules missing).
- [ ] **Step 4:** Implement schema, client, migrate (drizzle-kit generated SQL in `drizzle/`), seed, settings.
- [ ] **Step 5:** `npm test` → PASS; `npm run build` succeeds.
- [ ] **Step 6:** Commit `chore: scaffold app, schema, seed`.

### Task 2: Time helpers and status engine (pure)

**Files:**
- Create: `src/lib/time.ts`, `src/lib/status.ts`
- Test: `tests/lib/time.test.ts`, `tests/lib/status.test.ts`

**Interfaces:**
- Consumes: `Settings`, row types from `schema.ts` (`Room`, `StatusEvent` = `typeof x.$inferSelect`).
- Produces:
  - `formatIst(d: Date): string` → e.g. `"4:30 PM"`; `istDayKey(d: Date): string` → `"2026-12-14"`.
  - `timeSlots(now: Date, s: Settings): Date[]` — "now" excluded; next 30-min boundaries up to `now + windowMin`, only those strictly before close and at/after open (IST).
  - `isOpen(at: Date, s: Settings): boolean`; `closeAt(day: Date, s: Settings): Date`.
  - `type RoomState = 'available' | 'occupied' | 'full' | 'unavailable' | 'unknown'`
  - `type Freshness = 'fresh' | 'stale' | 'unknown'`
  - `type RoomStatus = { state: RoomState; seatsTaken: number; seats: number; freeAt: Date | null; probablyFreeSince: Date | null; reason: string | null; lastEventAt: Date | null; freshness: Freshness; expected: boolean; activeCheckins: { id: string; deviceId: string; endsAt: Date; groupSize: number }[] }`
  - `deriveRoomStatus(room: Room, events: StatusEvent[], at: Date, now: Date, s: Settings): RoomStatus` — `at` is the time being viewed (= now or a slot), `expected = at > now`.

Algorithm (not determined by signature):
1. Active check-ins at `at`: each `check_in` whose effective end (latest of its own `endsAt` and any `extend` with that `checkinId`) > `at`, `startsAt <= at`, and no `check_out` with that `checkinId` and no `report_empty` / `operator_set` for the room created after it and at/before `now`.
2. Latest `operator_set` (by createdAt) not superseded by a later check-in: if `unavailable` and (`endsAt` null or > at) → `unavailable` with `reason`. If `occupied` and (`endsAt` null or > at) → counts as all seats, `freeAt = endsAt`. If `available` it just resets.
3. `seatsTaken = min(seats, Σ groupSize)`; state `full` if seatsTaken ≥ seats, `occupied` if > 0, else `available`. `freeAt` = max effective end.
4. If no active check-in but the most recent check-in expired without check-out/report and no later event: `probablyFreeSince = its end`, state `available`.
5. `lastEventAt` = newest event createdAt ≤ now. Freshness from `now - lastEventAt`: ≤ freshMin fresh; ≤ staleMin stale; else (or no events) unknown. If freshness is `unknown` and state is `available`, state becomes `unknown`. Occupied/full/unavailable with a future end keep their state regardless of age.

- [ ] **Step 1: Write failing tests** (`now` = 2026-12-14 15:00 IST unless noted; room 5 seats):
  - `no events → unknown, 0 of 5`
  - `one check-in of 3 → occupied, seatsTaken 3, freeAt = its end`
  - `two check-ins 3+2 → full, freeAt = later end`
  - `seats capped: operator occupied without size → full 5 of 5`
  - `check_out ends only that check-in`
  - `report_empty ends all earlier check-ins`
  - `extend moves freeAt`
  - `expired check-in → available, probablyFreeSince = end`
  - `unavailable with until passed → not unavailable`
  - `unavailable beats occupied`
  - `freshness: 10 min fresh, 45 min stale, 3 h unknown`
  - `at = now+60min: check-in ending now+30 → available, expected true`
  - time: `timeSlots at 14:10 → 14:30…18:00 (8 slots)`, `timeSlots near closing` (22:40 IST → `[]`, since 23:00 is not before close), `timeSlots at 06:00 → starts 08:00`, `formatIst(2026-12-14T11:00Z) → "4:30 PM"`.
- [ ] **Step 2:** `npx vitest run tests/lib` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run tests/lib` → PASS.
- [ ] **Step 5:** Commit `feat: status engine and time helpers`.

### Task 3: Alternatives (pure)

**Files:** Create `src/lib/alternatives.ts`; Test `tests/lib/alternatives.test.ts`

**Interfaces:**
- Consumes: `RoomStatus`, `Room`.
- Produces: `type RoomView = { room: Room; status: RoomStatus }`; `pickAlternatives(all: RoomView[], opts: { excludeRoomId?: string; needSeats: number; floor?: string; max: number }): RoomView[]` — keep active rooms with state `available` (not `unknown`) and `seats - seatsTaken >= needSeats`, or `occupied` with enough free seats; sort same floor first, then fewest spare seats, then name; take `max`.

- [ ] **Step 1: Failing tests:** `excludes the room itself`, `excludes unavailable, unknown and full`, `partly occupied room with enough free seats qualifies`, `same floor first then fewest spare seats`, `caps at max 3`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. **Step 5:** Commit `feat: alternatives`.

### Task 4: Writes — check-in, check-out, extend, report empty, operator set

**Files:** Create `src/lib/rooms.ts`, `src/lib/checkins.ts`; Test `tests/lib/checkins.test.ts`, `tests/lib/rooms.test.ts`

**Interfaces:**
- Consumes: `Db`, `deriveRoomStatus`, `getSettings`.
- Produces:
  - `listRoomsWithStatus(db: Db, at: Date, now?: Date): Promise<RoomView[]>` (active rooms only, ordered by floor then name; events loaded for the last 24 h + any open operator_set).
  - `getRoomView(db, roomId, at, now?): Promise<RoomView | null>`
  - `type ActionResult = { ok: true } | { ok: false; error: string }`
  - `checkIn(db, input: { roomId: string; code: string; deviceId: string; groupSize: number; endsAt: Date; roomsChecked?: '0'|'1'|'2+' }, now?: Date): Promise<ActionResult & { checkinId?: string }>`
  - `checkOut(db, { roomId, deviceId }, now?)`, `extend(db, { roomId, deviceId, endsAt }, now?)`, `reportEmpty(db, { roomId, code, deviceId }, now?)`
  - `operatorSet(db, { roomId, status: 'available'|'occupied'|'unavailable', endsAt?: Date; reason?: string }, now?)` (deviceId `"operator"`).
  - `regenerateCode(db, roomId): Promise<string>`

Rules: wrong code → `"This QR code is out of date. Scan the one on the door."`; room inactive → `"This room is no longer listed."`; unavailable → `"This room is unavailable right now."`; end must be 15–180 min from now, clamped to campus close (if clamped below 15 min → `"Campus closes soon. Check-in isn't available now."`); groupSize 1..free seats else `"Only N seats left."`; device with an active check-in in this room → `"You're already checked in here."`. Check-in runs in a transaction with `SELECT … FOR UPDATE` on the room row so concurrent check-ins serialize. Extend on no active check-in for that device → `"Your check-in has ended. Check in again."`. Check-out without an active check-in → ok (no event).

- [ ] **Step 1: Failing tests:** `check-in makes room occupied with seats`, `rejects wrong code`, `rejects old code after regenerate`, `rejects check-in beyond free seats under concurrency` (two `Promise.all` check-ins of 3 into a 5-seat room → exactly one ok), `clamps end to campus close` (now 22:30 IST, ask 1 h → endsAt 23:00), `rejects end under 15 min`, `check-out frees only own seats`, `extend after expiry is refused`, `report empty clears all`, `operator unavailable blocks check-in`, `listRoomsWithStatus excludes retired rooms`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. **Step 5:** Commit `feat: check-in and operator writes`.

### Task 5: Device id, usage logging, student room list

**Files:** Create `src/middleware.ts`, `src/lib/device.ts`, `src/lib/metrics.ts` (logUsage only here), `src/app/page.tsx`, `src/app/RoomList.tsx`, `src/app/api/rooms/route.ts`, `src/app/api/usage/route.ts`, `src/app/layout.tsx`, `src/app/globals.css`; Test `tests/api/rooms.test.ts`, `tests/lib/usage.test.ts`

**Interfaces:**
- Produces:
  - Middleware: if no `cx_did` cookie, set one; if URL has `?ref=<id>` and the cookie was just created, log `share_arrival` with `referrerId`. Matcher excludes `/_next`, static files, `/api/*`.
  - `getDeviceId(): Promise<string>` (reads cookie in server components/actions).
  - `logUsage(db, e: { deviceId: string; type: UsageType; roomId?: string; referrerId?: string; meta?: object }): Promise<void>`; `type UsageType = 'list_view'|'time_change'|'filter_change'|'room_open'|'check_in'|'check_out'|'extend'|'report_empty'|'alt_tap'|'share_arrival'|'share_click'`.
  - `GET /api/rooms?at=<ISO>` → `{ now, at, expected, slots: string[], rooms: { id, name, seats, floor, locationNote, amenities, state, seatsTaken, freeAt, probablyFreeSince, reason, lastEventAt, freshness }[] }`. Invalid/out-of-window `at` → treat as now. Never exposes `checkinCode` or device ids.
  - `POST /api/usage` `{ type, roomId?, meta? }` → 204 (client events: time/filter changes, alt taps, share click).
- UI: header (campus name, time picker "Now" + slots), filters (min seats select 1–8+, floor select from rooms), card per room matching the spec sketch with a coloured dot (green available, amber occupied, red full, grey unavailable/unknown), "may be out of date" line when stale, "expected" tag when `at` is future. Each card links to `/r/{id}`. Polls `/api/rooms` every 30 s and on window focus. Empty filter result → "No room matches" + up to 3 alternatives ignoring the floor filter. Share button (Web Share API, fallback copy) with URL `/?ref={deviceId}`. Footer privacy line.

- [ ] **Step 1: Failing tests:** route handler `returns rooms without checkin codes`, `bad at param falls back to now`, `at in window sets expected true`; `logUsage writes a row`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS; `npm run dev`, open `/` at 375 px width, verify cards render seed rooms as "Status unknown". **Step 5:** Commit `feat: student room list`.

### Task 6: Room page with door-only check-in

**Files:** Create `src/app/r/[roomId]/page.tsx`, `src/app/r/[roomId]/actions.ts`, `src/app/r/[roomId]/CheckInForm.tsx`; Test `tests/app/room-actions.test.ts`

**Interfaces:**
- Consumes: `getRoomView`, `checkIn`, `checkOut`, `extend`, `reportEmpty`, `pickAlternatives`, `logUsage`, `getDeviceId`.
- Produces: URL `/r/{roomId}?c={checkinCode}` is the QR target. Server actions `checkInAction(formData)`, `checkOutAction`, `extendAction`, `reportEmptyAction` that read deviceId from cookie, call the lib, log usage, `revalidatePath`.

Behaviour: status block (same wording as list). If `c` matches the room's code → "door mode": if this device has an active check-in → "We're leaving" + "Extend" (+30 min, +1 h); else if not full/unavailable → "We're using this room" form: Until when chips (30 min, 1 h, 2 h, pick a time from slots), group size stepper (1..free seats), optional "Rooms you checked before this one?" 0 / 1 / 2+; if occupied/full → "This room is actually empty" (confirm tap). Without a valid `c` → view-only note "Scan the QR code on the door to check in." Occupied/full → "Try instead" list of `pickAlternatives(..., needSeats: 1)` linking to `/r/{id}` (logs `alt_tap`). Retired/unknown room → "This room is no longer listed." + link home. Errors from `ActionResult` shown inline.

- [ ] **Step 1: Failing tests** (call action internals with a test db + fixed device id): `check-in action without code is refused`, `check-in action logs usage check_in with roomsChecked`, `retired room page` (render helper returns notListed), `leaving shows only for own device`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS; manual: open `/r/<id>?c=<code>` on phone width, check in 3, list shows "3 of 5 seats taken". **Step 5:** Commit `feat: room page and QR check-in`.

### Task 7: Operator area

**Files:** Create `src/lib/auth.ts`, `src/app/operator/login/page.tsx`, `src/app/operator/page.tsx` (rooms + status table), `src/app/operator/rooms/[id]/page.tsx` (edit/new; `id = "new"`), `src/app/operator/actions.ts`, `src/app/operator/qr/page.tsx` (print sheet); Test `tests/lib/auth.test.ts`, `tests/app/operator-actions.test.ts`

**Interfaces:**
- Produces: `signOperator(secret): string`, `verifyOperator(token, secret): boolean`; middleware redirects `/operator/*` (except `/operator/login`) to login without valid `cx_op`. Actions: `loginAction`, `logoutAction`, `saveRoomAction` (name 1–60 chars, seats 1–50, floor, location note, amenities as comma list → text[]), `retireRoomAction`, `setStatusAction` (status, optional until time, reason required for unavailable), `regenerateCodeAction`.
- QR sheet: one A4-printable card per active room (or `?room=id`): room name, big QR of `${PUBLIC_BASE_URL}/r/{id}?c={code}` via `qrcode.toDataURL`, caption "Scan to see this room and check in". Env `PUBLIC_BASE_URL`.

- [ ] **Step 1: Failing tests:** `verify rejects tampered token`, `login with wrong password fails`, `saveRoom validates seats 1–50`, `setStatus unavailable requires reason`, `regenerate changes code`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS; manual: add a room, mark Pod B Unavailable "maintenance", see it on the list. **Step 5:** Commit `feat: operator area`.

### Task 8: Pilot metrics and CSV

**Files:** Modify `src/lib/metrics.ts`; Create `src/app/operator/metrics/page.tsx`, `src/app/operator/export/route.ts`; Test `tests/lib/metrics.test.ts`

**Interfaces:**
- Produces: `computeMetrics(db): Promise<{ distinctUsers: number; returningUsers: number; searchShareFew: number | null; answers: number; referrals: number }>` — distinctUsers = distinct deviceId in usage_events excluding "operator"; returningUsers = ids with events on ≥2 distinct `istDayKey`; searchShareFew = share of check-ins with roomsChecked in ('0','1') among those answered (null if 0 answers); referrals = distinct `share_arrival` device ids with a referrerId ≠ own id. `usageCsv(db): Promise<string>` header `created_at_ist,device_id,type,room_name,referrer_id,meta` plus status events appended as type `status:<kind>`.
- Page shows the five Gate 1 criteria with target vs actual (campus commitment shown as "tracked outside the app"). Export route returns `text/csv` with filename `connectx-usage-YYYY-MM-DD.csv`, operator-only.

- [ ] **Step 1: Failing tests:** `distinct and returning users across IST days` (events at 23:50 IST and 00:10 IST next day count as 2 days), `search share ignores unanswered`, `referral not counted for self-ref`, `csv escapes commas and quotes`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. **Step 5:** Commit `feat: pilot metrics and CSV export`.

### Task 9: End-to-end check and deploy notes

**Files:** Create `tests/e2e/flow.test.ts`, `README.md`

- [ ] **Step 1: Write test** `full flow`: seeded test db → `checkIn` 3 at Room 102 → `listRoomsWithStatus` shows occupied 3/5 → second group 2 → full → `operatorSet` available → available 0/5 → `computeMetrics` distinctUsers 2.
- [ ] **Step 2:** `npm test` → all PASS; `npm run build` → success.
- [ ] **Step 3:** README: local run (`npm i && npm run db:migrate && npm run db:seed && npm run dev`), env vars (`DATABASE_URL`, `OPERATOR_PASSWORD`, `SESSION_SECRET`, `PUBLIC_BASE_URL`), deploy steps (Supabase project → connection string (pooler, port 6543) → Vercel import repo → env vars → run migrate+seed once), printing QR codes.
- [ ] **Step 4:** Commit `docs: readme and e2e flow test`.
