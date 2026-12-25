-- Lets a vendor remove a customer's details from a finished booking (PDPA
-- consent withdrawal), and narrows what a vendor session may write on
-- bookings to what the app does.

alter table paykit.bookings
  add column customer_details_removed_at timestamptz;

alter table paykit.inquiries
  add column customer_details_removed_at timestamptz;

-- A public inquiry still needs a phone; only a removed one may lack it. The
-- regex check from 0025 passes on null, and the message stays not null.
alter table paykit.inquiries
  alter column customer_phone drop not null,
  add constraint inquiries_phone_unless_removed
    check (customer_phone is not null or customer_details_removed_at is not null);

-- Amounts and the customer's name and phone are fixed once a booking exists,
-- so a session may only cancel and move dates.
revoke update on paykit.bookings from authenticated;
grant update (status, event_date, balance_due_date)
  on paykit.bookings to authenticated;

-- A column grant cannot limit values. Only the session's own writes are
-- checked: security definer functions and the service role run as other roles.
create function paykit.guard_vendor_booking_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated'
    and new.status is distinct from old.status
    and new.status <> 'cancelled'
  then
    raise exception 'a booking status can only be changed to cancelled'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger bookings_guard_vendor_status
before update of status on paykit.bookings
for each row execute function paykit.guard_vendor_booking_status();

-- Every payment of a booking. The order_ref match catches one that was created
-- but never linked to the booking. Callers must have checked who owns the booking.
create function paykit.booking_payments(p_booking paykit.bookings)
returns setof paykit.transactions
language sql
stable
set search_path = ''
as $$
  select t.*
  from paykit.transactions t
  where t.vendor_id = p_booking.vendor_id
    and (
      t.id = p_booking.deposit_transaction_id
      or t.id = p_booking.balance_transaction_id
      or (
        t.kit_slug = 'paykit'
        and t.order_ref in (
          'booking:' || p_booking.id || ':deposit',
          'booking:' || p_booking.id || ':balance'
        )
      )
    );
$$;

revoke execute on function paykit.booking_payments(paykit.bookings)
  from public, anon, authenticated;

-- What the vendor must be told before removing details. Security definer
-- because the free plan's 30-day window hides older payments and their
-- refunds from the session, which would silently drop the warnings.
create function paykit.booking_removal_check(p_booking_id uuid)
returns table (claimed boolean, unrefunded boolean, refund_reason boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    exists (
      select 1 from paykit.booking_payments(b) t where t.status = 'claimed'
    ),
    exists (
      select 1 from paykit.booking_payments(b) t
      where t.status = 'confirmed'
        and t.amount_cents > (
          select coalesce(sum(r.refunded_amount_cents), 0)
          from paykit.refunds r where r.transaction_id = t.id
        )
    ),
    exists (
      select 1 from paykit.booking_payments(b) t
      join paykit.refunds r on r.transaction_id = t.id
      where btrim(r.reason) <> ''
    )
  from paykit.bookings b
  where b.id = p_booking_id and b.vendor_id = (select auth.uid());
$$;

revoke execute on function paykit.booking_removal_check(uuid) from public, anon;
grant execute on function paykit.booking_removal_check(uuid) to authenticated;

create function paykit.remove_booking_customer_details(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b paykit.bookings%rowtype;
begin
  select * into b from paykit.bookings
  where id = p_booking_id and vendor_id = (select auth.uid());
  if not found then
    raise exception 'booking_not_found';
  end if;

  -- Payments before the booking: a confirmation locks them in that order
  -- through sync_booking_status().
  perform 1 from paykit.transactions
  where id in (select t.id from paykit.booking_payments(b) t)
  order by id
  for update;

  select * into b from paykit.bookings where id = p_booking_id for update;
  if b.customer_details_removed_at is not null then
    return;
  end if;
  if b.status not in ('cancelled', 'fully_paid') then
    raise exception 'booking_not_finished';
  end if;
  if exists (
    select 1 from paykit.booking_payments(b) t where t.status = 'claimed'
  ) then
    raise exception 'payment_claimed';
  end if;

  update paykit.bookings
  set customer_name = 'Removed',
      customer_phone = null,
      customer_details_removed_at = now()
  where id = b.id;

  update paykit.inquiries
  set customer_name = 'Removed',
      customer_phone = null,
      message = 'Removed',
      customer_details_removed_at = now()
  where booking_id = b.id and vendor_id = b.vendor_id;

  -- Deleting the row queues the screenshot file for deletion (0032).
  delete from paykit.payment_evidence
  where transaction_id in (select t.id from paykit.booking_payments(b) t);
end;
$$;

revoke execute on function paykit.remove_booking_customer_details(uuid)
  from public, anon;
grant execute on function paykit.remove_booking_customer_details(uuid)
  to authenticated;
