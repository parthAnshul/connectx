# ConnectX MVP design (copy)

Source of truth: https://claude.ai/artifact/PuQckxkkJ2Ef6pCSVuQ4wd (approved by Aditya, 2026-12-14). This is a markdown copy for the repo.

## Intent
Test whether live room visibility saves students time, before building booking. One pilot campus (Altera assumed), a handful of meeting rooms, 2 weeks. Output: usage evidence against Gate 1 success criteria.

## Goals
- Show every pilot room's status (Available, Occupied, Unavailable) and how many of its seats are taken, with how fresh it is.
- Show when an occupied room is expected to free up.
- Show what is free at a chosen time in the next few hours.
- Suggest alternative rooms when the one a student wants is taken.
- Students check in/out by scanning a door QR code; an operator can correct any room.
- Log enough usage to measure the Gate 1 success criteria.

## Non-goals
Booking/reservations/approvals; sensors; analytics dashboards (simple metrics + CSV only); enforcement/priority/time limits; integrations; recreation, multi-site, notifications; student accounts or sign-up.

## Anti-goals
Status wrong without saying so (stale must look stale). Any friction before the room list (no install, no login). A check-in slow enough that students skip it.

## Users
Students (no login) and an admin, called the operator (one shared password), who adds rooms, seats and amenities.

### Student: room list (home)
```
ConnectX · Altera campus          [ Now ▾ ]
------------------------------------------------
Room 101 · 6 seats · 1st floor
  ● Available · 0 of 6 seats taken   updated 3 min ago
Room 102 · 5 seats · 1st floor
  ● Occupied · 3 of 5 seats taken · free at 4:30 PM
                                     checked in 12 min ago
Pod A · 2 seats · 2nd floor
  ● Full · 2 of 2 seats taken · free at 5:00 PM
Pod B · 2 seats · 2nd floor
  ● Unavailable (maintenance)        set by operator
Room 201 · 8 seats · 2nd floor
  ● Status unknown                   last update 2 h ago
```
Time picker: Now, or a time in the next 4 h (30-min steps, inside campus hours); future marked "expected". Filters: minimum seats, floor.

### Student: room page (from door QR)
Shows status and seat count. Check-in buttons appear only when opened by scanning that door's QR (link carries a per-room code); from the list it is view-only.
1. "We're using this room": Until when? (chips 30 min, 1 h, 2 h, or a time) and number of people → Occupied with free-at.
2. "We're leaving" (shown while that device has an active check-in) ends it.
If full or occupied: alternatives (rooms with enough free seats, nearest first).

### Operator page (password)
Add/edit/retire rooms (name, seats, floor/location note, amenities). Set any room's status by hand, including Unavailable with reason and optional until-time. Print QR sheet per room; regenerate a room's code. Metrics + CSV of usage events.

## Rules
Status precedence:
1. Unavailable if operator set it and until-time (if any) not passed.
2. Occupied if a check-in or operator "occupied" setting is active; free at = latest end time. "Full" once seats taken reach the room's seats.
3. Available otherwise, labelled by freshness.

Seat count: sum of group sizes of active check-ins, capped at seats. Operator "occupied" with no group size = all seats. Several groups can check in until full.
No booking step: viewing never changes status.

Freshness: ≤30 min shown as is; 30 min–2 h "may be out of date"; >2 h with no event "Status unknown". Thresholds in config.

Check-in: end time required, 15 min–3 h ahead. Group size required, 1 to seats still free. Extend or end early from the same page. End time passes with no check-out → "Probably free since 4:30 PM" until the next event. Anyone at the door can tap "This room is actually empty" → ends all active check-ins, logged. No login; check-in needs the door QR code; anonymous device id cookie identifies own check-in; every event records device id.

Near-term view: now to 4 h, 30-min steps, inside campus hours. Room busy at T only if an active check-in or operator setting covers T. Labelled "expected".

Alternatives: on occupied/full room page and when a filter matches nothing: rooms with ≥ group's free seats at chosen time, same floor first, then fewest spare seats. Up to 3.

Refresh: list every 30 s. Times in Asia/Kolkata.

## Metrics
Anonymous id cookie. Log page views, time-picker/filter changes, room page opens, check-ins, check-outs, extensions, actually-empty reports, alternative taps, share-link arrivals.
| Criterion | Measure |
|---|---|
| 10+ distinct students | distinct ids with ≥1 visit |
| 5+ back on 2+ days | ids active on 2+ calendar days (IST) |
| 70% searches end without checking several rooms | optional check-in question "Rooms you checked before this one?" (0/1/2+); share answering 0 or 1 |
| 3+ referrals | Share link carries sharer id; count new ids arriving through one |
Operator page shows these numbers + CSV download.

## Technical
Next.js (TypeScript) on Vercel; Postgres on Supabase used as plain DB; polling 30 s; operator password from env var, signed cookie; QR generated in app; unit tests for status/freshness/alternatives, a few end-to-end checks of check-in and override.
Data: rooms(name, seats, floor, location note, amenities, check-in code, active), status_events(room, kind, status set, start, end, group size, rooms-checked answer, device id, timestamp; current status always derived), usage_events(device id, type, room?, referrer?, timestamp), settings(campus name, hours, freshness thresholds).

## Builder calls
Campus hours 8 AM–11 PM. Thresholds 30 min / 2 h; check-in 15 min–3 h; window 4 h. Up to 3 alternatives. English only, plain look.
