# activity

## Purpose

Read-only viewer over `admin_audit`, on the shared `AdminActivityPage`.

## Contents

- `page.tsx`: parses the URL (action, Singapore-day range, page, `?vendor=`)
  and reads one page through `listAudit()` (`src/lib/admin-activity.ts`), which
  filters, orders and counts in SQL. A failed read shows the failed state; a
  page past the end offers the last page. A failed stall name read only adds a
  notice to the description.
- `loading.tsx`: the shared skeleton.

`?vendor=` matches rows where the vendor is the target or the actor, the same
query as the vendor page. A value that is not a UUID gives an empty log. Only a
vendor target with a payment config links to a vendor page; booking and
transaction ids are text under the action.

## Tab title

`page.tsx` exports `metadata.title = "Activity"`.

## Parent

[admin](../README.md)
