begin;
select no_plan();
insert into auth.users (id, instance_id, aud, role, email) values
 ('a0350000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','win-free@test.local'),
 ('a0350000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','win-paid@test.local'),
 ('a0350000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','win-lapsed@test.local'),
 ('a0350000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','win-pass-on@test.local'),
 ('a0350000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000000','authenticated','authenticated','win-pass-off@test.local');
insert into paykit.vendor_entitlements (vendor_id, tier, valid_until, event_pass_starts_at, event_pass_ends_at, issued_at) values
 ('a0350000-0000-0000-0000-000000000002','paid',null,null,null,'2026-11-01T00:00:00Z'),
 ('a0350000-0000-0000-0000-000000000003','paid',now() - interval '1 day',null,null,'2026-11-01T00:00:00Z'),
 ('a0350000-0000-0000-0000-000000000004','free',null,now() - interval '1 day',now() + interval '1 day','2026-11-01T00:00:00Z'),
 ('a0350000-0000-0000-0000-000000000005','free',null,now() - interval '3 days',now() - interval '1 day','2026-11-01T00:00:00Z');
insert into paykit.transactions (vendor_id,kit_slug,order_ref,amount_cents,status,qr_payload,created_at)
select v,'qkit',r,1000,s,'win-fixture',now() - age
from (values
 ('a0350000-0000-0000-0000-000000000001'::uuid,'free-new','confirmed','1 day'::interval),
 ('a0350000-0000-0000-0000-000000000001','free-old','confirmed','31 days'),
 ('a0350000-0000-0000-0000-000000000001','free-old-claimed','claimed','60 days'),
 ('a0350000-0000-0000-0000-000000000002','paid-new','confirmed','1 day'),
 ('a0350000-0000-0000-0000-000000000002','paid-old','confirmed','31 days'),
 ('a0350000-0000-0000-0000-000000000003','lapsed-old','confirmed','31 days'),
 ('a0350000-0000-0000-0000-000000000004','passon-old','confirmed','31 days'),
 ('a0350000-0000-0000-0000-000000000005','passoff-old','confirmed','31 days')
) t(v,r,s,age);

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a0350000-0000-0000-0000-000000000001","role":"authenticated"}',true);
select is((select count(*)::int from paykit.transactions where order_ref = 'free-old'), 0, 'free vendor cannot read a 31-day-old row');
select is((select count(*)::int from paykit.transactions where order_ref = 'free-new'), 1, 'free vendor reads a 1-day-old row');
select is((select count(*)::int from paykit.transactions where order_ref = 'free-old-claimed'), 1, 'free vendor still reads an old claimed row');
select is((select count(*)::int from paykit.transactions), 2, 'free vendor sees only the window plus claimed rows');
select is((select count(*)::int from paykit.transactions where order_ref like 'paid-%'), 0, 'free vendor cannot see another vendor');

select set_config('request.jwt.claims','{"sub":"a0350000-0000-0000-0000-000000000002","role":"authenticated"}',true);
select is((select count(*)::int from paykit.transactions), 2, 'entitled vendor reads old and new rows');
select is((select count(*)::int from paykit.transactions where order_ref like 'free-%'), 0, 'entitled vendor cannot see another vendor');

select set_config('request.jwt.claims','{"sub":"a0350000-0000-0000-0000-000000000003","role":"authenticated"}',true);
select is((select count(*)::int from paykit.transactions where order_ref = 'lapsed-old'), 0, 'lapsed paid vendor cannot read a 31-day-old row');
select set_config('request.jwt.claims','{"sub":"a0350000-0000-0000-0000-000000000004","role":"authenticated"}',true);
select is((select count(*)::int from paykit.transactions where order_ref = 'passon-old'), 1, 'active event pass vendor reads a 31-day-old row');
select set_config('request.jwt.claims','{"sub":"a0350000-0000-0000-0000-000000000005","role":"authenticated"}',true);
select is((select count(*)::int from paykit.transactions where order_ref = 'passoff-old'), 0, 'expired event pass vendor cannot read a 31-day-old row');

-- Reports read through the same RLS-bound client; the Free report window is today and yesterday.
select set_config('request.jwt.claims','{"sub":"a0350000-0000-0000-0000-000000000001","role":"authenticated"}',true);
select is((select count(*)::int from paykit.transactions where status = 'confirmed' and created_at >= now() - interval '2 days'), 1, 'free report query returns its recent confirmed rows');
select is((select count(*)::int from paykit.transactions where status = 'confirmed' and created_at < now() - interval '30 days'), 0, 'free report query cannot reach confirmed history');
select * from finish();
rollback;
