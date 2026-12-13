-- Free vendors read only the last 30 days (720 h, matching freeListCutoff) of
-- their own transactions; claimed rows stay visible so a stuck claim can be
-- confirmed. Entitled vendors read everything; no cache row fails closed.
drop policy transactions_select_own on paykit.transactions;
create policy transactions_select_own on paykit.transactions
  for select
  using (
    vendor_id = (select auth.uid())
    and (
      created_at >= now() - interval '720 hours'
      or status = 'claimed'
      or (select paykit.vendor_is_entitled((select auth.uid())))
    )
  );
