-- Retention purges. auth_failures IPs (migration 0031) are nulled after 30 days
-- and the row stays. Unbooked inquiries (0038) are deleted after 12 months.
-- Neither gives a client write access. Run with `supabase test db`.
begin;
select no_plan();

select has_function('paykit', 'purge_auth_failure_ips', 'purge function exists');
select ok(
  (select prosecdef from pg_proc where oid = 'paykit.purge_auth_failure_ips()'::regprocedure),
  'purge is security definer');
select ok(
  (select 'search_path=""' = any (proconfig)
     from pg_proc where oid = 'paykit.purge_auth_failure_ips()'::regprocedure),
  'purge pins an empty search_path');

select ok(
  not has_table_privilege('service_role', 'paykit.auth_failures', 'UPDATE'),
  'service_role has no UPDATE on auth_failures');

delete from paykit.auth_failures;
insert into paykit.auth_failures (kit_slug, reason, ip, created_at)
values
  ('kit-old', 'bad_token', '203.0.113.1', now() - interval '31 days'),
  ('kit-new', 'bad_token', '203.0.113.2', now() - interval '29 days'),
  ('kit-nulled', 'bad_token', null, now() - interval '40 days');

select is(paykit.purge_auth_failure_ips(), 1,
  'returns the number of rows changed; an already-null old row is not counted');
select is(
  (select ip from paykit.auth_failures where kit_slug = 'kit-old'), null,
  '31-day-old row has its ip nulled');
select results_eq(
  $$ select kit_slug, reason, created_at < now() - interval '30 days'
       from paykit.auth_failures where kit_slug = 'kit-old' $$,
  $$ values ('kit-old'::text, 'bad_token'::text, true) $$,
  '31-day-old row keeps kit_slug, reason and created_at');
select is(
  (select ip from paykit.auth_failures where kit_slug = 'kit-new'), '203.0.113.2',
  '29-day-old row keeps its ip');
select is(
  (select count(*)::int from paykit.auth_failures), 3, 'no rows deleted');
select is(paykit.purge_auth_failure_ips(), 0, 'a second run changes nothing');

set local role anon;
select throws_ok(
  $$ select paykit.purge_auth_failure_ips() $$, '42501', null,
  'anon cannot run the purge');
reset role;

set local role authenticated;
select throws_ok(
  $$ select paykit.purge_auth_failure_ips() $$, '42501', null,
  'authenticated cannot run the purge');
reset role;

set local role service_role;
select lives_ok(
  $$ select paykit.purge_auth_failure_ips() $$, 'service_role can run the purge');
reset role;

select has_function('paykit', 'purge_unbooked_inquiries', 'inquiry purge exists');
select ok(
  (select prosecdef from pg_proc
    where oid = 'paykit.purge_unbooked_inquiries()'::regprocedure),
  'inquiry purge is security definer');
select ok(
  (select 'search_path=""' = any (proconfig)
     from pg_proc where oid = 'paykit.purge_unbooked_inquiries()'::regprocedure),
  'inquiry purge pins an empty search_path');

insert into auth.users (id, instance_id, aud, role, email)
values ('00380000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000000', 'authenticated',
        'authenticated', 'retention-0038@example.test');

insert into paykit.bookings
  (id, vendor_id, customer_name, customer_phone, event_date,
   total_amount_cents, deposit_amount_cents, balance_amount_cents,
   balance_due_date)
values ('00380000-0000-0000-0000-0000000000b1',
        '00380000-0000-0000-0000-000000000001', 'Booked', '91234567',
        current_date, 300, 100, 200, current_date);

delete from paykit.inquiries;
insert into paykit.inquiries
  (vendor_id, customer_name, customer_phone, message, status, booking_id,
   created_at)
select '00380000-0000-0000-0000-000000000001', name, '91234567', 'Party', s,
       booking::uuid, now() - interval '12 months' + shift
from (values
  ('old-new', 'new', null, interval '-1 day'),
  ('old-contacted', 'contacted', null, interval '-1 day'),
  ('old-declined', 'declined', null, interval '-1 day'),
  ('old-converted', 'converted', null, interval '-1 day'),
  ('recent-new', 'new', null, interval '1 day'),
  ('old-booked', 'converted', '00380000-0000-0000-0000-0000000000b1',
   interval '-1 day'),
  ('old-booked-contacted', 'contacted',
   '00380000-0000-0000-0000-0000000000b1', interval '-1 day')
) as t(name, s, booking, shift);

select is(paykit.purge_unbooked_inquiries(), 4,
  'returns the number of inquiries deleted');
select results_eq(
  $$ select customer_name from paykit.inquiries order by customer_name $$,
  $$ values ('old-booked'::text), ('old-booked-contacted'::text),
            ('recent-new'::text) $$,
  'old unbooked inquiries go whatever their status; recent and linked stay');
select is(
  (select count(*)::int from paykit.bookings
    where id = '00380000-0000-0000-0000-0000000000b1'), 1,
  'the linked booking stays');
select is(paykit.purge_unbooked_inquiries(), 0,
  'a second inquiry purge deletes nothing');

set local role anon;
select throws_ok(
  $$ select paykit.purge_unbooked_inquiries() $$, '42501', null,
  'anon cannot run the inquiry purge');
reset role;

set local role authenticated;
select throws_ok(
  $$ select paykit.purge_unbooked_inquiries() $$, '42501', null,
  'authenticated cannot run the inquiry purge');
reset role;

set local role service_role;
select lives_ok(
  $$ select paykit.purge_unbooked_inquiries() $$,
  'service_role can run the inquiry purge');
reset role;

select * from finish();
rollback;
