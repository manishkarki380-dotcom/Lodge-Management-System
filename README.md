# Himalayan Hotel & Lodge: Phase 1

## Set up (about 20 minutes, all from a browser)
1. Create a Supabase project. In SQL Editor, paste and run `supabase/schema.sql`.
2. Auth > Providers: keep Email on. Auth > Users > Add user for each staff member (turn off public sign-ups in Auth settings).
   The FIRST user created becomes admin; the rest are receptionists. Change a role in Table Editor > profiles.
3. Copy `.env.example` to `.env`, fill in Project URL and anon key (Project Settings > API).
4. Push this folder to GitHub, import it in Vercel, add the same two env vars, deploy.
5. On each Android phone open the Vercel link in Chrome > menu > Install app.
6. Sign in as admin, open Rooms, add your rooms.

## Done in Phase 1
Login and roles, realtime dashboard, rooms (add/edit/maintenance), registration with document photo (private storage),
walk-ins and reservations, multi-room bookings, check-in/out, extend stay, payments, printable bill, daily/monthly accounts, CSV export, guest search.
Double booking and over-capacity are blocked inside the database.

## Scanning
On Register, take the document photo and tap "Read details from photo" (OCR). Fields fill in for staff to check; nothing saves until Confirm. Passports read best; Nepali-script cards read poorly. Needs internet on first use.

## Updating an existing database (v2)
Run `supabase/migration_v2.sql` once in the Supabase SQL Editor before using this version. New installs get it automatically from `schema.sql`.

## Next phases
OCR/QR scanning, room-transfer screen (SQL `transfer_room` already exists), PDF reports, offline queue, audit log, occupancy history.
Backups: Supabase free plan has none, so use Pro daily backups or a scheduled pg_dump.
