# db-types

Hand-maintained TypeScript mirror of `supabase/migrations`, split by domain so each file stays under the size limit. Import from `@/lib/types`, which re-exports everything here.

## Contents

- `database.ts`: the `Database` interface (tables, views and RPC signatures) in one file, including the `purge_auth_failure_ips`, `purge_ops_events` and `purge_unbooked_inquiries` retention functions. `refunds` declares its foreign key to `transactions`, so a select can inner-join the payment and filter by its vendor.
- `json.ts`: the `Json` alias used by JSON columns.
- `vendor.ts`: social links, plan, verification method, payment config, prefs (including the nullable `onboarding_dismissed_at` and `qr_previewed_at`), entitlement, legal-check and payment detail change (`PayoutChange`) types.
- `payments.ts`: transaction, refund, feedback, payment audit and payment evidence types.
- `bookings.ts`: booking and inquiry types. Both carry `customer_details_removed_at`; an inquiry's phone is null only once removed.
- `admin.ts`: admin, admin audit, auth failure, ops event and proof storage deletion types.
