-- Himalayan Hotel & Lodge: run this whole file once in Supabase > SQL Editor.
create extension if not exists btree_gist;

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text,
  role text not null default 'receptionist' check (role in ('admin','receptionist'))
);
-- First person to sign up becomes admin; everyone after is a receptionist.
create function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into profiles(id, full_name, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)),
          case when exists(select 1 from profiles) then 'receptionist' else 'admin' end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

create function is_staff() returns boolean language sql security definer stable set search_path=public as
$$ select exists(select 1 from profiles where id = auth.uid()) $$;
create function is_admin() returns boolean language sql security definer stable set search_path=public as
$$ select exists(select 1 from profiles where id = auth.uid() and role='admin') $$;
create function npt(ts timestamptz) returns date language sql immutable as
$$ select (ts at time zone 'Asia/Kathmandu')::date $$;

create table rooms (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  category text not null default 'Standard',
  max_occupancy int not null default 2 check (max_occupancy > 0),
  rate numeric(10,2) not null default 0 check (rate >= 0),
  under_maintenance boolean not null default false
);

create table guests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  doc_type text check (doc_type in ('Citizenship','Driving License','NID','Passport','Other')),
  doc_number text,
  doc_photo_path text,
  address text,
  phone text,
  nationality text,
  created_at timestamptz not null default now()
);
create unique index guests_doc_unique on guests(doc_type, doc_number) where doc_number is not null;

create sequence reg_seq;
create table bookings (
  id uuid primary key default gen_random_uuid(),
  reg_no text not null unique default ('HHL-' || to_char(now() at time zone 'Asia/Kathmandu','YYMM') || '-' || lpad(nextval('reg_seq')::text,4,'0')),
  guest_id uuid not null references guests,
  status text not null default 'checked_in' check (status in ('reserved','checked_in','checked_out','cancelled')),
  adults int not null default 1 check (adults >= 1),
  children int not null default 0 check (children >= 0),
  destination text,
  occupancy_type text,
  check_in_at timestamptz not null default now(),
  expected_checkout timestamptz not null,
  checked_out_at timestamptz,
  estimated_bill numeric(12,2) not null default 0,
  final_bill numeric(12,2),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  check (expected_checkout > check_in_at)
);

-- The exclusion constraint is what makes double booking impossible, even with 3 phones tapping at once.
create table booking_rooms (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings on delete cascade,
  room_id uuid not null references rooms,
  rate numeric(10,2) not null,
  during tstzrange not null,
  active boolean not null default true,
  exclude using gist (room_id with =, during with &&) where (active)
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings on delete cascade,
  amount numeric(12,2) not null check (amount <> 0),
  kind text not null default 'payment' check (kind in ('advance','payment','refund')),
  note text,
  paid_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create view room_status with (security_invoker=true) as
select r.*,
  case
    when r.under_maintenance then 'maintenance'
    when exists (select 1 from booking_rooms br join bookings b on b.id=br.booking_id
                 where br.room_id=r.id and br.active and b.status='checked_in') then 'occupied'
    when exists (select 1 from booking_rooms br join bookings b on b.id=br.booking_id
                 where br.room_id=r.id and br.active and b.status='reserved'
                   and lower(br.during) < ((date_trunc('day', now() at time zone 'Asia/Kathmandu') + interval '1 day') at time zone 'Asia/Kathmandu')) then 'reserved'
    else 'available'
  end as status
from rooms r;

create view booking_balances with (security_invoker=true) as
select b.id as booking_id,
  case when b.status='checked_out' then coalesce(b.final_bill,0) else b.estimated_bill end as bill,
  coalesce((select sum(amount) from payments p where p.booking_id=b.id),0) as paid
from bookings b where b.status in ('checked_in','checked_out');

-- ===== Row Level Security: signed-in staff only; only admins delete =====
do $$ declare t text; begin
  foreach t in array array['profiles','rooms','guests','bookings','booking_rooms','payments'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy staff_read on %I for select to authenticated using (is_staff())', t);
    if t not in ('profiles') then
      execute format('create policy staff_insert on %I for insert to authenticated with check (is_staff())', t);
      execute format('create policy staff_update on %I for update to authenticated using (is_staff()) with check (is_staff())', t);
      execute format('create policy admin_delete on %I for delete to authenticated using (is_admin())', t);
    end if;
  end loop;
end $$;
create policy admin_profiles_update on profiles for update to authenticated using (is_admin());
-- Rooms can only be added or edited by admin or receptionist; to restrict room editing to admins, replace staff_insert/staff_update on rooms with is_admin().

-- ===== Business logic (each runs as one transaction) =====
create function create_booking(
  p_guest jsonb, p_room_ids uuid[], p_adults int, p_children int, p_destination text,
  p_occupancy text, p_arrival timestamptz, p_expected timestamptz, p_status text,
  p_advance numeric, p_estimated numeric
) returns bookings language plpgsql as $$
declare g guests; b bookings; cap int; rid uuid;
begin
  if not is_staff() then raise exception 'Not allowed'; end if;
  if p_status not in ('reserved','checked_in') then raise exception 'Bad status'; end if;
  select coalesce(sum(max_occupancy),0) into cap from rooms where id = any(p_room_ids) and not under_maintenance;
  if (select count(*) from rooms where id = any(p_room_ids) and not under_maintenance) <> cardinality(p_room_ids) then
    raise exception 'A selected room is under maintenance';
  end if;
  if p_adults + p_children > cap then
    raise exception 'Too many people for the selected rooms (capacity %)', cap;
  end if;

  select * into g from guests
   where nullif(p_guest->>'doc_number','') is not null
     and doc_type = p_guest->>'doc_type' and doc_number = p_guest->>'doc_number';
  if found then
    update guests set full_name=p_guest->>'full_name', address=p_guest->>'address', phone=p_guest->>'phone',
      nationality=p_guest->>'nationality', doc_photo_path=coalesce(p_guest->>'doc_photo_path', doc_photo_path)
      where id=g.id returning * into g;
  else
    insert into guests(full_name,doc_type,doc_number,doc_photo_path,address,phone,nationality)
    values (p_guest->>'full_name', p_guest->>'doc_type', nullif(p_guest->>'doc_number',''),
            p_guest->>'doc_photo_path', p_guest->>'address', p_guest->>'phone', p_guest->>'nationality')
    returning * into g;
  end if;

  insert into bookings(guest_id,status,adults,children,destination,occupancy_type,check_in_at,expected_checkout,estimated_bill)
  values (g.id,p_status,p_adults,p_children,p_destination,p_occupancy,p_arrival,p_expected,p_estimated)
  returning * into b;

  foreach rid in array p_room_ids loop
    insert into booking_rooms(booking_id,room_id,rate,during)
    select b.id, r.id, r.rate, tstzrange(p_arrival,p_expected) from rooms r where r.id=rid;
  end loop;

  if coalesce(p_advance,0) > 0 then
    insert into payments(booking_id,amount,kind,note) values (b.id,p_advance,'advance','Advance at registration');
  end if;
  return b;
exception when exclusion_violation then
  raise exception 'One of the rooms is already booked for those dates';
end $$;

create function check_in(p_booking uuid) returns void language plpgsql as $$
begin
  update bookings set status='checked_in', check_in_at=now() where id=p_booking and status='reserved';
  if not found then raise exception 'Booking is not a pending reservation'; end if;
  update booking_rooms set during = tstzrange(now(), upper(during)) where booking_id=p_booking and active;
exception when exclusion_violation then
  raise exception 'A room is still occupied by another guest';
end $$;

create function check_out(p_booking uuid, p_final_bill numeric, p_payment numeric default 0) returns void language plpgsql as $$
begin
  update bookings set status='checked_out', checked_out_at=now(), final_bill=p_final_bill where id=p_booking and status='checked_in';
  if not found then raise exception 'Guest is not checked in'; end if;
  update booking_rooms set during = tstzrange(lower(during), greatest(now(), lower(during) + interval '1 second')) where booking_id=p_booking and active;
  if coalesce(p_payment,0) > 0 then
    insert into payments(booking_id,amount,kind,note) values (p_booking,p_payment,'payment','Paid at checkout');
  end if;
end $$;

create function extend_stay(p_booking uuid, p_expected timestamptz) returns void language plpgsql as $$
begin
  update bookings set expected_checkout=p_expected where id=p_booking and status in ('reserved','checked_in') and p_expected > check_in_at;
  update booking_rooms set during = tstzrange(lower(during), p_expected) where booking_id=p_booking and active;
exception when exclusion_violation then
  raise exception 'A room is booked by someone else after the current checkout';
end $$;

create function transfer_room(p_booking uuid, p_from uuid, p_to uuid) returns void language plpgsql as $$
declare old booking_rooms; new_rate numeric;
begin
  select * into old from booking_rooms where booking_id=p_booking and room_id=p_from and active;
  if not found then raise exception 'Room not part of this booking'; end if;
  if (select under_maintenance from rooms where id=p_to) then raise exception 'Target room is under maintenance'; end if;
  select rate into new_rate from rooms where id=p_to;
  update booking_rooms set during = tstzrange(lower(during), greatest(now(), lower(during) + interval '1 second')), active=false where id=old.id;
  insert into booking_rooms(booking_id,room_id,rate,during) values (p_booking,p_to,new_rate,tstzrange(now(), upper(old.during)));
exception when exclusion_violation then
  raise exception 'Target room is not free for the rest of the stay';
end $$;

create function accounts_summary(p_from date, p_to date) returns json language sql stable as $$
  select json_build_object(
    'advance', coalesce((select sum(amount) from payments where kind='advance' and npt(paid_at) between p_from and p_to),0),
    'bills', coalesce((select sum(final_bill) from bookings where status='checked_out' and npt(checked_out_at) between p_from and p_to),0),
    'revenue', coalesce((select sum(amount) from payments where npt(paid_at) between p_from and p_to),0)
  ) $$;

create function dashboard_stats(p_day date) returns json language sql stable as $$
  select json_build_object(
    'total_rooms', (select count(*) from rooms),
    'available', (select count(*) from room_status where status='available'),
    'occupied', (select count(*) from room_status where status='occupied'),
    'reserved', (select count(*) from room_status where status='reserved'),
    'maintenance', (select count(*) from room_status where status='maintenance'),
    'guests_staying', coalesce((select sum(adults+children) from bookings where status='checked_in'),0),
    'checkins_today', (select count(*) from bookings where status in ('checked_in','checked_out') and npt(check_in_at)=p_day),
    'checkouts_today', (select count(*) from bookings where status='checked_out' and npt(checked_out_at)=p_day),
    'outstanding', coalesce((select sum(greatest(bill-paid,0)) from booking_balances),0),
    'accounts', accounts_summary(p_day,p_day)
  ) $$;

-- ===== Realtime + private document storage =====
alter publication supabase_realtime add table rooms, guests, bookings, booking_rooms, payments;
insert into storage.buckets(id,name,public) values ('documents','documents',false) on conflict do nothing;
create policy docs_staff on storage.objects for all to authenticated
  using (bucket_id='documents' and is_staff()) with check (bucket_id='documents' and is_staff());

-- ===== v2 changes (same as migration_v2.sql; new installs get them here) =====
-- v2: soft room capacity, reusable item catalog, per-booking bill items.
-- Safe to run once on your existing database (Supabase > SQL Editor).

-- 1. create_booking without the hard guest limit (max_occupancy is now only a guideline)
create or replace function create_booking(
  p_guest jsonb, p_room_ids uuid[], p_adults int, p_children int, p_destination text,
  p_occupancy text, p_arrival timestamptz, p_expected timestamptz, p_status text,
  p_advance numeric, p_estimated numeric
) returns bookings language plpgsql as $$
declare g guests; b bookings; rid uuid;
begin
  if not is_staff() then raise exception 'Not allowed'; end if;
  if p_status not in ('reserved','checked_in') then raise exception 'Bad status'; end if;
  if (select count(*) from rooms where id = any(p_room_ids) and not under_maintenance) <> cardinality(p_room_ids) then
    raise exception 'A selected room is under maintenance';
  end if;

  select * into g from guests
   where nullif(p_guest->>'doc_number','') is not null
     and doc_type = p_guest->>'doc_type' and doc_number = p_guest->>'doc_number';
  if found then
    update guests set full_name=p_guest->>'full_name', address=p_guest->>'address', phone=p_guest->>'phone',
      nationality=p_guest->>'nationality', doc_photo_path=coalesce(p_guest->>'doc_photo_path', doc_photo_path)
      where id=g.id returning * into g;
  else
    insert into guests(full_name,doc_type,doc_number,doc_photo_path,address,phone,nationality)
    values (p_guest->>'full_name', p_guest->>'doc_type', nullif(p_guest->>'doc_number',''),
            p_guest->>'doc_photo_path', p_guest->>'address', p_guest->>'phone', p_guest->>'nationality')
    returning * into g;
  end if;

  insert into bookings(guest_id,status,adults,children,destination,occupancy_type,check_in_at,expected_checkout,estimated_bill)
  values (g.id,p_status,p_adults,p_children,p_destination,p_occupancy,p_arrival,p_expected,p_estimated)
  returning * into b;

  foreach rid in array p_room_ids loop
    insert into booking_rooms(booking_id,room_id,rate,during)
    select b.id, r.id, r.rate, tstzrange(p_arrival,p_expected) from rooms r where r.id=rid;
  end loop;

  if coalesce(p_advance,0) > 0 then
    insert into payments(booking_id,amount,kind,note) values (b.id,p_advance,'advance','Advance at registration');
  end if;
  return b;
exception when exclusion_violation then
  raise exception 'One of the rooms is already booked for those dates';
end $$;

-- 2. Item catalog: name and a starting price, stored once. Prices are never locked.
create table if not exists bill_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  default_price numeric(10,2) not null default 0 check (default_price >= 0),
  created_at timestamptz not null default now()
);
create unique index if not exists bill_items_name_unique on bill_items (lower(name));

-- 3. Charges on a booking. Each line keeps its own snapshot of name and price,
--    so changing the catalog or another booking's price never alters an earlier bill.
create table if not exists booking_items (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings on delete cascade,
  item_id uuid references bill_items on delete set null,
  item_name text not null,
  unit_price numeric(10,2) not null check (unit_price >= 0),
  quantity int not null default 1 check (quantity > 0),
  guest_label text,
  added_at timestamptz not null default now(),
  added_by uuid default auth.uid()
);
create index if not exists booking_items_booking_idx on booking_items (booking_id);

-- 4. Security: signed-in staff only. Booking lines can only change while the stay is open.
alter table bill_items enable row level security;
alter table booking_items enable row level security;
drop policy if exists staff_read on bill_items;   drop policy if exists staff_insert on bill_items;
drop policy if exists staff_update on bill_items; drop policy if exists admin_delete on bill_items;
create policy staff_read   on bill_items for select to authenticated using (is_staff());
create policy staff_insert on bill_items for insert to authenticated with check (is_staff());
create policy staff_update on bill_items for update to authenticated using (is_staff()) with check (is_staff());
create policy admin_delete on bill_items for delete to authenticated using (is_admin());

drop policy if exists staff_read on booking_items;   drop policy if exists staff_insert on booking_items;
drop policy if exists staff_update on booking_items; drop policy if exists staff_delete on booking_items;
create policy staff_read on booking_items for select to authenticated using (is_staff());
create policy staff_insert on booking_items for insert to authenticated
  with check (is_staff() and exists (select 1 from bookings b where b.id = booking_id and b.status in ('reserved','checked_in')));
create policy staff_update on booking_items for update to authenticated
  using (is_staff() and exists (select 1 from bookings b where b.id = booking_id and b.status in ('reserved','checked_in')))
  with check (is_staff() and exists (select 1 from bookings b where b.id = booking_id and b.status in ('reserved','checked_in')));
create policy staff_delete on booking_items for delete to authenticated
  using (is_staff() and exists (select 1 from bookings b where b.id = booking_id and b.status in ('reserved','checked_in')));

revoke all on bill_items, booking_items from anon;
grant select, insert, update, delete on bill_items, booking_items to authenticated;

-- 5. Outstanding balances now include item charges for guests still in the house.
--    (A checked-out booking's final_bill already includes items, because staff close the bill at checkout.)
create or replace view booking_balances with (security_invoker=true) as
select b.id as booking_id,
  case when b.status='checked_out' then coalesce(b.final_bill,0)
       else b.estimated_bill + coalesce((select sum(i.unit_price * i.quantity) from booking_items i where i.booking_id = b.id),0) end as bill,
  coalesce((select sum(amount) from payments p where p.booking_id=b.id),0) as paid
from bookings b where b.status in ('checked_in','checked_out');

-- 6. Realtime for the new tables
do $$ begin
  begin alter publication supabase_realtime add table bill_items; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table booking_items; exception when duplicate_object then null; end;
end $$;
notify pgrst, 'reload schema';
