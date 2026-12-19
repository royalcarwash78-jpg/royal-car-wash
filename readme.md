# Royal Car Wash Bhilai

The public website and `admin.html` use the original Supabase `bookings`, `reviews`, and `offers` tables. No data is migrated to another service.

## Live reservations

The additive Supabase migration in `supabase/migrations/20261219143500_royal_live_slots.sql` must also be applied to the existing Supabase project; a Netlify preview deploy does not apply it. It adds a date-only availability query and a database-level unique index so two active bookings cannot reserve the same published slot. Cancelled bookings release the slot, and walk-ins remain unaffected.

If the migration reports duplicate slots, review the existing reservations in the studio before retrying; the migration does not change or delete any bookings. The site can read availability from the existing table while the migration is pending, but simultaneous bookings are only guaranteed to be blocked once the index is active.

The admin page retains its existing access mechanism. Its browser PIN is not a substitute for authenticated Supabase access and row-level security. The dashboard’s revenue figure represents paid or verified bookings scheduled for the local studio date, not the time the payment was collected.

## Photography

The hero and social preview use Unsplash image `1492144534655-ae79c964c9d7`. The location image and comparison use Pexels photos `6873079` and `3802508`; the comparison’s dusty side is a digital illustration, not a customer result.
