# (overview)

## Purpose

The `/admin` Overview. The route group keeps its loading skeleton away from the
vendor page.

## Contents

- `page.tsx`: five platform total tiles (vendors with their plan split,
  transactions, confirmed payments and volume with 7 and 30 day changes, 30 day
  refunds), a Security
  block (failed bearer sign-ins and rate-limited kits, last 24 hours) and the
  latest payments across vendors.
- `loading.tsx`: a hidden title block above five `StatTileSkeleton` tiles in the same
  grid as the page.

The page header keeps its default bottom margin: the page spaces its sections
with `space-y-*`.

## Parent

[admin](../README.md)
