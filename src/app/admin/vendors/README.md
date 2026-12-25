# vendors

## Purpose

Every vendor with a payment config, and one page per vendor. Read-only.

## Contents

- `(list)/page.tsx`: the shared `AdminVendorList` over `listVendors()`: search
  by email, stall name, payee name, button label or id, a status filter, 25 a
  page, most urgent first. Adds Payee, Plan, Transactions and Joined columns.
  `(list)/loading.tsx` is its skeleton.
- `[id]/`: the vendor page. See its README.

Status rules live in `src/lib/vendor-health.ts`; the labels and badge colours
are the shared template's.

## Parent

[admin](../README.md)
