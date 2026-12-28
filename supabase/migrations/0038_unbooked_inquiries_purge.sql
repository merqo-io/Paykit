-- An inquiry that never became a booking holds a customer's name, phone and
-- message with nothing left to keep them for, so it is deleted 12 months after
-- it was sent, whatever its status.
--
-- "Unbooked" means booking_id is null. Linking a booking to its inquiry is best
-- effort, so an inquiry whose link failed, or whose booking was typed in by
-- hand, is deleted too. The booking keeps the customer's details; only the
-- inquiry copy and its terms acknowledgment go.
create or replace function paykit.purge_unbooked_inquiries()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  delete from paykit.inquiries
   where booking_id is null
     and created_at < now() - interval '12 months';
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke execute on function paykit.purge_unbooked_inquiries() from public, anon, authenticated;
grant execute on function paykit.purge_unbooked_inquiries() to service_role;

-- Daily through pg_cron, best effort: where pg_cron is unavailable the
-- migration still applies and a NOTICE says so. Re-running replaces the job.
-- Check with: select jobname, schedule from cron.job;
do $do$
begin
  if not exists (
    select 1 from pg_available_extensions where name = 'pg_cron'
  ) then
    raise notice 'pg_cron is not available: paykit.purge_unbooked_inquiries() is not scheduled';
    return;
  end if;

  create extension if not exists pg_cron;
  perform cron.schedule(
    'paykit-unbooked-inquiries-purge',
    '29 3 * * *',
    'select paykit.purge_unbooked_inquiries()'
  );
  raise notice 'paykit.purge_unbooked_inquiries() scheduled daily';
exception when others then
  raise notice 'paykit.purge_unbooked_inquiries() was not scheduled: %', sqlerrm;
end
$do$;
