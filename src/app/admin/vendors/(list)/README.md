# (list)

## Purpose

`/admin/vendors`. The route group keeps its loading skeleton away from the
vendor page.

## Contents

- `page.tsx`: the shared `AdminVendorList` over `listVendors()`: search by
  email, stall name, payee name, button label or id, a status filter, 25 a page,
  most urgent first, with Payee, Plan, Transactions, Confirmed (30 days),
  Refunds (30 days), Last confirmed payment and Joined columns. When stall
  names cannot be read the description says so.
- `loading.tsx`: the shared list skeleton.

## Parent

[vendors](../README.md)
