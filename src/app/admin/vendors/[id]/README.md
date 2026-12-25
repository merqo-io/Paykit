# [id]

## Purpose

`/admin/vendors/[id]`: one vendor, on the shared `AdminVendorPage`.

## Contents

- `page.tsx`: key facts, why the status is "Needs attention" or "Stuck", recent
  payments, recent activity and a link to the Activity log filtered to this
  vendor. A malformed or unknown id is `notFound()`; a failed read shows the
  template's failed state; a failed stall name read only adds a notice panel.
- `vendor-panels.tsx`: the 10 latest payments (time, kit, status, amount).

There is deliberately no `loading.tsx` here: it would turn the 404 into a 200.

## Parent

[vendors](../README.md)
