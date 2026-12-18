-- dd_0052: حجز الطاولات من المنيو (منقول من برايم كاش، مبسّط لمحل واحد)
-- الزبون يختار يوماً ووقتاً وعدد الأشخاص، والسعة = عدد الطاولات الفعّالة. الكاشير يؤكد أو يلغي من تبويب «حجوزات الطاولات».
-- (طُبِّقت عبر MCP)

create table if not exists cafe_private.reserve_cfg (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default false,
  minutes integer not null default 90 check (minutes between 30 and 300),
  open_at time not null default '10:00',
  close_at time not null default '23:59',
  phone text check (phone is null or phone ~ '^\+?[0-9]{7,15}$'),
  updated_at timestamptz not null default now()
);
insert into cafe_private.reserve_cfg (id) values (1) on conflict do nothing;
alter table cafe_private.reserve_cfg enable row level security;
revoke all on cafe_private.reserve_cfg from anon, authenticated;

create table if not exists cafe.table_reservations (
  id bigint generated always as identity primary key,
  customer_name text not null check (char_length(customer_name) between 2 and 60),
  phone text not null check (phone ~ '^09[0-9]{8}$'),
  party integer not null check (party between 1 and 30),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'new' check (status in ('new', 'confirmed', 'seated', 'cancelled')),
  created_at timestamptz not null default now(),
  handled_by uuid references cafe.profiles(id) on delete set null
);
create index if not exists table_reservations_time_idx on cafe.table_reservations (starts_at);
create index if not exists table_reservations_phone_idx on cafe.table_reservations (phone, created_at);
create index if not exists table_reservations_handled_idx on cafe.table_reservations (handled_by);
alter table cafe.table_reservations enable row level security;
revoke all on cafe.table_reservations from anon, authenticated;

-- ساعات يوم معيّن (قد يمتد الإغلاق بعد منتصف الليل)
create or replace function cafe_private.reserve_hours(p_day date)
returns tstzrange language sql stable security definer set search_path to '' as $$
  select tstzrange(((p_day + c.open_at)::timestamp at time zone 'Asia/Damascus'),
                   ((p_day + c.close_at + case when c.close_at > c.open_at then interval '0' else interval '1 day' end)::timestamp at time zone 'Asia/Damascus'))
  from cafe_private.reserve_cfg c where c.id = 1;
$$;

create or replace function cafe_private.reserve_capacity()
returns integer language sql stable security definer set search_path to '' as $$
  select greatest((select count(*)::int from cafe.cafe_tables where active), 1);
$$;

-- للزبون: إعدادات الحجز وأوقات يوم ومحجوزاته (بلا أسماء أو أرقام)
create or replace function cafe.public_table_day(p_day date)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare c cafe_private.reserve_cfg; r tstzrange; today date := (now() at time zone 'Asia/Damascus')::date;
begin
  select * into c from cafe_private.reserve_cfg where id = 1;
  if not c.enabled then return jsonb_build_object('enabled', false); end if;
  if p_day is null or p_day < today or p_day > today + 14 then raise exception 'اختر يوماً خلال الأيام الأربعة عشر القادمة.'; end if;
  r := cafe_private.reserve_hours(p_day);
  return jsonb_build_object('enabled', true, 'minutes', c.minutes, 'capacity', cafe_private.reserve_capacity(), 'phone', c.phone,
    'now', now(), 'from', lower(r), 'to', upper(r),
    'taken', coalesce((select jsonb_agg(jsonb_build_object('from', t.starts_at, 'to', t.ends_at))
       from cafe.table_reservations t where t.status <> 'cancelled' and t.starts_at < upper(r) and t.ends_at > lower(r)), '[]'::jsonb));
end $$;

create or replace function cafe.public_table_reserve(p_name text, p_phone text, p_party integer, p_at timestamptz)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare c cafe_private.reserve_cfg; v_phone text; v_end timestamptz; v_day date; r tstzrange; v_n int; v_id bigint;
begin
  select * into c from cafe_private.reserve_cfg where id = 1;
  if not c.enabled then raise exception 'حجز الطاولات غير متاح حالياً.'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) not between 2 and 60 then raise exception 'اكتب اسمك.'; end if;
  v_phone := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  if v_phone !~ '^09[0-9]{8}$' then raise exception 'يجب أن يبدأ رقم الجوال بـ09 ويتكوّن من ١٠ أرقام.'; end if;
  if p_party is null or p_party not between 1 and 30 then raise exception 'عدد الأشخاص من 1 إلى 30.'; end if;
  if p_at is null or p_at < now() - interval '2 minutes' or p_at > now() + interval '14 days' then raise exception 'اختر موعداً خلال الأيام الأربعة عشر القادمة.'; end if;
  if (select count(*) from cafe.table_reservations where phone = v_phone and created_at > now() - interval '1 hour') >= 3
     or (select count(*) from cafe.table_reservations where created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'وصلت حجوزات كثيرة. انتظر قليلاً أو اتصل بالمحل.';
  end if;
  v_end := p_at + make_interval(mins => c.minutes);
  v_day := (p_at at time zone 'Asia/Damascus')::date;
  r := cafe_private.reserve_hours(v_day);
  if not (r @> p_at and r @> (v_end - interval '1 minute')) then
    r := cafe_private.reserve_hours(v_day - 1);   -- دوام بدأ أمس ويمتد بعد منتصف الليل
    if r is null or not (r @> p_at and r @> (v_end - interval '1 minute')) then raise exception 'هذا الوقت خارج دوام الحجز.'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('dd-reserve'));
  select count(*) into v_n from cafe.table_reservations where status <> 'cancelled' and starts_at < v_end and ends_at > p_at;
  if v_n >= cafe_private.reserve_capacity() then raise exception 'كل الطاولات محجوزة في هذا الوقت. اختر وقتاً آخر.'; end if;
  insert into cafe.table_reservations (customer_name, phone, party, starts_at, ends_at) values (p_name, v_phone, p_party, p_at, v_end) returning id into v_id;
  perform realtime.send(jsonb_build_object('id', v_id), 'new', 'dd-reservations', false);   -- تنبيه بلا بيانات شخصية
  return jsonb_build_object('id', v_id, 'starts_at', p_at, 'ends_at', v_end, 'party', p_party);
end $$;

-- للموظفين (صاحب المحل والكاشير)
create or replace function cafe.reservations_list(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if coalesce(cafe_private.role() not in ('manager', 'cashier'), true) then raise exception 'غير مصرّح.' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then raise exception 'الفترة غير صالحة.'; end if;
  return jsonb_build_object(
    'cfg', (select to_jsonb(c) - 'id' - 'updated_at' from cafe_private.reserve_cfg c where c.id = 1),
    'capacity', cafe_private.reserve_capacity(),
    'items', coalesce((select jsonb_agg(to_jsonb(t) - 'handled_by' order by t.starts_at) from cafe.table_reservations t
      where t.starts_at >= (p_from::timestamp at time zone 'Asia/Damascus') and t.starts_at < ((p_to + 1)::timestamp at time zone 'Asia/Damascus')), '[]'::jsonb));
end $$;

create or replace function cafe.reservation_set_status(p_id bigint, p_status text)
returns void language plpgsql security definer set search_path to '' as $$
declare v cafe.table_reservations;
begin
  if coalesce(cafe_private.role() not in ('manager', 'cashier'), true) then raise exception 'غير مصرّح.' using errcode = '42501'; end if;
  if p_status not in ('new', 'confirmed', 'seated', 'cancelled') then raise exception 'حالة غير صالحة.'; end if;
  update cafe.table_reservations set status = p_status, handled_by = auth.uid() where id = p_id returning * into v;
  if not found then raise exception 'الحجز غير موجود.'; end if;
  perform cafe_private.audit('حجز طاولة', v.customer_name || ' · ' || to_char(v.starts_at at time zone 'Asia/Damascus', 'YYYY-MM-DD HH24:MI') || ' · '
    || case p_status when 'confirmed' then 'تأكيد' when 'seated' then 'وصل' when 'cancelled' then 'إلغاء' else 'جديد' end, null);
end $$;

create or replace function cafe.reserve_cfg_save(p_enabled boolean, p_minutes integer, p_open time, p_close time, p_phone text)
returns void language plpgsql security definer set search_path to '' as $$
declare v text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'), '');
begin
  perform cafe_private.require_perm('settings');
  if p_minutes is null or p_minutes not between 30 and 300 then raise exception 'مدة الحجز من 30 إلى 300 دقيقة.'; end if;
  if p_open is null or p_close is null or p_open = p_close then raise exception 'حدّد وقتي بداية الحجز ونهايته.'; end if;
  if v is not null and v !~ '^\+?[0-9]{7,15}$' then raise exception 'اكتب رقماً صحيحاً، مثل 0991234567.'; end if;
  update cafe_private.reserve_cfg set enabled = coalesce(p_enabled, false), minutes = p_minutes, open_at = p_open, close_at = p_close, phone = v, updated_at = now() where id = 1;
  perform cafe_private.audit('إعدادات حجز الطاولات', case when p_enabled then 'مفعّل' else 'متوقف' end, null);
end $$;

revoke all on function cafe.public_table_day(date), cafe.public_table_reserve(text, text, integer, timestamptz),
  cafe.reservations_list(date, date), cafe.reservation_set_status(bigint, text), cafe.reserve_cfg_save(boolean, integer, time, time, text) from public;
grant execute on function cafe.public_table_day(date), cafe.public_table_reserve(text, text, integer, timestamptz) to anon, authenticated;
grant execute on function cafe.reservations_list(date, date), cafe.reservation_set_status(bigint, text), cafe.reserve_cfg_save(boolean, integer, time, time, text) to authenticated;
