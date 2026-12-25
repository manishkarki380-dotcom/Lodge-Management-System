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
