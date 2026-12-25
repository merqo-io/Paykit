-- Changing payout details needs a recent sign-in, is recorded masked and
-- append-only, and the QR image in use cannot be swapped. Run with
-- `supabase test db`.
begin;
select no_plan();

insert into auth.users (id, instance_id, aud, role, email)
values
  ('00360000-0000-0000-0000-00000000000a',
   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'payout-a@test.local'),
  ('00360000-0000-0000-0000-00000000000b',
   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'payout-b@test.local');

insert into paykit.vendor_payment_config (vendor_id, mobile, payee_name)
values ('00360000-0000-0000-0000-00000000000b', '+6598765432', 'B Cart');

-- Vendor A's claims with a sign-in `age` seconds old. Lives in pg_temp so it
-- goes with the session.
create function pg_temp.sign_in_as_a(age int, method text default 'password')
returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '00360000-0000-0000-0000-00000000000a', 'role', 'authenticated',
    'amr', json_build_array(json_build_object(
      'method', method,
      'timestamp', floor(extract(epoch from now()))::bigint - age)))::text, true);
$$;
create function pg_temp.claims_with_amr(amr jsonb)
returns void language sql as $$
  select set_config('request.jwt.claims', (jsonb_build_object(
    'sub', '00360000-0000-0000-0000-00000000000a', 'role', 'authenticated')
    || case when amr is null then '{}'::jsonb else jsonb_build_object('amr', amr) end)::text, true);
$$;

set local role authenticated;

-- First set-up works with an old sign-in.
select pg_temp.sign_in_as_a(86400);
select lives_ok(
  $$ insert into paykit.vendor_payment_config (vendor_id, uen, payee_name)
     values ('00360000-0000-0000-0000-00000000000a', '53312345A', 'A Cart') $$,
  'first set-up is accepted with a stale sign-in');
select results_eq(
  $$ select old_kind, old_hint, new_kind, new_hint from paykit.payout_change_history $$,
  $$ values (null::text, null::text, 'paynow', '345A') $$,
  'first set-up is recorded, masked, and only the vendor''s own row is visible');

select lives_ok(
  $$ update paykit.vendor_payment_config set payee_name = 'A Cart', uen = '53312345A' $$,
  'a no-op save is accepted with a stale sign-in');
select is((select count(*)::int from paykit.payout_change_history), 1,
  'a no-op save records nothing');

select throws_ok(
  $$ update paykit.vendor_payment_config set uen = '99999999Z' $$,
  'PKR01', null, 'a stale sign-in cannot change the UEN');
select throws_ok(
  $$ update paykit.vendor_payment_config set payee_name = 'Someone Else' $$,
  'PKR01', null, 'a stale sign-in cannot change the payee name');

select pg_temp.claims_with_amr(null);
select throws_ok(
  $$ update paykit.vendor_payment_config set uen = '99999999Z' $$,
  'PKR01', null, 'a missing amr is rejected');
select pg_temp.claims_with_amr('"password"'::jsonb);
select throws_ok(
  $$ update paykit.vendor_payment_config set uen = '99999999Z' $$,
  'PKR01', null, 'an amr that is not an array is rejected');
select pg_temp.claims_with_amr('["password", {"method": "password", "timestamp": "now"}]'::jsonb);
select throws_ok(
  $$ update paykit.vendor_payment_config set uen = '99999999Z' $$,
  'PKR01', null, 'malformed amr entries are rejected');
select pg_temp.sign_in_as_a(0, 'token_refresh');
select throws_ok(
  $$ update paykit.vendor_payment_config set uen = '99999999Z' $$,
  'PKR01', null, 'a token refresh is not a sign-in');
select pg_temp.sign_in_as_a(-3600);
select throws_ok(
  $$ update paykit.vendor_payment_config set uen = '99999999Z' $$,
  'PKR01', null, 'a sign-in dated in the future is rejected');

-- The newest entry counts, wherever it sits.
select pg_temp.claims_with_amr(jsonb_build_array(
  jsonb_build_object('method', 'password', 'timestamp', floor(extract(epoch from now())) - 86400),
  jsonb_build_object('method', 'totp', 'timestamp', floor(extract(epoch from now())) - 60)));
select throws_ok(
  $$ update paykit.vendor_payment_config set uen = '99999999Z' $$,
  'PKR01', null, 'an old password with a fresh totp is rejected');
select pg_temp.sign_in_as_a(0, 'something_new');
select throws_ok(
  $$ update paykit.vendor_payment_config set uen = '99999999Z' $$,
  'PKR01', null, 'an unknown method is rejected');

select pg_temp.claims_with_amr(jsonb_build_array(
  jsonb_build_object('method', 'totp', 'timestamp', floor(extract(epoch from now())) - 86400),
  jsonb_build_object('method', 'password', 'timestamp', floor(extract(epoch from now())) - 60)));
select lives_ok(
  $$ update paykit.vendor_payment_config set uen = '88888888B' $$,
  'a fresh sign-in can change payment details');

select pg_temp.sign_in_as_a(60);
select lives_ok(
  $$ update paykit.vendor_payment_config
     set kind = 'pointer', uen = null, payee_name = null, label = 'Pay here',
         url = 'https://user:pw@Pay.Example.com:8443/secret/path?token=1' $$,
  'a fresh sign-in can switch to a payment link');
select results_eq(
  $$ select old_kind, old_hint, new_kind, new_hint from paykit.payout_change_history
     where new_kind = 'pointer' $$,
  $$ values ('paynow', '888B', 'pointer', 'pay.example.com') $$,
  'a link is recorded as its host only');

select throws_ok(
  $$ delete from paykit.vendor_payment_config $$,
  '42501', null, 'a vendor cannot delete their payment details');
select throws_ok(
  $$ insert into paykit.payout_change_history (vendor_id, new_kind)
     values ('00360000-0000-0000-0000-00000000000a', 'paynow') $$,
  '42501', null, 'a vendor cannot write history');
select throws_ok(
  $$ update paykit.payout_change_history set new_hint = 'x' $$,
  '42501', null, 'a vendor cannot rewrite history');
select throws_ok(
  $$ delete from paykit.payout_change_history $$,
  '42501', null, 'a vendor cannot delete history');
select is_empty(
  $$ select 1 from paykit.payout_change_history
     where vendor_id = '00360000-0000-0000-0000-00000000000b' $$,
  'vendor A cannot read vendor B''s history');
reset role;

select ok(not has_table_privilege('service_role', 'paykit.payout_change_history', p),
  'service role has no ' || p || ' on the history')
from unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p;

-- The service role is not gated, and is recorded.
set local role service_role;
select set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
select lives_ok(
  $$ update paykit.vendor_payment_config set mobile = '+6591112222'
     where vendor_id = '00360000-0000-0000-0000-00000000000b' $$,
  'the service role changes details without a sign-in');
select results_eq(
  $$ select new_hint from paykit.payout_change_history
     where vendor_id = '00360000-0000-0000-0000-00000000000b' and old_kind is not null $$,
  $$ values ('2222') $$,
  'and the change is recorded');
reset role;

-- QR images. The permissive policies belong to other kits, which this database
-- does not have, so stand-ins are created here.
insert into storage.buckets (id, name, public)
values ('vendor-images', 'vendor-images', true) on conflict (id) do nothing;
create policy test_vendor_images_select on storage.objects
  for select to authenticated using (bucket_id = 'vendor-images');
create policy test_vendor_images_insert on storage.objects
  for insert to authenticated with check (bucket_id = 'vendor-images');
create policy test_vendor_images_update on storage.objects
  for update to authenticated using (bucket_id = 'vendor-images');

update paykit.vendor_payment_config
set url = null,
    qr_image_url = 'http://127.0.0.1:54321/storage/v1/object/public/vendor-images/00360000-0000-0000-0000-00000000000a/live.webp'
where vendor_id = '00360000-0000-0000-0000-00000000000a';
insert into paykit.transactions (vendor_id, kit_slug, order_ref, amount_cents, qr_payload)
values ('00360000-0000-0000-0000-00000000000a', 'qkit', 'PQ-1', 100,
  'http://127.0.0.1:54321/storage/v1/object/public/vendor-images/00360000-0000-0000-0000-00000000000a/sent.webp');
insert into storage.objects (bucket_id, name)
values ('vendor-images', '00360000-0000-0000-0000-00000000000a/spare.webp');
-- A has no entitlement row, so the free history window hides this checkout.
insert into paykit.transactions
  (vendor_id, kit_slug, order_ref, amount_cents, qr_payload, created_at)
values ('00360000-0000-0000-0000-00000000000a', 'qkit', 'PQ-OLD', 100,
  'http://127.0.0.1:54321/storage/v1/object/public/vendor-images/00360000-0000-0000-0000-00000000000a/old.webp',
  now() - interval '721 hours');
insert into paykit.transactions (vendor_id, kit_slug, order_ref, amount_cents, qr_payload)
values ('00360000-0000-0000-0000-00000000000b', 'qkit', 'PQ-B', 100,
  'http://127.0.0.1:54321/storage/v1/object/public/vendor-images/00360000-0000-0000-0000-00000000000b/theirs.webp');

set local role authenticated;
select pg_temp.sign_in_as_a(86400);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('vendor-images', '00360000-0000-0000-0000-00000000000a/live.webp') $$,
  '42501', null, 'the QR image in use cannot be uploaded again');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('vendor-images', '00360000-0000-0000-0000-00000000000a/sent.webp') $$,
  '42501', null, 'an image a checkout shows cannot be uploaded again');
select throws_ok(
  $$ update storage.objects set name = '00360000-0000-0000-0000-00000000000a/live.webp'
     where name = '00360000-0000-0000-0000-00000000000a/spare.webp' $$,
  '42501', null, 'another object cannot be moved onto the QR image');
select is_empty(
  $$ select 1 from paykit.transactions where order_ref = 'PQ-OLD' $$,
  'the free vendor cannot read the old checkout');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('vendor-images', '00360000-0000-0000-0000-00000000000a/old.webp') $$,
  '42501', null, 'an image a hidden old checkout shows cannot be uploaded again');
select ok(
  not paykit.is_payout_qr_object('vendor-images',
    '00360000-0000-0000-0000-00000000000b/theirs.webp'),
  'another vendor''s path is not reported as in use');
select ok(
  not has_function_privilege('anon', 'paykit.is_payout_qr_object(text, text)', 'EXECUTE'),
  'anon cannot call the QR lookup');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('vendor-images', '00360000-0000-0000-0000-00000000000a/new.webp') $$,
  'a new image uploads to a new path');
reset role;

insert into storage.objects (bucket_id, name)
values ('vendor-images', '00360000-0000-0000-0000-00000000000a/live.webp');
set local role authenticated;
with touched as (
  update storage.objects set metadata = '{}'::jsonb
  where name = '00360000-0000-0000-0000-00000000000a/live.webp' returning 1)
select is((select count(*)::int from touched), 0, 'the QR image in use cannot be overwritten');
reset role;

select lives_ok(
  $$ delete from auth.users where id = '00360000-0000-0000-0000-00000000000a' $$,
  'deleting the auth user still works');
select is_empty(
  $$ select 1 from paykit.payout_change_history
     where vendor_id = '00360000-0000-0000-0000-00000000000a' $$,
  'and takes their history with it');

select * from finish();
rollback;
