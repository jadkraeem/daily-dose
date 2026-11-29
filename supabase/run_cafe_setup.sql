-- =============================================================
-- Daily Dose — إعداد النظام الجديد (يُشغَّل مرة واحدة من SQL Editor)
-- إضافة فقط: ما بيحذف ولا بيغيّر أي شي بالموقع الحالي. كله أو لا شي (معاملة واحدة).
-- مولَّد من: migrations/dd_0006 + dd_0007 + dd_0008 + dd_0009 + dd_0010
-- =============================================================
begin;
-- =============================================================
-- Daily Dose — dd_0006: النظام الكامل الجديد بمخطط منفصل «cafe»
-- إضافة فقط: ما بيلمس ولا بيحذف أي شي من جداول الموقع الحالي (public).
-- الصلاحيات: ما في أي امتياز إلا المذكور صراحة، وكل الجداول عليها RLS.
-- =============================================================

create schema cafe;
create schema cafe_private;
revoke all on schema cafe, cafe_private from public;
grant usage on schema cafe to anon, authenticated, service_role;
grant usage on schema cafe_private to anon, authenticated;

create type cafe.staff_role    as enum ('manager', 'cashier', 'kitchen', 'waiter', 'shisha');
create type cafe.order_status  as enum ('new', 'preparing', 'ready', 'served', 'cancelled');
create type cafe.discount_type as enum ('percent', 'fixed', 'none');
create type cafe.stock_reason  as enum ('restock', 'sale', 'waste', 'adjust', 'cancel');

-- ---------- الجداول ----------
create table cafe.settings (
  id               smallint primary key default 1 check (id = 1),
  cafe_name        text not null default 'Daily Dose' check (char_length(cafe_name) between 1 and 60),
  currency         text not null default 'ل.س' check (char_length(currency) between 1 and 10),
  tax_percent      numeric(5,2) not null default 0 check (tax_percent between 0 and 100),
  service_percent  numeric(5,2) not null default 0 check (service_percent between 0 and 100),
  late_minutes     int not null default 15 check (late_minutes between 1 and 240),
  timezone         text not null default 'Asia/Damascus',
  tagline          text not null default 'أكثر من مجرد قهوة' check (char_length(tagline) <= 120),
  about            text check (about is null or char_length(about) <= 300),
  address          text check (address is null or char_length(address) <= 150),
  phone            text check (phone is null or char_length(phone) <= 40),
  opening_hours    text check (opening_hours is null or char_length(opening_hours) <= 80),
  wifi_lock        boolean not null default false,
  allowed_networks cidr[] not null default '{}' check (cardinality(allowed_networks) <= 10),
  updated_at       timestamptz not null default now()
);
insert into cafe.settings default values;

create table cafe.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null check (char_length(full_name) between 1 and 80),
  role        cafe.staff_role not null default 'cashier',
  active      boolean not null default true,
  email       text check (email is null or char_length(email) <= 254),
  created_at  timestamptz not null default now()
);

create table cafe.categories (
  id          bigint generated always as identity primary key,
  name        text not null check (char_length(name) between 1 and 60),
  sort        int not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table cafe.menu_items (
  id                   bigint generated always as identity primary key,
  category_id          bigint not null references cafe.categories(id) on delete restrict,
  name                 text not null check (char_length(name) between 1 and 80),
  name_en              text check (name_en is null or char_length(name_en) <= 80),
  description          text check (description is null or char_length(description) <= 300),
  price                bigint not null check (price between 0 and 100000000),
  image_url            text check (image_url is null or (image_url ~ '^https://[^\s"''<>]+$' and char_length(image_url) <= 500)),
  available            boolean not null default true,
  track_stock          boolean not null default false,
  stock_qty            int not null default 0 check (stock_qty >= 0),
  low_stock_threshold  int not null default 5 check (low_stock_threshold >= 0),
  sold_out             boolean generated always as (not available or (track_stock and stock_qty <= 0)) stored,
  sort                 int not null default 0,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index menu_items_category_idx on cafe.menu_items(category_id);

create table cafe.cafe_tables (
  id          bigint generated always as identity primary key,
  number      int not null unique check (number between 1 and 999),
  label       text check (label is null or char_length(label) <= 40),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table cafe.offers (
  id              bigint generated always as identity primary key,
  title           text not null check (char_length(title) between 1 and 200),
  description     text check (description is null or char_length(description) <= 300),
  discount_type   cafe.discount_type not null,
  discount_value  numeric(12,2) not null default 1 check (discount_value > 0),
  item_id         bigint references cafe.menu_items(id) on delete cascade,
  category_id     bigint references cafe.categories(id) on delete cascade,
  starts_at       timestamptz,
  ends_at         timestamptz,
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  constraint offers_single_target check (not (item_id is not null and category_id is not null)),
  constraint offers_percent_max check (discount_type <> 'percent' or discount_value <= 100),
  constraint offers_dates check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index offers_item_idx on cafe.offers(item_id);
create index offers_category_idx on cafe.offers(category_id);

create table cafe.events (
  id           bigint generated always as identity primary key,
  title        text not null check (char_length(title) between 1 and 80),
  description  text check (description is null or char_length(description) <= 300),
  starts_at    timestamptz,
  ends_at      timestamptz,
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  constraint events_dates check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create table cafe.menu_style (
  id           smallint primary key default 1 check (id = 1),
  tape_speed   int not null default 4 check (tape_speed between 1 and 10),
  tape_color   text not null default '#064e3b' check (tape_color ~ '^#[0-9a-f]{6}$'),
  tape_bright  int not null default 0 check (tape_bright between -30 and 30),
  tape_glow    int not null default 0 check (tape_glow between 0 and 100)
);
insert into cafe.menu_style default values;

create table cafe.shifts (
  id            bigint generated always as identity primary key,
  status        text not null default 'open' check (status in ('open', 'closed')),
  opened_by     uuid default auth.uid() references auth.users(id) on delete set null,
  opened_at     timestamptz not null default now(),
  opening_cash  bigint not null check (opening_cash between 0 and 1000000000000),
  closed_by     uuid references auth.users(id) on delete set null,
  closed_at     timestamptz,
  expected_cash bigint,
  counted_cash  bigint check (counted_cash is null or counted_cash between 0 and 1000000000000),
  difference    bigint,
  note          text check (note is null or char_length(note) <= 300)
);
create unique index shifts_one_open on cafe.shifts ((true)) where status = 'open';
create index shifts_opened_idx on cafe.shifts(opened_at desc);
create index shifts_opened_by_idx on cafe.shifts(opened_by);
create index shifts_closed_by_idx on cafe.shifts(closed_by);

create table cafe.orders (
  id               bigint generated always as identity primary key,
  table_id         bigint references cafe.cafe_tables(id) on delete set null,
  table_number     int,
  order_type       text not null default 'table' check (order_type in ('table', 'takeaway')),
  created_by       uuid references auth.users(id) on delete set null,
  status           cafe.order_status not null default 'new',
  subtotal         bigint not null default 0,
  discount         bigint not null default 0,
  service          bigint not null default 0,
  tax              bigint not null default 0,
  total            bigint not null default 0,
  service_percent  numeric(5,2) not null default 0,
  tax_percent      numeric(5,2) not null default 0,
  created_at       timestamptz not null default now(),
  started_at       timestamptz,
  ready_at         timestamptz,
  served_at        timestamptz,
  cancelled_at     timestamptz,
  cancel_reason    text,
  cancelled_by     uuid references auth.users(id) on delete set null,
  updated_by       uuid references auth.users(id) on delete set null,
  printed_at       timestamptz,
  deleted_at       timestamptz,
  paid_at          timestamptz,
  payment_method   text check (payment_method in ('cash', 'card')),
  amount_received  bigint check (amount_received >= 0),
  change_due       bigint check (change_due >= 0),
  paid_by          uuid references auth.users(id) on delete set null,
  shift_id         bigint references cafe.shifts(id) on delete set null
);
create index orders_created_idx on cafe.orders(created_at desc);
create index orders_status_idx on cafe.orders(status);
create index orders_table_idx on cafe.orders(table_id, created_at desc);
create index orders_paid_idx on cafe.orders(paid_at);
create index orders_shift_idx on cafe.orders(shift_id);
create index orders_created_by_idx on cafe.orders(created_by);
create index orders_cancelled_by_idx on cafe.orders(cancelled_by);
create index orders_updated_by_idx on cafe.orders(updated_by);
create index orders_paid_by_idx on cafe.orders(paid_by);

create table cafe.order_items (
  id             bigint generated always as identity primary key,
  order_id       bigint not null references cafe.orders(id) on delete cascade,
  item_id        bigint references cafe.menu_items(id) on delete set null,
  item_name      text not null,
  category_name  text,
  unit_price     bigint not null,
  unit_discount  bigint not null default 0,
  qty            int not null check (qty between 1 and 50),
  note           text check (note is null or char_length(note) <= 200),
  line_total     bigint not null
);
create index order_items_order_idx on cafe.order_items(order_id);
create index order_items_item_idx on cafe.order_items(item_id);

create table cafe.stock_movements (
  id          bigint generated always as identity primary key,
  item_id     bigint references cafe.menu_items(id) on delete set null,
  change      int not null check (change <> 0),
  reason      cafe.stock_reason not null,
  note        text check (note is null or char_length(note) <= 200),
  order_id    bigint references cafe.orders(id) on delete set null,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index stock_movements_item_idx on cafe.stock_movements(item_id, created_at);
create index stock_movements_order_idx on cafe.stock_movements(order_id);
create index stock_movements_created_by_idx on cafe.stock_movements(created_by);

create table cafe.expenses (
  id              bigint generated always as identity primary key,
  category        text not null check (category in ('supplies', 'salaries', 'rent', 'utilities', 'maintenance', 'marketing', 'other')),
  description     text check (description is null or char_length(description) <= 200),
  amount          bigint not null check (amount between 0 and 1000000000000),
  from_drawer     boolean not null default false,
  shift_id        bigint references cafe.shifts(id) on delete set null,
  spent_at        timestamptz not null default now(),
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  voided_at       timestamptz,
  voided_by       uuid references auth.users(id) on delete set null,
  void_reason     text,
  original_amount bigint,
  constraint expenses_amount_positive check (amount > 0 or voided_at is not null)
);
create index expenses_spent_idx on cafe.expenses(spent_at desc);
create index expenses_shift_idx on cafe.expenses(shift_id);
create index expenses_created_by_idx on cafe.expenses(created_by);
create index expenses_voided_by_idx on cafe.expenses(voided_by);

create table cafe.cancel_requests (
  id                bigint generated always as identity primary key,
  order_id          bigint not null references cafe.orders(id) on delete cascade,
  total             bigint not null,
  reason            text not null check (char_length(reason) between 3 and 200),
  status            text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by      uuid references auth.users(id) on delete set null,
  requested_by_name text,
  requested_at      timestamptz not null default now(),
  decided_by        uuid references auth.users(id) on delete set null,
  decided_at        timestamptz
);
create unique index cancel_requests_one_pending on cafe.cancel_requests(order_id) where status = 'pending';
create index cancel_requests_order_idx on cafe.cancel_requests(order_id);
create index cancel_requests_requested_by_idx on cafe.cancel_requests(requested_by);
create index cancel_requests_decided_by_idx on cafe.cancel_requests(decided_by);

-- سجل التتبع: بينضاف عليه بس، ولا بينعدّل ولا بينمحى
create table cafe.audit_log (
  id       bigint generated always as identity primary key,
  at       timestamptz not null default now(),
  user_id  uuid,
  by_name  text not null,
  by_role  cafe.staff_role,
  action   text not null,
  subject  text not null default '',
  details  text not null default ''
);
create index audit_log_at_idx on cafe.audit_log(at desc);

create table cafe.employees (
  id           bigint generated always as identity primary key,
  name         text not null check (char_length(name) between 1 and 60),
  job          text check (job is null or char_length(job) <= 40),
  phone        text check (phone is null or char_length(phone) <= 20),
  shift_hours  text check (shift_hours is null or char_length(shift_hours) <= 60),
  salary       bigint not null default 0 check (salary between 0 and 10000000000),
  pay_day      int not null default 1 check (pay_day between 1 and 31),
  hired_at     date,
  note         text check (note is null or char_length(note) <= 200),
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);

create table cafe.salary_payments (
  id           bigint generated always as identity primary key,
  employee_id  bigint not null references cafe.employees(id) on delete restrict,
  month        text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  kind         text not null check (kind in ('salary', 'advance', 'bonus', 'deduction')),
  amount       bigint not null check (amount between 1 and 10000000000),
  from_drawer  boolean not null default false,
  expense_id   bigint references cafe.expenses(id) on delete set null,
  note         text check (note is null or char_length(note) <= 200),
  paid_at      timestamptz not null default now(),
  paid_by      uuid references auth.users(id) on delete set null,
  voided_at    timestamptz,
  void_reason  text
);
create index salary_payments_emp_idx on cafe.salary_payments(employee_id, month);
create index salary_payments_expense_idx on cafe.salary_payments(expense_id);
create index salary_payments_paid_by_idx on cafe.salary_payments(paid_by);

create table cafe.loyalty_settings (
  id             smallint primary key default 1 check (id = 1),
  stamps_needed  int not null default 8 check (stamps_needed between 2 and 30),
  reward         text not null default 'قهوة مجانية' check (char_length(reward) between 1 and 60),
  active         boolean not null default true,
  welcome_stamps int not null default 0 check (welcome_stamps between 0 and 5),
  daily_limit    int not null default 0 check (daily_limit between 0 and 20),
  allow_signup   boolean not null default true,
  card_note      text not null default '' check (char_length(card_note) <= 200)
);
insert into cafe.loyalty_settings default values;

create table cafe.loyalty_cards (
  id               bigint generated always as identity primary key,
  code             text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{10}$'),
  name             text not null check (char_length(name) between 1 and 60),
  phone            text not null unique check (phone ~ '^[0-9]{7,15}$'),
  stamps           int not null default 0 check (stamps between 0 and 100),
  rewards_redeemed int not null default 0 check (rewards_redeemed >= 0),
  last_stamp_at    timestamptz,
  created_at       timestamptz not null default now()
);

create table cafe.loyalty_events (
  id         bigint generated always as identity primary key,
  card_id    bigint not null references cafe.loyalty_cards(id) on delete cascade,
  kind       text not null check (kind in ('join', 'stamp', 'unstamp', 'redeem')),
  amount     int not null default 1,
  staff_id   uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index loyalty_events_card_idx on cafe.loyalty_events(card_id, created_at desc);
create index loyalty_events_staff_idx on cafe.loyalty_events(staff_id);

create table cafe_private.recover_fails (
  id     bigint generated always as identity primary key,
  phone  text not null,
  at     timestamptz not null default now()
);
create index recover_fails_phone_idx on cafe_private.recover_fails(phone, at);

-- =============================================================
-- دوال داخلية
-- =============================================================
create function cafe_private.role() returns cafe.staff_role
language sql stable security definer set search_path = '' as $$
  select p.role from cafe.profiles p where p.id = auth.uid() and p.active
$$;
create function cafe_private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$ select cafe_private.role() is not null $$;
create function cafe_private.is_manager() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce(cafe_private.role() = 'manager', false) $$;
create function cafe_private.is_till() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce(cafe_private.role() in ('manager', 'cashier'), false) $$;

create function cafe_private.require_till() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not cafe_private.is_till() then raise exception 'هذه العملية للمدير أو الكاشير فقط.' using errcode = '42501'; end if;
end $$;
create function cafe_private.require_manager() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not cafe_private.is_manager() then raise exception 'هذه العملية لصاحب المحل فقط.' using errcode = '42501'; end if;
end $$;
create function cafe_private.need_reason(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := btrim(coalesce(p, ''));
begin
  if char_length(v) < 3 or char_length(v) > 200 then raise exception 'اكتب السبب (3 أحرف على الأقل).'; end if;
  return v;
end $$;

-- عنوان الزبون من ترويسة Cloudflare (لا تُزوَّر)
create function cafe_private.client_ip() returns inet
language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  v := nullif(btrim(current_setting('request.headers', true)::json->>'cf-connecting-ip'), '');
  if v is null then return null; end if;
  return v::inet;
exception when others then return null;
end $$;
create function cafe_private.network_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (not s.wifi_lock) or exists (select 1 from unnest(s.allowed_networks) n where cafe_private.client_ip() <<= n)
                     from cafe.settings s where s.id = 1), false)
$$;
create function cafe_private.category_active(p_id bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.active from cafe.categories c where c.id = p_id), false)
$$;

create function cafe_private.audit(p_action text, p_subject text, p_details text default '') returns void
language sql volatile security definer set search_path = '' as $$
  insert into cafe.audit_log (user_id, by_name, by_role, action, subject, details)
  values (auth.uid(),
          coalesce((select full_name from cafe.profiles where id = auth.uid()), 'زبون'),
          (select role from cafe.profiles where id = auth.uid()),
          p_action, coalesce(p_subject, ''), coalesce(p_details, ''))
$$;

create function cafe_private.audit_readonly() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'سجل التتبع لا يتعدّل ولا يُمحى.' using errcode = '42501'; end $$;
create trigger audit_log_readonly before update or delete on cafe.audit_log
  for each row execute function cafe_private.audit_readonly();
create trigger audit_log_no_truncate before truncate on cafe.audit_log
  for each statement execute function cafe_private.audit_readonly();

-- تسجيل أي تعديل مباشر من اللوحة (منيو، طاولات، عروض…)
create function cafe_private.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  n jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  r jsonb := coalesce(n, o);
  labels jsonb := '{"price":"السعر","name":"الاسم","title":"العنوان","available":"متوفر","active":"فعّال","role":"الدور","full_name":"الاسم","salary":"الراتب","pay_day":"يوم القبض","discount_value":"الخصم","discount_type":"نوع الخصم","tax_percent":"الضريبة","service_percent":"الخدمة","track_stock":"تتبّع المخزون","low_stock_threshold":"حد التنبيه","number":"الرقم","cafe_name":"اسم المحل","wifi_lock":"قفل الواي فاي","tape_color":"لون الشريط","tape_speed":"سرعة الشريط","description":"الوصف","category_id":"القسم"}';
  v_details text := '';
  v_label text := case tg_table_name when 'menu_items' then 'صنف' when 'categories' then 'قسم' when 'cafe_tables' then 'طاولة'
    when 'offers' then 'عرض' when 'events' then 'فعالية' when 'settings' then 'الإعدادات' when 'profiles' then 'حساب موظف'
    when 'employees' then 'موظف' when 'menu_style' then 'مظهر الشريط' else tg_table_name end;
begin
  if auth.uid() is null then return null; end if;
  if tg_op = 'UPDATE' then
    select coalesce(string_agg((labels->>k) || ': ' || coalesce(n->>k, '—'), ' · '), '') into v_details
      from jsonb_object_keys(labels) k where n ? k and (n->k) is distinct from (o->k);
    if v_details = '' then return null; end if;   -- تغيّرت الكمية بس: مسجّلة بحركات المخزون
  end if;
  perform cafe_private.audit(
    (case tg_op when 'INSERT' then 'إضافة ' when 'UPDATE' then 'تعديل ' else 'حذف ' end) || v_label,
    coalesce(r->>'name', r->>'title', r->>'full_name', case when r ? 'number' then 'طاولة ' || (r->>'number') end, r->>'cafe_name', ''),
    v_details);
  return null;
end $$;

create trigger a_audit after insert or update or delete on cafe.menu_items  for each row execute function cafe_private.audit_row();
create trigger a_audit after insert or update or delete on cafe.categories  for each row execute function cafe_private.audit_row();
create trigger a_audit after insert or update or delete on cafe.cafe_tables for each row execute function cafe_private.audit_row();
create trigger a_audit after insert or update or delete on cafe.offers      for each row execute function cafe_private.audit_row();
create trigger a_audit after insert or update or delete on cafe.events      for each row execute function cafe_private.audit_row();
create trigger a_audit after update on cafe.settings                        for each row execute function cafe_private.audit_row();
create trigger a_audit after update on cafe.menu_style                      for each row execute function cafe_private.audit_row();
create trigger a_audit after insert or update or delete on cafe.profiles    for each row execute function cafe_private.audit_row();
create trigger a_audit after insert or update on cafe.employees             for each row execute function cafe_private.audit_row();

create function cafe_private.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger menu_items_touch before update on cafe.menu_items for each row execute function cafe_private.touch();
create trigger settings_touch before update on cafe.settings for each row execute function cafe_private.touch();

-- إيقاف تتبّع المخزون لصاحب المحل فقط
create function cafe_private.guard_tracking() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.track_stock and not new.track_stock and auth.uid() is not null and not cafe_private.is_manager() then
    raise exception 'إيقاف تتبّع المخزون لصاحب المحل فقط.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger menu_items_guard_tracking before update on cafe.menu_items for each row execute function cafe_private.guard_tracking();

create function cafe_private.protect_last_manager() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'manager' and old.active and (tg_op = 'DELETE' or new.role <> 'manager' or not new.active)
     and not exists (select 1 from cafe.profiles p where p.role = 'manager' and p.active and p.id <> old.id) then
    raise exception 'لا يمكن إزالة أو تعطيل آخر مدير نشط في النظام.';
  end if;
  return coalesce(new, old);
end $$;
create trigger profiles_protect_last_manager before update or delete on cafe.profiles
  for each row execute function cafe_private.protect_last_manager();

-- ---------- التسعير ----------
create function cafe_private.unit_discount(p_item bigint, p_category bigint, p_price bigint) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(max(least(p_price, case when o.discount_type = 'percent' then round(p_price * o.discount_value / 100)::bigint
                                          else round(o.discount_value)::bigint end)), 0)
  from cafe.offers o
  where o.active and o.discount_type <> 'none'
    and (o.starts_at is null or o.starts_at <= now()) and (o.ends_at is null or o.ends_at > now())
    and (o.item_id = p_item or o.category_id = p_category or (o.item_id is null and o.category_id is null))
$$;

create function cafe_private.price_lines(p_items jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_line jsonb; v_out jsonb := '[]'; v_id bigint; v_qty int; v_note text; v_disc bigint; r record;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'بيانات السلة غير صالحة.'; end if;
  if jsonb_array_length(p_items) = 0 then raise exception 'السلة فارغة. أضف صنفاً واحداً على الأقل.'; end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'عدد الأسطر في الطلب كبير جداً (الحد الأقصى 30).'; end if;
  for v_line in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_line) <> 'object' or coalesce(v_line->>'item_id', '') !~ '^[0-9]{1,15}$' or coalesce(v_line->>'qty', '') !~ '^[0-9]{1,3}$' then
      raise exception 'بيانات السلة غير صالحة.';
    end if;
    if v_line ? 'note' and jsonb_typeof(v_line->'note') not in ('string', 'null') then raise exception 'بيانات السلة غير صالحة.'; end if;
    v_id := (v_line->>'item_id')::bigint; v_qty := (v_line->>'qty')::int; v_note := nullif(btrim(v_line->>'note'), '');
    if v_qty < 1 or v_qty > 50 then raise exception 'الكمية يجب أن تكون بين 1 و 50.'; end if;
    if char_length(v_note) > 200 then raise exception 'الملاحظة طويلة جداً (الحد الأقصى 200 حرف).'; end if;
    select mi.id, mi.name, mi.price, mi.available, mi.category_id, c.name as category_name, c.active as category_active into r
      from cafe.menu_items mi join cafe.categories c on c.id = mi.category_id where mi.id = v_id;
    if not found then raise exception 'أحد الأصناف في سلتك لم يعد موجوداً في المنيو. حدّث الصفحة.'; end if;
    if not r.available or not r.category_active then raise exception 'الصنف "%" غير متوفر حالياً.', r.name; end if;
    v_disc := cafe_private.unit_discount(r.id, r.category_id, r.price);
    v_out := v_out || jsonb_build_object('item_id', r.id, 'item_name', r.name, 'category_name', r.category_name,
      'unit_price', r.price, 'unit_discount', v_disc, 'qty', v_qty, 'note', v_note, 'line_total', (r.price - v_disc) * v_qty);
  end loop;
  select mi.name into r from (select (l->>'item_id')::bigint as id, sum((l->>'qty')::int) as q from jsonb_array_elements(v_out) l group by 1) s
    join cafe.menu_items mi on mi.id = s.id where mi.track_stock and mi.stock_qty < s.q limit 1;
  if found then raise exception 'الكمية المطلوبة من "%" غير متوفرة في المخزون حالياً.', r.name; end if;
  return v_out;
end $$;

create function cafe_private.order_totals(p_lines jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s cafe.settings; v_sub bigint; v_disc bigint; v_net bigint; v_srv bigint; v_tax bigint;
begin
  select * into s from cafe.settings where id = 1;
  select coalesce(sum((l->>'unit_price')::bigint * (l->>'qty')::int), 0), coalesce(sum((l->>'unit_discount')::bigint * (l->>'qty')::int), 0)
    into v_sub, v_disc from jsonb_array_elements(p_lines) l;
  v_net := v_sub - v_disc; v_srv := round(v_net * s.service_percent / 100); v_tax := round(v_net * s.tax_percent / 100);
  return jsonb_build_object('subtotal', v_sub, 'discount', v_disc, 'service', v_srv, 'service_percent', s.service_percent,
    'tax', v_tax, 'tax_percent', s.tax_percent, 'total', v_net + v_srv + v_tax, 'currency', s.currency);
end $$;

create function cafe_private.current_shift() returns bigint
language sql stable security definer set search_path = '' as $$ select id from cafe.shifts where status = 'open' limit 1 $$;

create function cafe_private.insert_order(p_table_id bigint, p_table_number int, p_type text, p_items jsonb, p_by uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_lines jsonb; v_tot jsonb; v_id bigint; v_created timestamptz;
begin
  v_lines := cafe_private.price_lines(p_items);
  perform 1 from cafe.menu_items where id in (select (l->>'item_id')::bigint from jsonb_array_elements(v_lines) l) order by id for update;
  v_lines := cafe_private.price_lines(p_items);
  v_tot := cafe_private.order_totals(v_lines);
  insert into cafe.orders (table_id, table_number, order_type, created_by, subtotal, discount, service, tax, total, service_percent, tax_percent)
  values (p_table_id, p_table_number, p_type, p_by, (v_tot->>'subtotal')::bigint, (v_tot->>'discount')::bigint, (v_tot->>'service')::bigint,
          (v_tot->>'tax')::bigint, (v_tot->>'total')::bigint, (v_tot->>'service_percent')::numeric, (v_tot->>'tax_percent')::numeric)
  returning id, created_at into v_id, v_created;
  insert into cafe.order_items (order_id, item_id, item_name, category_name, unit_price, unit_discount, qty, note, line_total)
  select v_id, (l->>'item_id')::bigint, l->>'item_name', l->>'category_name', (l->>'unit_price')::bigint, (l->>'unit_discount')::bigint,
         (l->>'qty')::int, l->>'note', (l->>'line_total')::bigint from jsonb_array_elements(v_lines) l;
  with s as (select (l->>'item_id')::bigint as id, sum((l->>'qty')::int) as q from jsonb_array_elements(v_lines) l group by 1),
  upd as (update cafe.menu_items mi set stock_qty = mi.stock_qty - s.q from s where mi.id = s.id and mi.track_stock returning mi.id, s.q)
  insert into cafe.stock_movements (item_id, change, reason, order_id, created_by) select upd.id, -upd.q, 'sale', v_id, p_by from upd;
  return jsonb_build_object('order_id', v_id, 'table_number', p_table_number, 'order_type', p_type, 'created_at', v_created, 'lines', v_lines) || v_tot;
end $$;

-- إلغاء/حذف الطلب: الجاهز والمسلّم والمدفوع لصاحب المحل فقط. السجل بيضل دايمًا
create function cafe_private.cancel_now(p_order bigint, p_reason text, p_action text, p_deleted boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare o cafe.orders;
begin
  select * into o from cafe.orders where id = p_order for update;
  if not found then raise exception 'الطلب غير موجود.'; end if;
  if o.status = 'cancelled' then raise exception 'الطلب محذوف من قبل.'; end if;
  if not cafe_private.is_manager() and (o.paid_at is not null or o.status in ('ready', 'served')) then
    raise exception 'ممنوع حذف أو إلغاء طلب صار جاهز أو اندفع.' using errcode = '42501';
  end if;
  update cafe.orders set status = 'cancelled', cancelled_at = now(), cancel_reason = p_reason, cancelled_by = auth.uid(),
    updated_by = auth.uid(), deleted_at = case when p_deleted then now() else deleted_at end where id = p_order;
  with sold as (select item_id, -sum(change) as q from cafe.stock_movements where order_id = p_order and reason = 'sale' and item_id is not null group by item_id),
  upd as (update cafe.menu_items mi set stock_qty = mi.stock_qty + sold.q from sold where mi.id = sold.item_id returning mi.id, sold.q)
  insert into cafe.stock_movements (item_id, change, reason, order_id, created_by) select upd.id, upd.q, 'cancel', p_order, auth.uid() from upd;
  perform cafe_private.audit(p_action, format('طلب #%s (%s)', o.id, o.total), 'السبب: ' || p_reason);
end $$;

-- =============================================================
-- دوال الواجهة (RPC)
-- =============================================================
create function cafe.menu_context(p_table int) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('cafe_name', s.cafe_name, 'currency', s.currency, 'tax_percent', s.tax_percent, 'service_percent', s.service_percent,
    'tagline', s.tagline, 'about', s.about, 'address', s.address, 'phone', s.phone, 'opening_hours', s.opening_hours,
    'network_ok', cafe_private.network_ok(),
    'table_valid', exists (select 1 from cafe.cafe_tables t where t.number = p_table and t.active))
  from cafe.settings s where s.id = 1
$$;

create function cafe.quote_order(p_items jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_lines jsonb;
begin
  if not (cafe_private.network_ok() or cafe_private.is_staff()) then
    raise exception 'الطلب متاح فقط من شبكة واي فاي الكافيه. اتصل بالشبكة ثم أعد المحاولة.';
  end if;
  v_lines := cafe_private.price_lines(p_items);
  return jsonb_build_object('lines', v_lines) || cafe_private.order_totals(v_lines);
end $$;

create function cafe.place_order(p_table int, p_items jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t cafe.cafe_tables;
begin
  if not cafe_private.network_ok() then raise exception 'الطلب متاح فقط من شبكة واي فاي الكافيه. اتصل بالشبكة ثم أعد المحاولة.'; end if;
  perform pg_advisory_xact_lock(hashtext('cafe.place_order'));   -- حتى حدود الإغراق ما تتجاوزها طلبات متزامنة
  if (select count(*) from cafe.orders where created_by is null and created_at > now() - interval '1 minute') >= 40 then
    raise exception 'النظام مشغول حالياً. أعد المحاولة بعد دقيقة.';
  end if;
  if p_table is null then
    if (select count(*) from cafe.orders where created_by is null and order_type = 'takeaway' and created_at > now() - interval '1 minute') >= 5 then
      raise exception 'في ضغط طلبات هلق. انتظر دقيقة أو اطلب من الكاشير.';
    end if;
    return cafe_private.insert_order(null, null, 'takeaway', p_items, null);
  end if;
  select * into t from cafe.cafe_tables where number = p_table and active;
  if not found then raise exception 'رقم الطاولة غير صالح. امسح رمز QR الموجود على طاولتك مرة أخرى.'; end if;
  if (select count(*) from cafe.orders where table_id = t.id and created_by is null and created_at > now() - interval '1 minute') >= 3 then
    raise exception 'تم إرسال طلبات كثيرة من هذه الطاولة خلال دقيقة. انتظر قليلاً ثم أعد المحاولة.';
  end if;
  return cafe_private.insert_order(t.id, t.number, 'table', p_items, null);
end $$;

create function cafe.pos_create_order(p_type text, p_table int, p_items jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t cafe.cafe_tables;
begin
  perform cafe_private.require_till();
  if p_type = 'takeaway' then return cafe_private.insert_order(null, null, 'takeaway', p_items, auth.uid()); end if;
  if p_type = 'table' then
    select * into t from cafe.cafe_tables where number = p_table and active;
    if not found then raise exception 'اختر طاولة صحيحة وفعّالة.'; end if;
    return cafe_private.insert_order(t.id, t.number, 'table', p_items, auth.uid());
  end if;
  raise exception 'نوع الطلب غير صالح.';
end $$;

create function cafe.pay_order(p_order_id bigint, p_method text, p_received bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_shift bigint; o cafe.orders; v_recv bigint;
begin
  perform cafe_private.require_till();
  select id into v_shift from cafe.shifts where status = 'open' for share;
  if v_shift is null then raise exception 'لا توجد وردية مفتوحة. افتح وردية من تبويب "الوردية والصندوق" قبل التحصيل.'; end if;
  select * into o from cafe.orders where id = p_order_id for update;
  if not found then raise exception 'الطلب غير موجود.'; end if;
  if o.status = 'cancelled' then raise exception 'لا يمكن تحصيل طلب ملغى.'; end if;
  if o.paid_at is not null then raise exception 'هذا الطلب مدفوع مسبقاً.'; end if;
  if p_method is null or p_method not in ('cash', 'card') then raise exception 'طريقة الدفع غير صالحة.'; end if;
  if p_method = 'cash' then
    v_recv := coalesce(p_received, o.total);
    if v_recv < o.total then raise exception 'المبلغ المستلم أقل من الإجمالي.'; end if;
    if v_recv > 1000000000000 then raise exception 'المبلغ غير صالح.'; end if;
  else v_recv := o.total; end if;
  update cafe.orders set paid_at = now(), payment_method = p_method, amount_received = v_recv, change_due = v_recv - o.total,
    paid_by = auth.uid(), shift_id = v_shift where id = p_order_id;
  perform cafe_private.audit('تحصيل طلب', format('طلب #%s (%s)', o.id, o.total), case when p_method = 'cash' then 'نقدي' else 'بطاقة' end);
  return jsonb_build_object('order_id', o.id, 'total', o.total, 'received', v_recv, 'change', v_recv - o.total, 'method', p_method);
end $$;

create function cafe.set_order_status(p_order_id bigint, p_status cafe.order_status, p_reason text default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_role cafe.staff_role := cafe_private.role(); v_cur cafe.order_status;
begin
  if v_role is null then raise exception 'غير مصرّح. سجّل الدخول بحساب موظف فعّال.' using errcode = '42501'; end if;
  if p_status = 'cancelled' then
    if v_role <> 'manager' then raise exception 'الإلغاء بدو موافقة صاحب المحل.' using errcode = '42501'; end if;
    perform cafe_private.cancel_now(p_order_id, cafe_private.need_reason(p_reason), 'إلغاء طلب', false);
    update cafe.cancel_requests set status = 'approved', decided_by = auth.uid(), decided_at = now() where order_id = p_order_id and status = 'pending';
    return;
  end if;
  select status into v_cur from cafe.orders where id = p_order_id for update;
  if not found then raise exception 'الطلب غير موجود.'; end if;
  if v_cur in ('served', 'cancelled') then raise exception 'لا يمكن تعديل طلب مُسلَّم أو ملغى.'; end if;
  if p_status is null or p_status = 'new' or p_status <= v_cur then raise exception 'لا يمكن إرجاع الطلب إلى حالة سابقة.'; end if;
  if v_role = 'kitchen' and p_status not in ('preparing', 'ready') then
    raise exception 'حساب المطبخ يمكنه فقط بدء التحضير أو تحديد الطلب كجاهز.' using errcode = '42501';
  end if;
  update cafe.orders set status = p_status,
    started_at = case when p_status = 'preparing' then now() else started_at end,
    ready_at = case when p_status = 'ready' then now() else ready_at end,
    served_at = case when p_status = 'served' then now() else served_at end,
    updated_by = auth.uid() where id = p_order_id;
end $$;

create function cafe.mark_printed(p_order_id bigint) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare o cafe.orders;
begin
  perform cafe_private.require_till();
  select * into o from cafe.orders where id = p_order_id for update;
  if not found then raise exception 'الطلب غير موجود.'; end if;
  if o.printed_at is null then update cafe.orders set printed_at = now() where id = p_order_id; end if;
  perform cafe_private.audit(case when o.printed_at is null then 'طباعة فاتورة' else 'إعادة طباعة فاتورة' end, format('طلب #%s (%s)', o.id, o.total));
end $$;

create function cafe.delete_order(p_order_id bigint, p_reason text default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare o cafe.orders; v_reason text := 'حذف قبل الجاهزية وقبل طباعة الفاتورة';
begin
  perform cafe_private.require_till();
  select * into o from cafe.orders where id = p_order_id for update;
  if not found or o.status = 'cancelled' then raise exception 'الطلب غير موجود أو محذوف من قبل.'; end if;
  if cafe_private.is_manager() then
    v_reason := cafe_private.need_reason(p_reason);
  else
    if o.status in ('ready', 'served') then raise exception 'الطلب صار جاهز: حذفه بدو موافقة صاحب المحل.' using errcode = '42501'; end if;
    if o.paid_at is not null then raise exception 'ممنوع حذف طلب مدفوع.' using errcode = '42501'; end if;
    if o.printed_at is not null then raise exception 'انطبعتله فاتورة: حذفه بدو موافقة صاحب المحل.' using errcode = '42501'; end if;
  end if;
  perform cafe_private.cancel_now(p_order_id, v_reason,
    case when cafe_private.is_manager() then (case when o.paid_at is null then 'حذف طلب (غير مدفوع)' else 'حذف طلب (مدفوع)' end) else 'حذف طلب' end, true);
  update cafe.cancel_requests set status = 'approved', decided_by = auth.uid(), decided_at = now() where order_id = p_order_id and status = 'pending';
end $$;

create function cafe.request_cancel(p_order_id bigint, p_reason text) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare o cafe.orders; v_reason text; v_id bigint;
begin
  perform cafe_private.require_till();
  select * into o from cafe.orders where id = p_order_id for update;
  if not found then raise exception 'الطلب غير موجود.'; end if;
  if o.status = 'cancelled' then raise exception 'الطلب محذوف من قبل.'; end if;
  if exists (select 1 from cafe.cancel_requests where order_id = o.id and status = 'pending') then
    raise exception 'طلب الحذف مبعوت وناطر موافقة صاحب المحل.';
  end if;
  v_reason := cafe_private.need_reason(p_reason);
  insert into cafe.cancel_requests (order_id, total, reason, requested_by, requested_by_name)
  values (o.id, o.total, v_reason, auth.uid(), (select full_name from cafe.profiles where id = auth.uid())) returning id into v_id;
  perform cafe_private.audit('طلب حذف', format('طلب #%s (%s)', o.id, o.total), 'السبب: ' || v_reason);
  return v_id;
end $$;

create function cafe.decide_cancel(p_id bigint, p_approve boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r cafe.cancel_requests;
begin
  perform cafe_private.require_manager();
  select * into r from cafe.cancel_requests where id = p_id for update;
  if not found or r.status <> 'pending' then raise exception 'هذا الطلب انحسم من قبل.'; end if;
  update cafe.cancel_requests set status = case when p_approve then 'approved' else 'rejected' end, decided_by = auth.uid(), decided_at = now() where id = p_id;
  if p_approve then
    perform cafe_private.cancel_now(r.order_id, r.reason, format('موافقة على حذف (طلبه %s)', r.requested_by_name), true);
  else
    perform cafe_private.audit('رفض حذف', format('طلب #%s', r.order_id), 'طلبه: ' || coalesce(r.requested_by_name, ''));
  end if;
end $$;

create function cafe.adjust_stock(p_item_id bigint, p_change int, p_reason cafe.stock_reason, p_note text default null) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare v_new int; v_name text;
begin
  perform cafe_private.require_till();
  if p_reason is distinct from 'restock' and not cafe_private.is_manager() then
    raise exception 'التالف وتصحيح الجرد لصاحب المحل فقط.' using errcode = '42501';
  end if;
  if p_reason is null or p_reason not in ('restock', 'waste', 'adjust') then raise exception 'سبب الحركة غير صالح.'; end if;
  if p_change is null or p_change = 0 or abs(p_change) > 100000 then raise exception 'الكمية غير صالحة.'; end if;
  if p_reason = 'restock' and p_change < 0 then raise exception 'التوريد يجب أن يكون بكمية موجبة.'; end if;
  if p_reason = 'waste' and p_change > 0 then raise exception 'التالف يجب أن يكون بكمية سالبة.'; end if;
  if char_length(p_note) > 200 then raise exception 'الملاحظة طويلة جداً.'; end if;
  update cafe.menu_items set stock_qty = stock_qty + p_change where id = p_item_id returning stock_qty, name into v_new, v_name;
  if not found then raise exception 'الصنف غير موجود.'; end if;
  insert into cafe.stock_movements (item_id, change, reason, note, created_by) values (p_item_id, p_change, p_reason, nullif(btrim(p_note), ''), auth.uid());
  perform cafe_private.audit('حركة مخزون', v_name, case when p_change > 0 then '+' else '' end || p_change::text);
  return v_new;
exception when check_violation then raise exception 'لا يمكن أن يصبح المخزون أقل من صفر.';
end $$;

create function cafe.set_item_available(p_item_id bigint, p_available boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not cafe_private.is_staff() then raise exception 'غير مصرّح.' using errcode = '42501'; end if;
  update cafe.menu_items set available = coalesce(p_available, false) where id = p_item_id;
  if not found then raise exception 'الصنف غير موجود.'; end if;
end $$;

-- ---------- الورديات (العدّ الأعمى: الكاشير ما بيشوف المتوقع قبل التسكير) ----------
create function cafe_private.shift_json(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s cafe.shifts; v_cash bigint; v_card bigint; v_cnt bigint; v_exp bigint;
begin
  select * into s from cafe.shifts where id = p_id;
  if not found then return null; end if;
  select coalesce(sum(total) filter (where payment_method = 'cash'), 0), coalesce(sum(total) filter (where payment_method = 'card'), 0), count(*)
    into v_cash, v_card, v_cnt from cafe.orders where shift_id = s.id and paid_at is not null and status <> 'cancelled';
  select coalesce(sum(amount), 0) into v_exp from cafe.expenses where shift_id = s.id and from_drawer;
  return jsonb_build_object('id', s.id, 'status', s.status, 'opened_at', s.opened_at, 'closed_at', s.closed_at,
    'opened_by', (select full_name from cafe.profiles where id = s.opened_by), 'closed_by', (select full_name from cafe.profiles where id = s.closed_by),
    'opening_cash', s.opening_cash, 'cash_sales', v_cash, 'card_sales', v_card, 'paid_orders', v_cnt, 'cash_expenses', v_exp,
    'expected_cash', s.opening_cash + v_cash - v_exp, 'counted_cash', s.counted_cash, 'difference', s.difference, 'note', s.note,
    'unpaid_open', (select count(*) from cafe.orders where paid_at is null and status <> 'cancelled'));
end $$;
create function cafe_private.blind(p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when p->>'status' = 'open' and not cafe_private.is_manager()
    then p || '{"blind":true,"cash_sales":null,"card_sales":null,"cash_expenses":null,"expected_cash":null}'::jsonb else p end
$$;

create function cafe.shift_summary(p_shift_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform cafe_private.require_till();
  return cafe_private.blind(cafe_private.shift_json(coalesce(p_shift_id, cafe_private.current_shift())));
end $$;

create function cafe.open_shift(p_opening_cash bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_id bigint;
begin
  perform cafe_private.require_till();
  if p_opening_cash is null or p_opening_cash < 0 or p_opening_cash > 1000000000000 then raise exception 'مبلغ بداية الوردية غير صالح.'; end if;
  if cafe_private.current_shift() is not null then raise exception 'يوجد وردية مفتوحة بالفعل.'; end if;
  insert into cafe.shifts (opening_cash, opened_by) values (p_opening_cash, auth.uid()) returning id into v_id;
  perform cafe_private.audit('فتح وردية', format('وردية #%s', v_id), format('رصيد البداية %s', p_opening_cash));
  return cafe_private.blind(cafe_private.shift_json(v_id));
exception when unique_violation then raise exception 'يوجد وردية مفتوحة بالفعل.';
end $$;

create function cafe.close_shift(p_counted_cash bigint, p_note text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_id bigint; v jsonb;
begin
  perform cafe_private.require_till();
  select id into v_id from cafe.shifts where status = 'open' for update;
  if v_id is null then raise exception 'لا توجد وردية مفتوحة.'; end if;
  if p_counted_cash is null or p_counted_cash < 0 or p_counted_cash > 1000000000000 then raise exception 'المبلغ المعدود غير صالح.'; end if;
  if char_length(p_note) > 300 then raise exception 'الملاحظة طويلة جداً.'; end if;
  v := cafe_private.shift_json(v_id);
  update cafe.shifts set status = 'closed', closed_by = auth.uid(), closed_at = now(), expected_cash = (v->>'expected_cash')::bigint,
    counted_cash = p_counted_cash, difference = p_counted_cash - (v->>'expected_cash')::bigint, note = nullif(btrim(p_note), '') where id = v_id;
  perform cafe_private.audit('إغلاق وردية', format('وردية #%s', v_id), format('المعدود %s · الفرق %s', p_counted_cash, p_counted_cash - (v->>'expected_cash')::bigint));
  return cafe_private.shift_json(v_id);
end $$;

-- ---------- المصاريف ----------
create function cafe_private.drawer_spend(p_amount bigint) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare v_shift bigint;
begin
  select id into v_shift from cafe.shifts where status = 'open' for update;
  if v_shift is null then raise exception 'لا توجد وردية مفتوحة للدفع من الصندوق.'; end if;
  if p_amount > (cafe_private.shift_json(v_shift)->>'expected_cash')::bigint then raise exception 'المبلغ أكبر من الموجود بالصندوق.'; end if;
  return v_shift;
end $$;

create function cafe.add_expense(p_category text, p_amount bigint, p_description text default null, p_from_drawer boolean default false, p_spent_at timestamptz default null) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare v_shift bigint; v_id bigint;
begin
  perform cafe_private.require_till();
  if p_amount is null or p_amount <= 0 or p_amount > 1000000000000 or char_length(p_description) > 200 then
    raise exception 'بيانات المصروف غير صالحة (تأكد من النوع والمبلغ).';
  end if;
  if coalesce(p_from_drawer, false) then v_shift := cafe_private.drawer_spend(p_amount); end if;
  insert into cafe.expenses (category, amount, description, from_drawer, shift_id, spent_at, created_by)
  values (p_category, p_amount, nullif(btrim(p_description), ''), coalesce(p_from_drawer, false), v_shift,
          case when cafe_private.is_manager() then coalesce(p_spent_at, now()) else now() end, auth.uid()) returning id into v_id;
  perform cafe_private.audit('مصروف', p_amount::text, coalesce(p_description, p_category));
  return v_id;
exception when check_violation then raise exception 'بيانات المصروف غير صالحة (تأكد من النوع والمبلغ).';
end $$;

create function cafe.void_expense(p_id bigint, p_reason text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare e cafe.expenses; v_reason text;
begin
  perform cafe_private.require_manager();
  select * into e from cafe.expenses where id = p_id for update;
  if not found or e.voided_at is not null then raise exception 'المصروف غير موجود أو ملغى.'; end if;
  if exists (select 1 from cafe.salary_payments where expense_id = e.id and voided_at is null) then
    raise exception 'هذا المصروف دفعة راتب: ألغيه من تبويب «الرواتب».';
  end if;
  v_reason := cafe_private.need_reason(p_reason);
  update cafe.expenses set voided_at = now(), voided_by = auth.uid(), void_reason = v_reason, original_amount = e.amount, amount = 0 where id = p_id;
  perform cafe_private.audit('إلغاء مصروف', e.amount::text, 'السبب: ' || v_reason);
end $$;

-- ---------- الرواتب ----------
create function cafe.pay_salary(p_employee_id bigint, p_month text, p_kind text, p_amount bigint, p_from_drawer boolean default false, p_note text default null) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare emp cafe.employees; v_shift bigint; v_expense bigint; v_id bigint; v_kind text;
begin
  perform cafe_private.require_manager();
  select * into emp from cafe.employees where id = p_employee_id for update;
  if not found then raise exception 'الموظف غير موجود.'; end if;
  v_kind := case p_kind when 'salary' then 'راتب' when 'advance' then 'سلفة' when 'bonus' then 'مكافأة' when 'deduction' then 'خصم' end;
  if v_kind is null then raise exception 'نوع الدفعة غير صالح.'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 10000000000 then raise exception 'المبلغ غير صالح.'; end if;
  if p_month is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'اختر الشهر.'; end if;
  if char_length(p_note) > 200 then raise exception 'الملاحظة طويلة جداً.'; end if;
  if p_kind <> 'deduction' then
    if coalesce(p_from_drawer, false) then v_shift := cafe_private.drawer_spend(p_amount); end if;
    insert into cafe.expenses (category, amount, description, from_drawer, shift_id, created_by)
    values ('salaries', p_amount, format('%s %s — %s', v_kind, emp.name, p_month), coalesce(p_from_drawer, false), v_shift, auth.uid()) returning id into v_expense;
  end if;
  insert into cafe.salary_payments (employee_id, month, kind, amount, from_drawer, expense_id, note, paid_by)
  values (emp.id, p_month, p_kind, p_amount, coalesce(p_from_drawer, false) and v_expense is not null, v_expense, nullif(btrim(p_note), ''), auth.uid()) returning id into v_id;
  perform cafe_private.audit('تسجيل ' || v_kind, emp.name, format('%s · شهر %s', p_amount, p_month));
  return v_id;
end $$;

create function cafe.void_salary(p_id bigint, p_reason text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r cafe.salary_payments; v_reason text;
begin
  perform cafe_private.require_manager();
  select * into r from cafe.salary_payments where id = p_id for update;
  if not found or r.voided_at is not null then raise exception 'الدفعة غير موجودة أو ملغاة.'; end if;
  v_reason := cafe_private.need_reason(p_reason);
  update cafe.expenses set voided_at = now(), voided_by = auth.uid(), void_reason = v_reason, original_amount = amount, amount = 0
    where id = r.expense_id and voided_at is null;
  update cafe.salary_payments set voided_at = now(), void_reason = v_reason where id = p_id;
  perform cafe_private.audit('إلغاء دفعة راتب', (select name from cafe.employees where id = r.employee_id), format('%s · السبب: %s', r.amount, v_reason));
end $$;

-- ---------- التقارير (صاحب المحل) ----------
create function cafe_private.check_range(p_from timestamptz, p_to timestamptz) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_from is null or p_to is null or p_to <= p_from then raise exception 'نطاق التاريخ غير صالح.'; end if;
  if p_to - p_from > interval '400 days' then raise exception 'نطاق التقرير طويل جداً (الحد الأقصى 400 يوم).'; end if;
end $$;

create function cafe.report_sales(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_tz text; v jsonb;
begin
  perform cafe_private.require_manager();
  perform cafe_private.check_range(p_from, p_to);
  select timezone into v_tz from cafe.settings where id = 1;
  with o as (select * from cafe.orders where created_at >= p_from and created_at < p_to),
  ok as (select * from o where status <> 'cancelled'),
  li as (select oi.* from cafe.order_items oi join ok on ok.id = oi.order_id)
  select jsonb_build_object(
    'summary', (select jsonb_build_object('orders', count(*), 'subtotal', coalesce(sum(subtotal), 0), 'discount', coalesce(sum(discount), 0),
        'service', coalesce(sum(service), 0), 'tax', coalesce(sum(tax), 0), 'revenue', coalesce(sum(total), 0), 'avg_order', coalesce(round(avg(total)), 0),
        'items_sold', (select coalesce(sum(qty), 0) from li), 'cancelled', (select count(*) from o where status = 'cancelled'),
        'avg_prep_min', round((extract(epoch from avg(ready_at - created_at)) / 60)::numeric, 1)) from ok),
    'by_day', (select coalesce(jsonb_agg(d order by d.day), '[]') from (select (created_at at time zone v_tz)::date as day, count(*) as orders, sum(total) as revenue from ok group by 1) d),
    'by_hour', (select coalesce(jsonb_agg(h order by h.hour), '[]') from (select extract(hour from created_at at time zone v_tz)::int as hour, count(*) as orders, sum(total) as revenue from ok group by 1) h),
    'top_items', (select coalesce(jsonb_agg(t order by t.qty desc), '[]') from (select item_name, sum(qty) as qty, sum(line_total) as revenue from li group by item_name order by sum(qty) desc limit 15) t),
    'by_category', (select coalesce(jsonb_agg(c order by c.revenue desc), '[]') from (select coalesce(category_name, '—') as category, sum(qty) as qty, sum(line_total) as revenue from li group by 1) c),
    'by_table', (select coalesce(jsonb_agg(t order by t.table_number), '[]') from (select table_number, count(*) as orders, sum(total) as revenue from ok group by 1) t)
  ) into v;
  return v;
end $$;

create function cafe.report_inventory(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform cafe_private.require_manager();
  perform cafe_private.check_range(p_from, p_to);
  return (select coalesce(jsonb_agg(r order by r.category, r.name), '[]') from (
    select mi.id, mi.name, c.name as category, mi.track_stock, mi.stock_qty as current_qty, mi.low_stock_threshold,
      mi.stock_qty - coalesce((select sum(change) from cafe.stock_movements m where m.item_id = mi.id and m.created_at >= p_from), 0) as opening_qty,
      mi.stock_qty - coalesce((select sum(change) from cafe.stock_movements m where m.item_id = mi.id and m.created_at >= p_to), 0) as closing_qty,
      coalesce(sum(m.change) filter (where m.reason = 'restock'), 0) as restocked,
      coalesce(-sum(m.change) filter (where m.reason = 'waste'), 0) as wasted,
      coalesce(sum(m.change) filter (where m.reason = 'adjust'), 0) as adjusted,
      coalesce(sum(m.change) filter (where m.reason = 'cancel'), 0) as returned,
      (select coalesce(sum(oi.qty), 0) from cafe.order_items oi join cafe.orders o on o.id = oi.order_id
        where oi.item_id = mi.id and o.status <> 'cancelled' and o.created_at >= p_from and o.created_at < p_to) as sold_qty
    from cafe.menu_items mi join cafe.categories c on c.id = mi.category_id
    left join cafe.stock_movements m on m.item_id = mi.id and m.created_at >= p_from and m.created_at < p_to
    group by mi.id, c.name) r);
end $$;

create function cafe.report_pnl(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform cafe_private.require_manager();
  perform cafe_private.check_range(p_from, p_to);
  return (
    with paid as (select * from cafe.orders where paid_at >= p_from and paid_at < p_to and status <> 'cancelled'),
    ex as (select * from cafe.expenses where spent_at >= p_from and spent_at < p_to and voided_at is null),
    unpaid as (select * from cafe.orders where paid_at is null and status <> 'cancelled' and created_at >= p_from and created_at < p_to)
    select jsonb_build_object(
      'revenue', (select coalesce(sum(total), 0) from paid), 'paid_orders', (select count(*) from paid),
      'cash', (select coalesce(sum(total), 0) from paid where payment_method = 'cash'), 'card', (select coalesce(sum(total), 0) from paid where payment_method = 'card'),
      'discounts', (select coalesce(sum(discount), 0) from paid), 'service', (select coalesce(sum(service), 0) from paid), 'tax', (select coalesce(sum(tax), 0) from paid),
      'expenses', (select coalesce(sum(amount), 0) from ex),
      'expenses_by_category', (select coalesce(jsonb_agg(e order by e.total desc), '[]') from (select category, sum(amount) as total, count(*) as count from ex group by category) e),
      'net_profit', (select coalesce(sum(total), 0) from paid) - (select coalesce(sum(amount), 0) from ex),
      'unpaid_count', (select count(*) from unpaid), 'unpaid_total', (select coalesce(sum(total), 0) from unpaid),
      'shifts', (select coalesce(jsonb_agg(x order by x.opened_at), '[]') from (
        select id, opened_at, closed_at, opening_cash, expected_cash, counted_cash, difference from cafe.shifts where opened_at >= p_from and opened_at < p_to) x)));
end $$;

-- ---------- الشبكة ----------
create function cafe.my_network_ip() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v inet := cafe_private.client_ip();
begin
  if not cafe_private.is_staff() then raise exception 'غير مصرّح.' using errcode = '42501'; end if;
  return jsonb_build_object('ip', host(v), 'suggested', case when v is null then null when family(v) = 4 then host(v) || '/32' else network(set_masklen(v, 64))::text end,
    'allowed_now', cafe_private.network_ok());
end $$;

create function cafe.set_wifi_lock(p_enabled boolean, p_networks text[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_nets cidr[] := '{}'; v_txt text;
begin
  perform cafe_private.require_till();
  if coalesce(cardinality(p_networks), 0) > 10 then raise exception 'الحد الأقصى 10 عناوين.'; end if;
  foreach v_txt in array coalesce(p_networks, '{}') loop
    v_txt := btrim(v_txt);
    continue when v_txt = '';
    begin v_nets := v_nets || network(v_txt::inet)::cidr;
    exception when others then raise exception 'العنوان "%" غير صالح. مثال صحيح: 185.12.34.56', v_txt; end;
  end loop;
  if p_enabled and cardinality(v_nets) = 0 then raise exception 'أضف عنوان شبكة واحد على الأقل قبل تفعيل القفل.'; end if;
  update cafe.settings set wifi_lock = coalesce(p_enabled, false), allowed_networks = (select coalesce(array_agg(distinct n), '{}') from unnest(v_nets) n) where id = 1;
  return (select jsonb_build_object('wifi_lock', wifi_lock, 'allowed_networks', allowed_networks) from cafe.settings where id = 1);
end $$;

-- ---------- بطاقة الأختام ----------
create function cafe_private.phone_key(p text) returns text language sql immutable set search_path = '' as $$
  select case when d ~ '^00' then substr(d, 3) when d ~ '^09[0-9]{8}$' then '963' || substr(d, 2) else d end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) s
$$;
create function cafe_private.name_key(p text) returns text language sql immutable set search_path = '' as $$
  select lower(btrim(regexp_replace(translate(regexp_replace(coalesce(p, ''), '[ًٌٍَُِّْـ]', '', 'g'), 'أإآٱةى', 'ااااهي'), '\s+', ' ', 'g')))
$$;
create function cafe_private.card_json(c cafe.loyalty_cards, p_staff boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('code', c.code, 'name', c.name, 'stamps', c.stamps, 'needed', s.stamps_needed, 'reward', s.reward,
      'rewards_redeemed', c.rewards_redeemed, 'active', s.active, 'note', s.card_note, 'cafe', (select cafe_name from cafe.settings where id = 1))
    || case when p_staff then jsonb_build_object('phone', c.phone, 'last_stamp_at', c.last_stamp_at) else '{}'::jsonb end
  from cafe.loyalty_settings s where s.id = 1
$$;
create function cafe_private.create_card(p_name text, p_phone text, p_staff uuid) returns cafe.loyalty_cards
language plpgsql volatile security definer set search_path = '' as $$
declare
  s cafe.loyalty_settings; c cafe.loyalty_cards; b bytea; v_code text;
  v_name text := btrim(coalesce(p_name, '')); v_phone text := cafe_private.phone_key(p_phone);
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  select * into s from cafe.loyalty_settings where id = 1;
  if not s.active then raise exception 'بطاقة الولاء غير متاحة حالياً.'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 60 then raise exception 'اكتب الاسم (حرفين على الأقل).'; end if;
  if v_phone !~ '^[0-9]{7,15}$' then raise exception 'رقم الجوال غير صحيح. اكتبه مع رمز الدولة أو يبدأ بـ 09.'; end if;
  if exists (select 1 from cafe.loyalty_cards where phone = v_phone) then
    raise exception 'هذا الرقم عنده بطاقة من قبل. اكبس «عندي بطاقة» واكتب نفس اسمك ورقمك.';
  end if;
  -- رمز عشوائي من بايتات معرّف عشوائي (بدون البايتين الثابتين)
  b := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
  select string_agg(substr(abc, (get_byte(b, i) % 32) + 1, 1), '' order by n) into v_code
    from unnest(array[0,1,2,3,4,5,9,10,11,12]) with ordinality u(i, n);
  insert into cafe.loyalty_cards (code, name, phone, stamps, last_stamp_at)
  values (v_code, v_name, v_phone, s.welcome_stamps, case when s.welcome_stamps > 0 then now() end) returning * into c;
  insert into cafe.loyalty_events (card_id, kind, amount, staff_id) values (c.id, 'join', 0, p_staff);
  return c;
end $$;
create function cafe_private.staff_card(p_code text) returns cafe.loyalty_cards
language plpgsql volatile security definer set search_path = '' as $$
declare c cafe.loyalty_cards;
begin
  perform cafe_private.require_till();
  select * into c from cafe.loyalty_cards where code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found then raise exception 'البطاقة غير موجودة.'; end if;
  return c;
end $$;

create function cafe.loyalty_card(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c cafe.loyalty_cards;
begin
  if coalesce(p_code, '') !~ '^[A-HJ-NP-Z2-9]{10}$' then return null; end if;
  select * into c from cafe.loyalty_cards where code = p_code;
  if not found then return null; end if;
  return cafe_private.card_json(c, false);
end $$;

create function cafe.loyalty_join(p_name text, p_phone text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not cafe_private.network_ok() then raise exception 'التسجيل متاح من شبكة واي فاي الكافيه.'; end if;
  if not (select allow_signup from cafe.loyalty_settings where id = 1) then
    raise exception 'التسجيل من الجوال متوقف حالياً. اطلب من الكاشير يعملك بطاقة.';
  end if;
  perform pg_advisory_xact_lock(hashtext('cafe.loyalty_join'));
  if (select count(*) from cafe.loyalty_cards where created_at > now() - interval '1 minute') >= 20 then
    raise exception 'ضغط كبير حالياً، جرّب بعد دقيقة.';
  end if;
  return cafe_private.card_json(cafe_private.create_card(p_name, p_phone, null), false);
end $$;

create function cafe.loyalty_recover(p_name text, p_phone text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c cafe.loyalty_cards; v_phone text := cafe_private.phone_key(p_phone);
  v_msg constant text := 'الاسم أو الرقم ما بيطابقوا بطاقة مسجّلة. اكتبهم متل أول مرة سجّلت، أو اطلب من الكاشير.';
begin
  if char_length(btrim(coalesce(p_name, ''))) < 2 then return jsonb_build_object('error', 'اكتب اسمك متل ما سجّلته.'); end if;
  if v_phone !~ '^[0-9]{7,15}$' then return jsonb_build_object('error', 'رقم الجوال غير صحيح.'); end if;
  perform pg_advisory_xact_lock(hashtext('cafe.recover' || v_phone));
  delete from cafe_private.recover_fails where at < now() - interval '1 day';
  if (select count(*) from cafe_private.recover_fails where phone = v_phone and at > now() - interval '1 hour') >= 5
     or (select count(*) from cafe_private.recover_fails where at > now() - interval '1 minute') >= 30 then
    return jsonb_build_object('error', 'محاولات كتيرة. جرّب بعد ساعة، أو اطلب من الكاشير يرجّعلك بطاقتك.');
  end if;
  select * into c from cafe.loyalty_cards where phone = v_phone;
  if not found or cafe_private.name_key(c.name) <> cafe_private.name_key(p_name) then
    insert into cafe_private.recover_fails (phone) values (v_phone);
    return jsonb_build_object('error', v_msg);   -- نفس الرسالة بالحالتين: ما منكشف إذا الرقم مسجّل
  end if;
  delete from cafe_private.recover_fails where phone = v_phone;
  return cafe_private.card_json(c, false);
end $$;

create function cafe.loyalty_staff_create(p_name text, p_phone text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c cafe.loyalty_cards;
begin
  perform cafe_private.require_till();
  c := cafe_private.create_card(p_name, p_phone, auth.uid());
  perform cafe_private.audit('بطاقة ولاء جديدة', c.name);
  return cafe_private.card_json(c, true);
end $$;

create function cafe.loyalty_find(p_query text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare q text := upper(btrim(coalesce(p_query, ''))); v_code text; d text;
begin
  perform cafe_private.require_till();
  v_code := replace(q, '-', '');
  d := cafe_private.phone_key(q);
  return (select coalesce(jsonb_agg(cafe_private.card_json(c, true)), '[]') from (
    select * from cafe.loyalty_cards x
     where case when q = '' then true
                when v_code ~ '^[A-HJ-NP-Z2-9]{10}$' then x.code = v_code
                when d ~ '^[0-9]{4,}$' then right(x.phone, char_length(d)) = d
                else strpos(cafe_private.name_key(x.name), cafe_private.name_key(q)) > 0 end
     order by coalesce(x.last_stamp_at, x.created_at) desc limit 30) c);
end $$;

create function cafe.loyalty_stamp(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c cafe.loyalty_cards; s cafe.loyalty_settings; v_today int;
begin
  c := cafe_private.staff_card(p_code);
  select * into s from cafe.loyalty_settings where id = 1;
  if not s.active then raise exception 'بطاقة الولاء متوقفة من الإعدادات.'; end if;
  if s.daily_limit > 0 then
    select coalesce(sum(case kind when 'stamp' then amount else -amount end), 0) into v_today from cafe.loyalty_events
     where card_id = c.id and kind in ('stamp', 'unstamp') and (created_at at time zone 'Asia/Damascus')::date = (now() at time zone 'Asia/Damascus')::date;
    if v_today >= s.daily_limit then raise exception 'وصلت البطاقة لحد اليوم (% أختام).', s.daily_limit; end if;
  end if;
  update cafe.loyalty_cards set stamps = least(stamps + 1, 100), last_stamp_at = now() where id = c.id returning * into c;
  insert into cafe.loyalty_events (card_id, kind, amount, staff_id) values (c.id, 'stamp', 1, auth.uid());
  perform cafe_private.audit('ختم ولاء', c.name, format('%s/%s', c.stamps, s.stamps_needed));
  return cafe_private.card_json(c, true);
end $$;

create function cafe.loyalty_unstamp(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c cafe.loyalty_cards;
begin
  c := cafe_private.staff_card(p_code);
  if c.stamps < 1 then raise exception 'لا يوجد ختم للتراجع عنه.'; end if;
  update cafe.loyalty_cards set stamps = stamps - 1 where id = c.id returning * into c;
  insert into cafe.loyalty_events (card_id, kind, amount, staff_id) values (c.id, 'unstamp', 1, auth.uid());
  perform cafe_private.audit('تراجع عن ختم', c.name, c.stamps::text);
  return cafe_private.card_json(c, true);
end $$;

create function cafe.loyalty_redeem(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c cafe.loyalty_cards; s cafe.loyalty_settings;
begin
  c := cafe_private.staff_card(p_code);
  select * into s from cafe.loyalty_settings where id = 1;
  if c.stamps < s.stamps_needed then raise exception 'باقي % أختام قبل الهدية.', s.stamps_needed - c.stamps; end if;
  update cafe.loyalty_cards set stamps = stamps - s.stamps_needed, rewards_redeemed = rewards_redeemed + 1 where id = c.id returning * into c;
  insert into cafe.loyalty_events (card_id, kind, amount, staff_id) values (c.id, 'redeem', s.stamps_needed, auth.uid());
  perform cafe_private.audit('تسليم هدية ولاء', c.name, s.reward);
  return cafe_private.card_json(c, true);
end $$;

create function cafe.loyalty_save_settings(p_needed int, p_reward text, p_welcome int, p_limit int, p_note text, p_active boolean, p_signup boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform cafe_private.require_manager();
  if p_needed is null or p_needed < 2 or p_needed > 30 then raise exception 'عدد الأختام بين 2 و 30.'; end if;
  if char_length(btrim(coalesce(p_reward, ''))) not between 1 and 60 then raise exception 'اكتب الهدية (حتى 60 حرف).'; end if;
  if coalesce(p_welcome, 0) not between 0 and 5 or coalesce(p_limit, 0) not between 0 and 20 or char_length(coalesce(p_note, '')) > 200 then
    raise exception 'قيم الإعدادات غير صالحة.';
  end if;
  update cafe.loyalty_settings set stamps_needed = p_needed, reward = btrim(p_reward), welcome_stamps = coalesce(p_welcome, 0),
    daily_limit = coalesce(p_limit, 0), card_note = btrim(coalesce(p_note, '')), active = coalesce(p_active, true), allow_signup = coalesce(p_signup, true) where id = 1;
  perform cafe_private.audit('تعديل إعدادات الولاء', p_reward, format('%s أختام', p_needed));
end $$;

create function cafe.loyalty_edit_card(p_code text, p_name text, p_phone text, p_stamps int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c cafe.loyalty_cards; v_name text := btrim(coalesce(p_name, '')); v_phone text := cafe_private.phone_key(p_phone); v_old int;
begin
  perform cafe_private.require_manager();
  c := cafe_private.staff_card(p_code);
  if char_length(v_name) not between 2 and 60 or v_phone !~ '^[0-9]{7,15}$' or p_stamps is null or p_stamps not between 0 and 100 then
    raise exception 'بيانات البطاقة غير صالحة.';
  end if;
  v_old := c.stamps;
  update cafe.loyalty_cards set name = v_name, phone = v_phone, stamps = p_stamps where id = c.id returning * into c;
  perform cafe_private.audit('تعديل بطاقة ولاء', c.name, format('الأختام %s ← %s', v_old, p_stamps));
  return cafe_private.card_json(c, true);
exception when unique_violation then raise exception 'الرقم مستعمل ببطاقة تانية.';
end $$;

-- ---------- تحديث فوري لصفحة المنيو (إشارة بلا بيانات) ----------
create function cafe_private.notify_menu() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('table', tg_table_name), 'changed', 'menu-updates', false);
  return null;
exception when others then return null;
end $$;
create trigger z_notify after insert or update or delete on cafe.categories for each statement execute function cafe_private.notify_menu();
create trigger z_notify after insert or update or delete on cafe.offers     for each statement execute function cafe_private.notify_menu();
create trigger z_notify after insert or update or delete on cafe.events     for each statement execute function cafe_private.notify_menu();
create trigger z_notify after update on cafe.settings                      for each statement execute function cafe_private.notify_menu();
create trigger z_notify after update on cafe.menu_style                    for each statement execute function cafe_private.notify_menu();
create trigger z_notify_ins_del after insert or delete on cafe.menu_items  for each statement execute function cafe_private.notify_menu();
create trigger z_notify_upd after update on cafe.menu_items for each row when (
     old.sold_out is distinct from new.sold_out or old.price is distinct from new.price or old.name is distinct from new.name
  or old.name_en is distinct from new.name_en or old.category_id is distinct from new.category_id or old.sort is distinct from new.sort)
  execute function cafe_private.notify_menu();

-- =============================================================
-- الصلاحيات: نسحب كل شي ثم نمنح المطلوب فقط
-- =============================================================
revoke all on all tables in schema cafe, cafe_private from public, anon, authenticated;
revoke all on all functions in schema cafe, cafe_private from public, anon, authenticated;
revoke all on all sequences in schema cafe, cafe_private from public, anon, authenticated;
alter default privileges in schema cafe revoke execute on functions from public;
alter default privileges in schema cafe_private revoke execute on functions from public;

grant all on all tables in schema cafe to service_role;
grant all on all sequences in schema cafe to service_role;

do $$
declare t text;
begin
  foreach t in array array['settings','profiles','categories','menu_items','cafe_tables','offers','events','menu_style','shifts','orders',
    'order_items','stock_movements','expenses','cancel_requests','audit_log','employees','salary_payments','loyalty_settings','loyalty_cards','loyalty_events'] loop
    execute format('alter table cafe.%I enable row level security', t);
  end loop;
end $$;
alter table cafe_private.recover_fails enable row level security;

-- دوال تحتاجها السياسات
grant execute on function cafe_private.role(), cafe_private.is_staff(), cafe_private.is_manager(), cafe_private.is_till() to authenticated;
grant execute on function cafe_private.network_ok(), cafe_private.client_ip(), cafe_private.category_active(bigint) to anon, authenticated;

-- ما يقرؤه الزبون
grant select (id, name, sort) on cafe.categories to anon;
grant select (id, category_id, name, name_en, description, price, image_url, sort, sold_out) on cafe.menu_items to anon;
grant select (id, title, description, discount_type, discount_value, item_id, category_id, starts_at, ends_at) on cafe.offers to anon;
grant select (id, title, description, starts_at, ends_at) on cafe.events to anon;
grant select (tape_speed, tape_color, tape_bright, tape_glow) on cafe.menu_style to anon;

-- الموظفون: القراءة (السياسات تحدد من يرى ماذا)
grant select on cafe.settings, cafe.profiles, cafe.categories, cafe.menu_items, cafe.cafe_tables, cafe.offers, cafe.events, cafe.menu_style,
  cafe.shifts, cafe.orders, cafe.order_items, cafe.stock_movements, cafe.expenses, cafe.cancel_requests, cafe.audit_log, cafe.employees,
  cafe.salary_payments, cafe.loyalty_settings, cafe.loyalty_cards, cafe.loyalty_events to authenticated;
-- الكتابة المباشرة المسموحة فقط (الطلبات والمال والمخزون والولاء عبر الدوال حصراً)
grant update (cafe_name, currency, tax_percent, service_percent, late_minutes, tagline, about, address, phone, opening_hours) on cafe.settings to authenticated;
grant update (full_name, role) on cafe.profiles to authenticated;
grant insert, update, delete on cafe.categories, cafe.cafe_tables, cafe.offers, cafe.events to authenticated;
grant insert (category_id, name, name_en, description, price, image_url, available, track_stock, low_stock_threshold, sort),
      update (category_id, name, name_en, description, price, image_url, available, track_stock, low_stock_threshold, sort),
      delete on cafe.menu_items to authenticated;
grant update (tape_speed, tape_color, tape_bright, tape_glow) on cafe.menu_style to authenticated;
grant insert (name, job, phone, shift_hours, salary, pay_day, hired_at, note, active),
      update (name, job, phone, shift_hours, salary, pay_day, hired_at, note, active) on cafe.employees to authenticated;

-- ---------- السياسات ----------
create policy anon_read on cafe.categories for select to anon using (active and cafe_private.network_ok());
create policy anon_read on cafe.menu_items for select to anon using (cafe_private.category_active(category_id) and cafe_private.network_ok());
create policy anon_read on cafe.offers for select to anon using (active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()) and cafe_private.network_ok());
create policy anon_read on cafe.events for select to anon using (active and (ends_at is null or ends_at > now()) and cafe_private.network_ok());
create policy anon_read on cafe.menu_style for select to anon using (true);

do $$
declare t text;
begin
  foreach t in array array['settings','categories','menu_items','cafe_tables','offers','events','menu_style','orders','order_items'] loop
    execute format('create policy staff_read on cafe.%I for select to authenticated using ((select cafe_private.is_staff()))', t);
  end loop;
  foreach t in array array['shifts','expenses','stock_movements','cancel_requests','loyalty_settings','loyalty_cards','loyalty_events'] loop
    execute format('create policy till_read on cafe.%I for select to authenticated using ((select cafe_private.is_till()))', t);
  end loop;
  foreach t in array array['audit_log','employees','salary_payments'] loop
    execute format('create policy owner_read on cafe.%I for select to authenticated using ((select cafe_private.is_manager()))', t);
  end loop;
  foreach t in array array['categories','menu_items','cafe_tables','events'] loop
    execute format('create policy till_insert on cafe.%I for insert to authenticated with check ((select cafe_private.is_till()))', t);
    execute format('create policy till_update on cafe.%I for update to authenticated using ((select cafe_private.is_till())) with check ((select cafe_private.is_till()))', t);
    execute format('create policy till_delete on cafe.%I for delete to authenticated using ((select cafe_private.is_till()))', t);
  end loop;
end $$;

-- العروض: الكاشير للإعلانات فقط، وخصومات الأسعار لصاحب المحل
create policy offers_insert on cafe.offers for insert to authenticated
  with check ((select cafe_private.is_manager()) or ((select cafe_private.is_till()) and discount_type = 'none'));
create policy offers_update on cafe.offers for update to authenticated
  using ((select cafe_private.is_manager()) or ((select cafe_private.is_till()) and discount_type = 'none'))
  with check ((select cafe_private.is_manager()) or ((select cafe_private.is_till()) and discount_type = 'none'));
create policy offers_delete on cafe.offers for delete to authenticated
  using ((select cafe_private.is_manager()) or ((select cafe_private.is_till()) and discount_type = 'none'));

create policy owner_update on cafe.settings for update to authenticated using ((select cafe_private.is_manager())) with check ((select cafe_private.is_manager()));
create policy till_update on cafe.menu_style for update to authenticated using ((select cafe_private.is_till())) with check ((select cafe_private.is_till()));
create policy self_or_owner_read on cafe.profiles for select to authenticated using (id = (select auth.uid()) or (select cafe_private.is_manager()));
create policy owner_update on cafe.profiles for update to authenticated using ((select cafe_private.is_manager())) with check ((select cafe_private.is_manager()));
create policy owner_insert on cafe.employees for insert to authenticated with check ((select cafe_private.is_manager()));
create policy owner_update on cafe.employees for update to authenticated using ((select cafe_private.is_manager())) with check ((select cafe_private.is_manager()));

-- دوال الزبون
grant execute on function cafe.menu_context(int), cafe.quote_order(jsonb), cafe.place_order(int, jsonb),
  cafe.loyalty_card(text), cafe.loyalty_join(text, text), cafe.loyalty_recover(text, text) to anon, authenticated;
-- دوال الموظفين (كل دالة بتتحقق من الدور جوّاها)
grant execute on function cafe.pos_create_order(text, int, jsonb), cafe.pay_order(bigint, text, bigint),
  cafe.set_order_status(bigint, cafe.order_status, text), cafe.mark_printed(bigint), cafe.delete_order(bigint, text),
  cafe.request_cancel(bigint, text), cafe.decide_cancel(bigint, boolean), cafe.adjust_stock(bigint, int, cafe.stock_reason, text),
  cafe.set_item_available(bigint, boolean), cafe.shift_summary(bigint), cafe.open_shift(bigint), cafe.close_shift(bigint, text),
  cafe.add_expense(text, bigint, text, boolean, timestamptz), cafe.void_expense(bigint, text),
  cafe.pay_salary(bigint, text, text, bigint, boolean, text), cafe.void_salary(bigint, text),
  cafe.report_sales(timestamptz, timestamptz), cafe.report_inventory(timestamptz, timestamptz), cafe.report_pnl(timestamptz, timestamptz),
  cafe.my_network_ip(), cafe.set_wifi_lock(boolean, text[]),
  cafe.loyalty_staff_create(text, text), cafe.loyalty_find(text), cafe.loyalty_stamp(text), cafe.loyalty_unstamp(text),
  cafe.loyalty_redeem(text), cafe.loyalty_save_settings(int, text, int, int, text, boolean, boolean),
  cafe.loyalty_edit_card(text, text, text, int) to authenticated;

-- التحديث اللحظي للطلبات
alter publication supabase_realtime add table cafe.orders, cafe.order_items, cafe.cancel_requests;

-- =============================================================
-- Daily Dose — dd_0007: نقل بيانات الموقع الحالي إلى النظام الجديد
-- قابلة لإعادة التشغيل (بتضيف الجديد وبتحدّث الأسعار والتوفر). ما بتحذف ولا بتعدّل شي بالجداول القديمة.
-- ترتيب الأصناف: نفس ترتيب المنيو المعتمد.
-- =============================================================
create or replace function cafe_private.menu_key(p text) returns text language sql immutable set search_path = '' as $$
  select lower(regexp_replace(replace(coalesce(p, ''), '&', 'و'), '\s+', '', 'g'))
$$;

create or replace function cafe_private.import_old() returns jsonb
language plpgsql volatile security definer set search_path = '' as $fn$
declare r record; v_cat bigint; v_item bigint; v_rank int; v_ar text; v_en text; v_n int := 0;
begin
  -- الأقسام بترتيبها
  for r in select name, row_number() over (order by id::text) as n from public.categories order by id::text loop
    if not exists (select 1 from cafe.categories where name = btrim(r.name)) then
      insert into cafe.categories (name, sort) values (btrim(r.name), r.n);
    end if;
  end loop;

  for r in select p.*, c.name as cat from public.products p join public.categories c on c.id = p.category_id order by p.created_at, p.name loop
    if position('/' in r.name) > 0 then
      v_en := nullif(btrim(split_part(r.name, '/', 1)), '');
      v_ar := coalesce(nullif(btrim(substr(r.name, position('/' in r.name) + 1)), ''), btrim(r.name));
    else v_ar := btrim(r.name); v_en := null; end if;
    select id into v_cat from cafe.categories where name = btrim(r.cat);
    select m.rank into v_rank from (values
    ('قهوةتركية', 1),
    ('turkishcoffee', 1),
    ('ميلو', 2),
    ('milo', 2),
    ('نسكافيهجولدوكافيميت', 3),
    ('nescafegoldوcoffeemate', 3),
    ('نسكافيه3في1', 4),
    ('nescafe3in1', 4),
    ('نسكافيهجولدوحليب', 5),
    ('nescafegoldwithmilk', 5),
    ('اسبريسونسله', 6),
    ('nescafeespresso', 6),
    ('ميكاتو', 7),
    ('macchiato', 7),
    ('أمريكانو', 8),
    ('americano', 8),
    ('اسبريسودبل', 9),
    ('espressodoppio', 9),
    ('اسبريسولونقو', 10),
    ('espressolungo', 10),
    ('اسبريسوسنقل', 11),
    ('espressosingle', 11),
    ('زنجبيلوعسلمعبرتقال', 12),
    ('gingerوhoneywithorange', 12),
    ('زنجبيلوعسل', 13),
    ('gingerوhoney', 13),
    ('شايكرك', 14),
    ('karaktea', 14),
    ('شايأخضر', 15),
    ('greentea', 15),
    ('شايمعقرفة', 16),
    ('cinnamontea', 16),
    ('شايمعنعناع', 17),
    ('minttea', 17),
    ('شاي', 18),
    ('blacktea', 18),
    ('بابونج', 19),
    ('chamomile', 19),
    ('كمونوليمون', 20),
    ('cuminوlemon', 20),
    ('زهوراتشامية', 21),
    ('chamomileflowers', 21),
    ('كابتشينوكراميل', 22),
    ('cappuccinocaramel', 22),
    ('كابتشينوبندق', 23),
    ('cappuccinohazelnut', 23),
    ('كابتشينوفانيلا', 24),
    ('cappuccinovanilla', 24),
    ('كابتشينو', 25),
    ('cappuccino', 25),
    ('هوتشوكلتأفترإيت', 26),
    ('hotchocolateaftereight', 26),
    ('هوتشوكلتسبايسي', 27),
    ('hotchocolatespicy', 27),
    ('هوتشوكلتلوتس', 28),
    ('hotchocolatelotus', 28),
    ('هوتشوكلت', 29),
    ('hotchocolate', 29),
    ('جيلاتوكافي', 30),
    ('gelatocoffee', 30),
    ('بيستاشيولاتيه', 31),
    ('pistachiolatte', 31),
    ('موكالاتيه', 32),
    ('mochalatte', 32),
    ('لوتسلاتيه', 33),
    ('lotuslatte', 33),
    ('بندقلاتيه', 34),
    ('hazelnutlatte', 34),
    ('كراميللاتيه', 35),
    ('caramellatte', 35),
    ('سبانشلاتيه', 36),
    ('spanishlatte', 36),
    ('سنيكرزلاتيه', 37),
    ('snickerslatte', 37),
    ('كلاسيكلاتيه', 38),
    ('classiclatte', 38),
    ('ايسامريكانو', 39),
    ('icedamericano', 39),
    ('ايسكافيسنيكرز', 40),
    ('icedcoffeesnickers', 40),
    ('آيسبندق', 41),
    ('icedhazelnut', 41),
    ('ايسسبانشلاتيه', 42),
    ('icedspanishlatte', 42),
    ('أيسكراميل', 43),
    ('icedcaramel', 43),
    ('آيسموكالاتيه', 44),
    ('icedmochalatte', 44),
    ('آيسكلاسيك', 45),
    ('icedclassic', 45),
    ('فرابأوريو', 46),
    ('frappeoreo', 46),
    ('فرابكراميل', 47),
    ('frappecaramel', 47),
    ('فرابموكا', 48),
    ('frappemocha', 48),
    ('فرابديليدوز', 49),
    ('frappedailydose', 49),
    ('موهيتومسكه', 50),
    ('mohitomusk', 50),
    ('موهيتوديليدوز', 51),
    ('mohitodailydose', 51),
    ('موهيتوكلاسيك', 52),
    ('mohitoclassic', 52),
    ('موهيتوبلوبيري', 53),
    ('mohitoblueberry', 53),
    ('موهيتوستروبيري', 54),
    ('mohitostrawberry', 54),
    ('آيستيستروبيري', 55),
    ('iceteastrawberry', 55),
    ('آيستيدراق', 56),
    ('iceteapeach', 56),
    ('اينيرجيباشنفروت', 57),
    ('energypassionfruit', 57),
    ('اينيرجيبلو', 58),
    ('energyblue', 58),
    ('اينيرجيميكسبيري', 59),
    ('energymixberry', 59),
    ('سموذيهاشتاقبلو', 60),
    ('smoothiehashtagblue', 60),
    ('سموذيبلوليمون', 61),
    ('smoothiebluelemon', 61),
    ('ميلكشيكسنيكرز', 62),
    ('milkshakesnickers', 62),
    ('شيكديليدوز', 63),
    ('dailydoseshake', 63),
    ('ميلكشيكلوتس', 64),
    ('milkshakelotus', 64),
    ('ميلكشيكأوريو', 65),
    ('milkshakeoreo', 65),
    ('ميلكشيكفريز', 66),
    ('milkshakestrawberry', 66),
    ('ميلكشيكفانيلا', 67),
    ('milkshakevanilla', 67),
    ('ميلكشيكنوتيلا', 68),
    ('milkshakenutella', 68),
    ('ميلكشيكشوكولا', 69),
    ('milkshakechocolate', 69),
    ('بلوبينا', 70),
    ('bluepina', 70),
    ('بيناكولادادوز', 71),
    ('pinacoladadose', 71),
    ('بلوكلادا', 72),
    ('bluecolada', 72),
    ('بيناكولادافراولة', 73),
    ('pinacoladastrawberry', 73),
    ('موزوحليبمانغا', 74),
    ('bananamilkmango', 74),
    ('تانغومانغو', 75),
    ('tangomango', 75),
    ('فواكه', 76),
    ('fruitscocktail', 76),
    ('فريزمانغا', 77),
    ('frazsوmango', 77),
    ('كوكتيلفريزوأناناس', 78),
    ('cocktailfrazsوpineapple', 78),
    ('كوكتيلمانغا', 79),
    ('cocktailmango', 79),
    ('كوكتيلفريز', 80),
    ('cocktailfrazs', 80),
    ('كوكتيلديليدوز', 81),
    ('cocktaildailydose', 81),
    ('موزوحليب', 82),
    ('bananamilk', 82),
    ('أفوكادو', 83),
    ('avocado', 83),
    ('موزوحليبشوكولا', 84),
    ('bananamilkchocolate', 84),
    ('موزوحليبوفريز', 85),
    ('bananamilkstrawberry', 85),
    ('عصيركيويوأناناس', 86),
    ('kiwiوpineapplejuice', 86),
    ('عصيركيوي', 87),
    ('kiwijuice', 87),
    ('عصيرليمونوبرتقال', 88),
    ('lemonوorangejuice', 88),
    ('عصيرليمون', 89),
    ('lemonjuice', 89),
    ('عصيربرتقال', 90),
    ('orangejuice', 90),
    ('عصيربولو', 91),
    ('polojuice', 91),
    ('عصيرتوتوكرز', 92),
    ('berryوcherryjuice', 92),
    ('عصيرفريزوأناناس', 93),
    ('strawberryوpineapplejuice', 93),
    ('عصيرفريزومنغا', 94),
    ('strawberryوmangojuice', 94),
    ('عصيرأناناس', 95),
    ('pineapplejuice', 95),
    ('عصيرمانغا', 96),
    ('mangojuice', 96),
    ('عصيرتوت', 97),
    ('berryjuice', 97),
    ('عصيرفريز', 98),
    ('strawberryjuice', 98),
    ('بانكيك', 99),
    ('pancake', 99),
    ('بانكيكفواكه', 100),
    ('pancakefruits', 100),
    ('بانكيكميكس', 101),
    ('pancakemix', 101),
    ('بانكيكلوتس', 102),
    ('pancakelotus', 102),
    ('وافلبستاشيو', 103),
    ('wafflepistachio', 103),
    ('وافلفواكه', 104),
    ('wafflefruits', 104),
    ('وافلميكس', 105),
    ('wafflemix', 105),
    ('وافللوتس', 106),
    ('wafflelotus', 106),
    ('وافلشوكلا', 107),
    ('wafflechocolate', 107),
    ('براونيز', 108),
    ('brownies', 108),
    ('براونيزفوتشيني', 109),
    ('browniesfettuccine', 109),
    ('كريبفوتشينيبستاشيو', 110),
    ('crepefettuccinepistachio', 110),
    ('كريبميكس', 111),
    ('crepemix', 111),
    ('كريببستاشيو', 112),
    ('crepepistachio', 112),
    ('كريبفواكه', 113),
    ('crepefruits', 113),
    ('كريباوريو', 114),
    ('crepeoreo', 114),
    ('كريبلوتس', 115),
    ('crepelotus', 115),
    ('كريبشوكولا', 116),
    ('crepechocolate', 116),
    ('أركيلةلوف', 117),
    ('shishalove', 117),
    ('أركيلةعنبونعنع', 118),
    ('shishagrapeوmint', 118),
    ('أركيلةبولو', 119),
    ('shishabolu', 119),
    ('أركيلةكاندي', 120),
    ('shishacandy', 120),
    ('أركيلةبلوبيري', 121),
    ('shishablueberry', 121),
    ('أركيلةمسكهوقرفه', 122),
    ('shishamuskوcinnamon', 122),
    ('أركيلةمسكهونعنع', 123),
    ('shishamuskوmint', 123),
    ('أركيلةنخله', 124),
    ('shishanakhla', 124),
    ('أركيلةفاخر', 125),
    ('shishafakher', 125)
    ) m(k, rank) where m.k in (cafe_private.menu_key(v_ar), cafe_private.menu_key(v_en))
      order by (m.k = cafe_private.menu_key(v_ar)) desc limit 1;
    select id into v_item from cafe.menu_items where category_id = v_cat and name = left(v_ar, 80);
    if v_item is null then
      insert into cafe.menu_items (category_id, name, name_en, price, image_url, available, sort)
      values (v_cat, left(v_ar, 80), left(v_en, 80), greatest(0, round(r.price))::bigint,
              case when r.image_url ~ '^https://[^\s"''<>]+$' and char_length(r.image_url) <= 500 then r.image_url end,
              coalesce(r.is_available, true), coalesce(v_rank, 100000));
    else
      update cafe.menu_items set price = greatest(0, round(r.price))::bigint, available = coalesce(r.is_available, true), name_en = left(v_en, 80) where id = v_item;
    end if;
    v_n := v_n + 1;
  end loop;

  insert into cafe.cafe_tables (number)
    select distinct table_number from public.tables where table_number between 1 and 999
    on conflict (number) do nothing;

  insert into cafe.offers (title, discount_type, active)
    select left(btrim(p.title), 200), 'none', coalesce(p.is_active, false) from public.promotions p
    where btrim(coalesce(p.title, '')) <> '' and not exists (select 1 from cafe.offers o where o.title = left(btrim(p.title), 200));

  insert into cafe.events (title, description, starts_at)
    select left(btrim(e.event_title), 80), left(e.description, 300), (e.event_date + time '12:00') at time zone 'Asia/Damascus'
    from public.events e where btrim(coalesce(e.event_title, '')) <> ''
      and not exists (select 1 from cafe.events x where x.title = left(btrim(e.event_title), 80));

  update cafe.menu_style c set tape_speed = m.tape_speed, tape_color = lower(m.tape_color), tape_bright = m.tape_bright, tape_glow = m.tape_glow
    from public.menu_style m where c.id = 1;

  update cafe.settings c set wifi_lock = coalesce(s.wifi_tracking_enabled, false),
      allowed_networks = case when s.allowed_ip ~ '^[0-9]{1,3}(\.[0-9]{1,3}){3}$' then array[(s.allowed_ip || '/32')::cidr] else '{}'::cidr[] end
    from public.restaurant_settings s where c.id = 1;
  update cafe.settings set phone = coalesce(phone, '0962375457'), opening_hours = coalesce(opening_hours, '9 صباحًا – 12 منتصف الليل'),
    about = coalesce(about, 'مشروبات مميزة، حلويات طازجة، وأجواء مريحة.') where id = 1;

  update cafe.loyalty_settings c set stamps_needed = l.stamps_needed, reward = l.reward, active = l.active, welcome_stamps = l.welcome_stamps,
      daily_limit = l.daily_limit, allow_signup = l.allow_signup, card_note = l.card_note
    from public.loyalty_settings l where c.id = 1;
  insert into cafe.loyalty_cards (code, name, phone, stamps, rewards_redeemed, last_stamp_at, created_at)
    select code, name, phone, stamps, rewards_redeemed, last_stamp_at, created_at from public.loyalty_cards
    on conflict do nothing;

  -- حساب الإدارة الحالي يصير «صاحب المحل» بنفس البريد وكلمة السر
  insert into cafe.profiles (id, full_name, role, email)
    select p.id, left(coalesce(nullif(btrim(p.full_name), ''), 'صاحب المحل'), 80), 'manager', u.email
    from public.profiles p join auth.users u on u.id = p.id where p.role = 'admin'
    on conflict (id) do nothing;

  return jsonb_build_object('products_read', v_n,
    'categories', (select count(*) from cafe.categories), 'items', (select count(*) from cafe.menu_items),
    'tables', (select count(*) from cafe.cafe_tables), 'offers', (select count(*) from cafe.offers),
    'owners', (select count(*) from cafe.profiles where role = 'manager'), 'unranked', (select count(*) from cafe.menu_items where sort = 100000));
end $fn$;
revoke all on function cafe_private.import_old(), cafe_private.menu_key(text) from public, anon, authenticated;

-- =============================================================
-- Daily Dose — dd_0008: نداء الكرسون/الفحم، ملخّص الواتساب (اختياري)، ومهلة ١٥ دقيقة للحذف
-- =============================================================

-- ---------- نداءات الزبون من الطاولة ----------
create table cafe.service_calls (
  id            bigint generated always as identity primary key,
  table_number  int not null,
  kind          text not null check (kind in ('waiter', 'charcoal')),
  created_at    timestamptz not null default now(),
  done_at       timestamptz,
  done_by       uuid references auth.users(id) on delete set null
);
create index service_calls_open_idx on cafe.service_calls(created_at desc) where done_at is null;
create index service_calls_done_by_idx on cafe.service_calls(done_by);
alter table cafe.service_calls enable row level security;
revoke all on cafe.service_calls from public, anon, authenticated;
grant all on cafe.service_calls to service_role;
grant select on cafe.service_calls to authenticated;
create policy staff_read on cafe.service_calls for select to authenticated using ((select cafe_private.is_staff()));

create function cafe.call_service(p_table int, p_kind text) returns text
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not cafe_private.network_ok() then raise exception 'هالخدمة متاحة من شبكة واي فاي الكافيه.'; end if;
  if p_kind is null or p_kind not in ('waiter', 'charcoal') then raise exception 'طلب غير صالح.'; end if;
  if not exists (select 1 from cafe.cafe_tables where number = p_table and active) then
    raise exception 'رقم الطاولة غير صالح. امسح رمز QR الموجود على طاولتك مرة أخرى.';
  end if;
  perform pg_advisory_xact_lock(hashtext('cafe.call_service'));
  if exists (select 1 from cafe.service_calls where table_number = p_table and kind = p_kind and done_at is null
             and created_at > now() - interval '5 minutes') then
    return 'pending';   -- النداء واصل وناطر
  end if;
  if (select count(*) from cafe.service_calls where table_number = p_table and created_at > now() - interval '1 minute') >= 3
     or (select count(*) from cafe.service_calls where created_at > now() - interval '1 minute') >= 30 then
    raise exception 'انبعتت نداءات كتيرة. انتظر دقيقة.';
  end if;
  insert into cafe.service_calls (table_number, kind) values (p_table, p_kind);
  return 'sent';
end $$;

create function cafe.resolve_call(p_id bigint) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not cafe_private.is_staff() then raise exception 'غير مصرّح.' using errcode = '42501'; end if;
  update cafe.service_calls set done_at = now(), done_by = auth.uid() where id = p_id and done_at is null;
end $$;

revoke all on function cafe.call_service(int, text), cafe.resolve_call(bigint) from public, anon, authenticated;
grant execute on function cafe.call_service(int, text) to anon, authenticated;
grant execute on function cafe.resolve_call(bigint) to authenticated;
alter publication supabase_realtime add table cafe.service_calls;

-- ---------- ملخّص اليوم عالواتساب (اختياري) ----------
alter table cafe.settings
  add column wa_summary boolean not null default false,
  add column owner_whatsapp text check (owner_whatsapp is null or owner_whatsapp ~ '^[0-9]{7,15}$');
grant update (wa_summary, owner_whatsapp) on cafe.settings to authenticated;

-- ---------- الحذف المباشر للكاشير: خلال ١٥ دقيقة فقط ----------
create or replace function cafe.delete_order(p_order_id bigint, p_reason text default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare o cafe.orders; v_reason text := 'حذف خلال ربع ساعة، قبل الجاهزية وقبل الفاتورة';
begin
  perform cafe_private.require_till();
  select * into o from cafe.orders where id = p_order_id for update;
  if not found or o.status = 'cancelled' then raise exception 'الطلب غير موجود أو محذوف من قبل.'; end if;
  if cafe_private.is_manager() then
    v_reason := cafe_private.need_reason(p_reason);
  else
    if o.status in ('ready', 'served') then raise exception 'الطلب صار جاهز: حذفه بدو موافقة صاحب المحل.' using errcode = '42501'; end if;
    if o.paid_at is not null then raise exception 'ممنوع حذف طلب مدفوع.' using errcode = '42501'; end if;
    if o.printed_at is not null then raise exception 'انطبعتله فاتورة: حذفه بدو موافقة صاحب المحل.' using errcode = '42501'; end if;
    if o.created_at < now() - interval '15 minutes' then
      raise exception 'مرّ أكتر من ربع ساعة: حذفه بدو موافقة صاحب المحل مع السبب.' using errcode = '42501';
    end if;
  end if;
  perform cafe_private.cancel_now(p_order_id, v_reason,
    case when cafe_private.is_manager() then (case when o.paid_at is null then 'حذف طلب (غير مدفوع)' else 'حذف طلب (مدفوع)' end) else 'حذف طلب' end, true);
  update cafe.cancel_requests set status = 'approved', decided_by = auth.uid(), decided_at = now() where order_id = p_order_id and status = 'pending';
end $$;

-- =============================================================
-- Daily Dose — dd_0009: تطبيق الكرسون وإشعارات الموبايل
-- الكرسون بيشوف نداءات الطاولات بس: لا طلبات ولا أسعار تتعدّل ولا مال.
-- =============================================================

-- «موظف الصالة والكاونتر» = صاحب المحل والكاشير والمطبخ (الكرسون خارجها)
create or replace function cafe_private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(cafe_private.role() in ('manager', 'cashier', 'kitchen'), false)
$$;
create function cafe_private.is_floor() returns boolean
language sql stable security definer set search_path = '' as $$ select cafe_private.role() is not null $$;
revoke all on function cafe_private.is_floor() from public, anon, authenticated;
grant execute on function cafe_private.is_floor() to authenticated;

drop policy staff_read on cafe.service_calls;
create policy floor_read on cafe.service_calls for select to authenticated using ((select cafe_private.is_floor()));
alter table cafe.service_calls add column pushed_at timestamptz;

create or replace function cafe.resolve_call(p_id bigint) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not cafe_private.is_floor() then raise exception 'غير مصرّح.' using errcode = '42501'; end if;
  update cafe.service_calls set done_at = now(), done_by = auth.uid() where id = p_id and done_at is null;
end $$;

-- تغيير حالة الطلب: الكرسون ممنوع
create or replace function cafe_private.guard_waiter_orders() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if cafe_private.role() = 'waiter' then raise exception 'حساب الكرسون للنداءات فقط.' using errcode = '42501'; end if;
  return new;
end $$;
revoke all on function cafe_private.guard_waiter_orders() from public, anon, authenticated;
create trigger orders_guard_waiter before update on cafe.orders for each row execute function cafe_private.guard_waiter_orders();

-- ---------- اشتراكات الإشعارات ----------
create table cafe.push_subscriptions (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  endpoint    text not null unique check (char_length(endpoint) <= 600),
  p256dh      text not null check (char_length(p256dh) between 20 and 200),
  auth        text not null check (char_length(auth) between 8 and 100),
  created_at  timestamptz not null default now()
);
create index push_subscriptions_user_idx on cafe.push_subscriptions(user_id);
-- مفاتيح الإشعارات: بتتولّد بالسيرفر وما بيقرأها غير دالة الإرسال (service_role)
create table cafe.push_keys (
  id          smallint primary key default 1 check (id = 1),
  public_key  text not null,
  private_key text not null
);
alter table cafe.push_subscriptions enable row level security;
alter table cafe.push_keys enable row level security;
revoke all on cafe.push_subscriptions, cafe.push_keys from public, anon, authenticated;
grant all on cafe.push_subscriptions, cafe.push_keys to service_role;
grant usage, select on all sequences in schema cafe to service_role;

create function cafe.save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not cafe_private.is_floor() then raise exception 'غير مصرّح.' using errcode = '42501'; end if;
  -- خدمات الإشعارات المعروفة فقط، حتى ما يقدر حدا يوجّه السيرفر لعنوان غريب
  if p_endpoint is null or p_endpoint !~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.apple\.com|notify\.windows\.com|push\.services\.mozilla\.com)/[^\s]+$' then
    raise exception 'هذا المتصفح غير مدعوم للإشعارات.';
  end if;
  insert into cafe.push_subscriptions (user_id, endpoint, p256dh, auth) values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  delete from cafe.push_subscriptions where user_id = auth.uid()
    and id not in (select id from cafe.push_subscriptions where user_id = auth.uid() order by created_at desc, id desc limit 5);
end $$;

create function cafe.remove_push(p_endpoint text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from cafe.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
end $$;

revoke all on function cafe.save_push(text, text, text), cafe.remove_push(text) from public, anon, authenticated;
grant execute on function cafe.save_push(text, text, text), cafe.remove_push(text) to authenticated;

-- =============================================================
-- Daily Dose — dd_0010: توجيه النداءات حسب وظيفة الموظف
-- الموظف بينربط بحساب دخول، وبيتحدد شو بيوصله: نداء الكرسون و/أو طلب الفحم.
-- حساب غير مربوط بموظف: الكرسون ← نداء الكرسون، الأراكيل ← الفحم، المدير والكاشير ← الاتنين.
-- =============================================================
alter table cafe.employees
  add column account_id    uuid references cafe.profiles(id) on delete set null,
  add column recv_waiter   boolean not null default false,
  add column recv_charcoal boolean not null default false;
create unique index employees_account_once on cafe.employees(account_id) where account_id is not null;
grant insert (account_id, recv_waiter, recv_charcoal), update (account_id, recv_waiter, recv_charcoal) on cafe.employees to authenticated;

create function cafe_private.call_kinds(p_user uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select array_remove(array[case when e.recv_waiter then 'waiter' end, case when e.recv_charcoal then 'charcoal' end], null)
       from cafe.employees e where e.account_id = p.id and e.active),
    case p.role::text when 'waiter' then array['waiter'] when 'shisha' then array['charcoal']
                      when 'manager' then array['waiter', 'charcoal'] when 'cashier' then array['waiter', 'charcoal'] else array[]::text[] end)
  from cafe.profiles p where p.id = p_user and p.active
$$;
-- المدير والكاشير والمطبخ بيشوفوا كل النداءات؛ موظفين الصالة بيشوفوا اللي إلهم بس
create function cafe_private.sees_call(p_kind text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(cafe_private.is_staff() or p_kind = any (cafe_private.call_kinds(auth.uid())), false)
$$;
revoke all on function cafe_private.call_kinds(uuid), cafe_private.sees_call(text) from public, anon, authenticated;
grant execute on function cafe_private.sees_call(text) to authenticated;

drop policy floor_read on cafe.service_calls;
create policy routed_read on cafe.service_calls for select to authenticated using (cafe_private.sees_call(kind));

create or replace function cafe.resolve_call(p_id bigint) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not cafe_private.is_floor() then raise exception 'غير مصرّح.' using errcode = '42501'; end if;
  update cafe.service_calls set done_at = now(), done_by = auth.uid()
    where id = p_id and done_at is null and cafe_private.sees_call(kind);
end $$;

create or replace function cafe_private.guard_waiter_orders() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if cafe_private.role()::text in ('waiter', 'shisha') then raise exception 'هذا الحساب للنداءات فقط.' using errcode = '42501'; end if;
  return new;
end $$;

create function cafe.my_call_kinds() returns text[]
language sql stable security definer set search_path = '' as $$ select coalesce(cafe_private.call_kinds(auth.uid()), array[]::text[]) $$;
revoke all on function cafe.my_call_kinds() from public, anon, authenticated;
grant execute on function cafe.my_call_kinds() to authenticated;

-- أجهزة لازم يوصلها إشعار هالنوع (لدالة الإرسال بالسيرفر فقط)
create function cafe.push_targets(p_kind text) returns table (id bigint, endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.endpoint, s.p256dh, s.auth from cafe.push_subscriptions s
  where p_kind = any (coalesce(cafe_private.call_kinds(s.user_id), array[]::text[]))
$$;
revoke all on function cafe.push_targets(text) from public, anon, authenticated;
grant execute on function cafe.push_targets(text) to service_role;

select cafe_private.import_old();
notify pgrst, 'reload schema';
commit;

-- النتيجة (لازم: 125 صنف، 4 أقسام، 26 طاولة، صاحب محل 1)
select (select count(*) from cafe.menu_items) as items, (select count(*) from cafe.categories) as categories,
       (select count(*) from cafe.cafe_tables) as tables, (select count(*) from cafe.offers) as offers,
       (select count(*) from cafe.profiles where role = 'manager') as owners;
