-- Removing a customer's details from a finished booking, and what a vendor
-- session may still write on bookings (0037). Run with `supabase test db`.
begin;
select no_plan();

insert into auth.users (id, instance_id, aud, role, email) values
  ('00370000-0000-0000-0000-00000000000a',
   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'removal-a@test.local'),
  ('00370000-0000-0000-0000-00000000000b',
   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'removal-b@test.local');

-- Vendor A is on the free plan, so the old cancelled payment (…d1) is outside
-- what A's session can read.
insert into paykit.transactions
  (id, vendor_id, kit_slug, order_ref, amount_cents, qr_payload, status, created_at)
values
  -- cancelled booking …01: a deposit with a refund and a balance, neither
  -- linked to it, so only the order_ref ties them
  ('00370000-0000-0000-0000-0000000000d1', '00370000-0000-0000-0000-00000000000a',
   'paykit', 'booking:00370000-0000-0000-0000-000000000001:deposit', 100, 'q',
   'confirmed', now() - interval '90 days'),
  ('00370000-0000-0000-0000-0000000000d2', '00370000-0000-0000-0000-00000000000a',
   'paykit', 'booking:00370000-0000-0000-0000-000000000001:balance', 200, 'q',
   'pending', now()),
  -- fully paid booking …02
  ('00370000-0000-0000-0000-0000000000d3', '00370000-0000-0000-0000-00000000000a',
   'paykit', 'booking:00370000-0000-0000-0000-000000000002:deposit', 100, 'q',
   'confirmed', now()),
  -- cancelled booking …04: claimed payment known only by its order_ref
  ('00370000-0000-0000-0000-0000000000d4', '00370000-0000-0000-0000-00000000000a',
   'paykit', 'booking:00370000-0000-0000-0000-000000000004:deposit', 100, 'q',
   'claimed', now()),
  -- active booking …05, for the payment sync
  ('00370000-0000-0000-0000-0000000000d5', '00370000-0000-0000-0000-00000000000a',
   'paykit', 'booking:00370000-0000-0000-0000-000000000005:deposit', 100, 'q',
   'claimed', now());

insert into paykit.bookings
  (id, vendor_id, customer_name, customer_phone, event_date, status,
   total_amount_cents, deposit_amount_cents, balance_amount_cents, balance_due_date,
   deposit_transaction_id)
select
  ('00370000-0000-0000-0000-00000000000' || n)::uuid,
  ('00370000-0000-0000-0000-00000000000' || v)::uuid,
  'Customer ' || n, '91234567', current_date + 30, s, 300, 100, 200, current_date + 20,
  tx::uuid
from (values
  ('1', 'a', 'cancelled', null),
  ('2', 'a', 'fully_paid', '00370000-0000-0000-0000-0000000000d3'),
  ('3', 'a', 'pending_deposit', null),
  ('4', 'a', 'cancelled', null),
  ('5', 'a', 'pending_deposit', '00370000-0000-0000-0000-0000000000d5'),
  ('6', 'b', 'cancelled', null)
) as f(n, v, s, tx);

insert into paykit.refunds (transaction_id, refunded_amount_cents, reason, created_by)
values ('00370000-0000-0000-0000-0000000000d1', 40, 'typed reason',
        '00370000-0000-0000-0000-00000000000a');

insert into paykit.inquiries
  (id, vendor_id, customer_name, customer_phone, message, status, booking_id)
values
  ('00370000-0000-0000-0000-0000000000e1', '00370000-0000-0000-0000-00000000000a',
   'Customer 1', '91234567', 'my address is here', 'converted',
   '00370000-0000-0000-0000-000000000001');

insert into paykit.payment_evidence (transaction_id, kind, storage_path, content_hash)
values
  ('00370000-0000-0000-0000-0000000000d1', 'screenshot', 'removal/d1', repeat('a', 64)),
  ('00370000-0000-0000-0000-0000000000d2', 'screenshot', 'removal/d2', repeat('b', 64)),
  ('00370000-0000-0000-0000-0000000000d4', 'screenshot', 'removal/d4', repeat('c', 64));

select throws_ok(
  $$ insert into paykit.inquiries (vendor_id, customer_name, message)
     values ('00370000-0000-0000-0000-00000000000a', 'No phone', 'm') $$,
  '23514', null, 'a new public inquiry still needs a phone');

set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
select throws_ok(
  $$ select paykit.remove_booking_customer_details('00370000-0000-0000-0000-000000000001') $$,
  '42501', null, 'anon cannot remove customer details');
select throws_ok(
  $$ select * from paykit.booking_removal_check('00370000-0000-0000-0000-000000000001') $$,
  '42501', null, 'anon cannot run the removal check');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', '00370000-0000-0000-0000-00000000000a', 'role', 'authenticated')::text, true);

select results_eq(
  $$ select claimed, unrefunded, refund_reason
     from paykit.booking_removal_check('00370000-0000-0000-0000-000000000001') $$,
  $$ values (false, true, true) $$,
  'the check sees an unlinked payment outside the free window');
select results_eq(
  $$ select claimed from paykit.booking_removal_check('00370000-0000-0000-0000-000000000004') $$,
  $$ values (true) $$,
  'the check sees a claimed payment by its order_ref');
select is_empty(
  $$ select * from paykit.booking_removal_check('00370000-0000-0000-0000-000000000006') $$,
  'the check says nothing about another vendor''s booking');

select throws_ok(
  $$ select paykit.remove_booking_customer_details('00370000-0000-0000-0000-000000000003') $$,
  'P0001', 'booking_not_finished', 'an active booking is refused');
select throws_ok(
  $$ select paykit.remove_booking_customer_details('00370000-0000-0000-0000-000000000004') $$,
  'P0001', 'payment_claimed', 'a booking with a claimed payment is refused');
select throws_ok(
  $$ select paykit.remove_booking_customer_details('00370000-0000-0000-0000-000000000006') $$,
  'P0001', 'booking_not_found', 'another vendor''s booking is refused');

select lives_ok(
  $$ select paykit.remove_booking_customer_details('00370000-0000-0000-0000-000000000001') $$,
  'the owner removes details from a cancelled booking');
select lives_ok(
  $$ select paykit.remove_booking_customer_details('00370000-0000-0000-0000-000000000002') $$,
  'the owner removes details from a fully paid booking');

-- What a session may write.
select throws_ok(
  $$ update paykit.bookings set status = 'fully_paid'
     where id = '00370000-0000-0000-0000-000000000003' $$,
  '42501', null, 'a vendor cannot raise a booking''s status');
select throws_ok(
  $$ update paykit.bookings set status = 'pending_deposit'
     where id = '00370000-0000-0000-0000-000000000004' $$,
  '42501', null, 'a vendor cannot revive a cancelled booking');
select throws_ok(
  $$ update paykit.bookings set total_amount_cents = 1
     where id = '00370000-0000-0000-0000-000000000003' $$,
  '42501', null, 'a vendor cannot change amounts');
select throws_ok(
  $$ update paykit.bookings set customer_name = 'Again'
     where id = '00370000-0000-0000-0000-000000000001' $$,
  '42501', null, 'a vendor cannot rewrite the customer name');
select throws_ok(
  $$ update paykit.bookings set customer_details_removed_at = now()
     where id = '00370000-0000-0000-0000-000000000003' $$,
  '42501', null, 'a vendor cannot set the removal time');
select lives_ok(
  $$ update paykit.bookings
     set event_date = current_date + 40, balance_due_date = current_date + 35
     where id = '00370000-0000-0000-0000-000000000003' $$,
  'a vendor can still edit dates');
select lives_ok(
  $$ update paykit.bookings set status = 'cancelled'
     where id = '00370000-0000-0000-0000-000000000003' $$,
  'a vendor can still cancel');
reset role;

select results_eq(
  $$ select customer_name, customer_phone, customer_details_removed_at is not null
     from paykit.bookings
     where id in ('00370000-0000-0000-0000-000000000001',
                  '00370000-0000-0000-0000-000000000002') $$,
  $$ values ('Removed', null::text, true), ('Removed', null::text, true) $$,
  'both bookings are cleared and stamped');
select results_eq(
  $$ select customer_name, customer_phone, message from paykit.inquiries
     where id = '00370000-0000-0000-0000-0000000000e1' $$,
  $$ values ('Removed', null::text, 'Removed') $$,
  'the linked inquiry is cleared');
select results_eq(
  $$ select storage_path from paykit.payment_evidence
     where storage_path like 'removal/%' $$,
  $$ values ('removal/d4') $$,
  'evidence of the booking''s payments is deleted, others stay');
select results_eq(
  $$ select path from paykit.proof_storage_deletions
     where path like 'removal/%' order by path $$,
  $$ values ('removal/d1'), ('removal/d2') $$,
  'the deleted files are queued');
select results_eq(
  $$ select total_amount_cents, deposit_amount_cents, balance_amount_cents, status
     from paykit.bookings where id = '00370000-0000-0000-0000-000000000001' $$,
  $$ values (300, 100, 200, 'cancelled') $$,
  'amounts and status are untouched');
select results_eq(
  $$ select amount_cents, status from paykit.transactions
     where id in ('00370000-0000-0000-0000-0000000000d1',
                  '00370000-0000-0000-0000-0000000000d2')
     order by id $$,
  $$ values (100, 'confirmed'), (200, 'pending') $$,
  'transactions are untouched');
select results_eq(
  $$ select refunded_amount_cents, reason from paykit.refunds
     where transaction_id = '00370000-0000-0000-0000-0000000000d1' $$,
  $$ values (40, 'typed reason') $$,
  'refunds are untouched');

-- A second call changes nothing, including the recorded time.
update paykit.bookings set customer_details_removed_at = '2026-01-01T00:00:00Z'
where id = '00370000-0000-0000-0000-000000000001';
set local role authenticated;
select lives_ok(
  $$ select paykit.remove_booking_customer_details('00370000-0000-0000-0000-000000000001') $$,
  'a second call is harmless');
reset role;
select is(
  (select customer_details_removed_at from paykit.bookings
   where id = '00370000-0000-0000-0000-000000000001'),
  '2026-01-01T00:00:00Z'::timestamptz, 'the second call keeps the first time');

set local role service_role;
update paykit.transactions set status = 'confirmed'
where id = '00370000-0000-0000-0000-0000000000d5';
reset role;
select is(
  (select status from paykit.bookings
   where id = '00370000-0000-0000-0000-000000000005'),
  'deposit_paid', 'a payment confirmation still syncs the booking');

select * from finish();
rollback;
