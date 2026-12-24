-- Changing where customers pay needs a recent sign-in and leaves a permanent,
-- masked record. Enforced here so a direct PostgREST or Storage call with a
-- vendor's open session cannot get round the dashboard (OWASP ASVS 7.5.1).

-- Delete then insert would get round the update guard. The app never deletes.
revoke delete on paykit.vendor_payment_config from authenticated;

-- True when the newest primary sign-in in the JWT's `amr` claim is at most 15
-- minutes old. An allowlist, so second factors (a stolen session can enrol its
-- own TOTP factor), token refreshes and unknown methods never count. Anything
-- missing or malformed, or dated more than a minute ahead, is not recent.
create function paykit.has_recent_sign_in()
returns boolean language plpgsql stable set search_path = '' as $$
declare
  v_amr    jsonb := auth.jwt() -> 'amr';
  v_newest numeric;
  v_now    numeric := extract(epoch from pg_catalog.now());
begin
  if v_amr is null or pg_catalog.jsonb_typeof(v_amr) <> 'array' then
    return false;
  end if;
  select pg_catalog.max((entry ->> 'timestamp')::numeric) into v_newest
    from pg_catalog.jsonb_array_elements(v_amr) as entry
    where pg_catalog.jsonb_typeof(entry) = 'object'
      and pg_catalog.jsonb_typeof(entry -> 'timestamp') = 'number'
      and entry ->> 'method' in
        ('password', 'oauth', 'otp', 'magiclink', 'recovery', 'sso/saml');
  return coalesce(v_newest between v_now - 900 and v_now + 60, false);
end;
$$;
revoke execute on function paykit.has_recent_sign_in() from public;
grant execute on function paykit.has_recent_sign_in() to authenticated, service_role;

-- Security invoker on purpose: `current_user` must stay the caller's role.
-- The service role is not gated; its changes are still recorded below.
create function paykit.guard_payout_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated'
     and (new.kind, new.uen, new.mobile, new.payee_name, new.label, new.url, new.qr_image_url)
       is distinct from
         (old.kind, old.uen, old.mobile, old.payee_name, old.label, old.url, old.qr_image_url)
     and not paykit.has_recent_sign_in() then
    raise exception 'recent sign-in required to change payment details'
      using errcode = 'PKR01';
  end if;
  return new;
end;
$$;

create trigger vendor_payment_config_guard_payout_change
before update on paykit.vendor_payment_config
for each row execute function paykit.guard_payout_change();

-- Append-only, like admin_audit: no role may insert, update or delete; only
-- the security-definer trigger writes. Rows go with the auth user, as the
-- vendor's other rows do.
create table paykit.payout_change_history (
  id         uuid primary key default gen_random_uuid(),
  vendor_id  uuid not null references auth.users(id) on delete cascade,
  changed_at timestamptz not null default now(),
  -- old_* are null for the first set-up.
  old_kind   text check (old_kind in ('paynow', 'pointer')),
  old_hint   text,
  new_kind   text not null check (new_kind in ('paynow', 'pointer')),
  -- PayNow: last 4 characters. Payment link: host. QR image: null.
  new_hint   text
);
create index payout_change_history_vendor_idx
  on paykit.payout_change_history (vendor_id, changed_at desc);

alter table paykit.payout_change_history enable row level security;
create policy payout_change_history_select_own on paykit.payout_change_history
  for select using (vendor_id = (select auth.uid()));

revoke all on paykit.payout_change_history from public, anon, authenticated, service_role;
grant select on paykit.payout_change_history to authenticated, service_role;

-- Never the full number, UEN or link. A backslash ends the host because
-- browsers read it as a slash.
create function paykit.payout_hint(p_kind text, p_uen text, p_mobile text, p_url text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_kind = 'paynow' then
      case
        when pg_catalog.length(coalesce(p_uen, p_mobile)) > 4
          then pg_catalog.right(coalesce(p_uen, p_mobile), 4)
        else '****'
      end
    when p_url is not null then
      coalesce(
        pg_catalog.left(pg_catalog.lower(
          substring(p_url from '^[a-zA-Z][a-zA-Z0-9+.-]*://(?:[^/?#\\]*@)?([^/?#:@\\]+)')
        ), 253),
        'unknown'
      )
  end;
$$;
revoke execute on function paykit.payout_hint(text, text, text, text) from public;

create function paykit.record_payout_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_old_kind text;
  v_old_hint text;
begin
  if tg_op = 'UPDATE' then
    if (new.kind, new.uen, new.mobile, new.payee_name, new.label, new.url, new.qr_image_url)
         is not distinct from
       (old.kind, old.uen, old.mobile, old.payee_name, old.label, old.url, old.qr_image_url) then
      return null;
    end if;
    v_old_kind := old.kind;
    v_old_hint := paykit.payout_hint(old.kind, old.uen, old.mobile, old.url);
  end if;
  insert into paykit.payout_change_history (vendor_id, old_kind, old_hint, new_kind, new_hint)
  values (
    new.vendor_id, v_old_kind, v_old_hint, new.kind,
    paykit.payout_hint(new.kind, new.uen, new.mobile, new.url)
  );
  return null;
end;
$$;
revoke execute on function paykit.record_payout_change() from public;

create trigger vendor_payment_config_record_payout_change
after insert or update on paykit.vendor_payment_config
for each row execute function paykit.record_payout_change();

-- The QR image's bytes can be swapped without touching the row: the shared
-- buckets let a vendor overwrite, or delete and re-upload, in their own folder.
-- A path the caller's payment details or checkouts point at is therefore
-- write-once. Restrictive policies only narrow the permissive ones other kits
-- own, and leave every other object and every delete alone. Checkouts count
-- because an unpaid one still shows the image it was created with.
-- Security definer so checkouts hidden by the free history window (0035) still
-- count; the auth.uid() filters are then the only thing scoping it to the caller.
create function paykit.is_payout_qr_object(p_bucket text, p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_bucket in ('vendor-images', 'booth-images') and exists (
    select 1
    from (
      select c.qr_image_url as address from paykit.vendor_payment_config c
        where c.vendor_id = (select auth.uid())
      union all
      select t.qr_payload from paykit.transactions t
        where t.vendor_id = (select auth.uid())
    ) used
    where pg_catalog.right(
      pg_catalog.split_part(used.address, '?', 1),
      pg_catalog.length('/storage/v1/object/public/' || p_bucket || '/' || p_name)
    ) = '/storage/v1/object/public/' || p_bucket || '/' || p_name
  );
$$;
revoke execute on function paykit.is_payout_qr_object(text, text) from public;
grant execute on function paykit.is_payout_qr_object(text, text) to authenticated, service_role;

create policy paykit_qr_object_no_reupload on storage.objects
  as restrictive for insert to authenticated
  with check (not paykit.is_payout_qr_object(bucket_id, name));

create policy paykit_qr_object_no_overwrite on storage.objects
  as restrictive for update to authenticated
  using (not paykit.is_payout_qr_object(bucket_id, name))
  with check (not paykit.is_payout_qr_object(bucket_id, name));
