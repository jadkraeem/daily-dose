-- =========================================================
-- dd_0060: باب العمال — الدوام، والراتب، وقفل الشبكة، والإغلاق بعد الدوام، وفتح الحساب برمز، والبصمة
--   • صاحب المحل يولّد رمزاً، فيفتح العامل حسابه برقمه أو بريده ويضع رمزه السري. يرى صاحب المحل كل ذلك عدا كلمة السر.
--   • القفل الحقيقي هنا: cafe_private.door() داخل role() و sec()، فلا يفيد تجاوز الشاشة من الجهاز.
--   • كل المفاتيح مطفأة عند التطبيق (عدا التذكير والبصمة والقفل بالرمز)، فلا يتغيّر شيء على العمال الحاليين.
--   • كل الأوقات بتوقيت دمشق من ساعة الخادم.
-- =========================================================

create table if not exists cafe_private.duty_settings (
  id smallint primary key default 1 check (id = 1),
  net_lock boolean not null default false,    -- العمال من شبكة المحل فقط
  close_end boolean not null default false,   -- إغلاق التطبيق خارج الدوام
  remind boolean not null default true,       -- تنبيه قبل الدوام بربع ساعة
  bio boolean not null default true,          -- الدخول بالبصمة
  pin_lock boolean not null default true,     -- طلب الرمز أو البصمة عند فتح التطبيق
  grace_min int not null default 0 check (grace_min between 0 and 120),
  remind_min int not null default 15 check (remind_min between 5 and 120),
  nag boolean not null default true,          -- تكرار الإشعار حتى يستلم العامل الطلب
  nag_min int not null default 1 check (nag_min between 1 and 15),
  nag_max int not null default 10 check (nag_max between 1 and 30),
  nag_calls boolean not null default true,    -- نداءات الطاولات
  nag_parts boolean not null default true,    -- طلبات أقسامه (الأراكيل…)
  nag_kitchen boolean not null default true,  -- الطلبات التي لم يبدأ المطبخ تحضيرها
  push_must boolean not null default false,   -- لا يعمل التطبيق قبل تفعيل الإشعارات
  sound_must boolean not null default false,  -- لا يستطيع العامل إطفاء الصوت
  show_pay boolean not null default true,     -- يرى العامل راتبه
  updated_at timestamptz not null default now());
alter table cafe_private.part_lines add column if not exists seen_at timestamptz, add column if not exists nag_n int not null default 0, add column if not exists nag_at timestamptz;
create table if not exists cafe_private.nag_orders (order_id bigint primary key, n int not null default 0, at timestamptz not null default now());
alter table cafe_private.nag_orders enable row level security;
revoke all on cafe_private.nag_orders from public, anon, authenticated;
insert into cafe_private.duty_settings (id) values (1) on conflict do nothing;

create table if not exists cafe_private.duty_shifts (
  user_id uuid primary key references cafe.profiles(id) on delete cascade,
  t_from time, t_to time,
  days int[] not null default '{0,1,2,3,4,5,6}' check (days <@ array[0,1,2,3,4,5,6]),   -- 0 = الأحد
  strict boolean,                 -- يخضع للقفل والإغلاق؟ (null: العمال نعم، الكاشير لا)
  allow_until timestamptz,        -- سماح مؤقت من صاحب المحل
  updated_at timestamptz not null default now(),
  check ((t_from is null) = (t_to is null) and t_from is distinct from t_to or t_from is null and t_to is null));

create table if not exists cafe_private.duty_sent (user_id uuid not null references cafe.profiles(id) on delete cascade, shift_at timestamptz not null, primary key (user_id, shift_at));

create table if not exists cafe_private.account_reg (
  profile_id uuid primary key references cafe.profiles(id) on delete cascade,
  kind text not null check (kind in ('phone', 'email')),
  contact text not null,
  pin_hash text not null,
  pin_enc bytea not null,          -- مشفّر بمفتاح القاعدة، ويراه صاحب المحل وحده
  device text,
  registered_at timestamptz not null default now(),
  updated_at timestamptz not null default now());
create unique index if not exists account_reg_contact on cafe_private.account_reg (lower(contact));

create table if not exists cafe_private.bio_keys (
  id text primary key, user_id uuid not null references cafe.profiles(id) on delete cascade,
  kind text not null check (kind in ('web', 'app')), public_key text not null, counter bigint not null default 0,
  device text, created_at timestamptz not null default now(), last_used timestamptz);
create index if not exists bio_keys_user on cafe_private.bio_keys (user_id);
create table if not exists cafe_private.bio_challenges (id uuid primary key default gen_random_uuid(), challenge text not null, user_id uuid, created_at timestamptz not null default now());

alter table cafe_private.duty_settings enable row level security;
alter table cafe_private.duty_shifts enable row level security;
alter table cafe_private.duty_sent enable row level security;
alter table cafe_private.account_reg enable row level security;
alter table cafe_private.bio_keys enable row level security;
alter table cafe_private.bio_challenges enable row level security;
revoke all on cafe_private.duty_settings, cafe_private.duty_shifts, cafe_private.duty_sent, cafe_private.account_reg, cafe_private.bio_keys, cafe_private.bio_challenges from public, anon, authenticated;

-- ---------- الدوام ----------
-- مواعيد الدوام القريبة لحساب (من أمس حتى أسبوع)، والدوام الذي ينتهي بعد منتصف الليل يُحسب لليوم التالي
create or replace function cafe_private.duty_windows(p_user uuid) returns table (s timestamptz, e timestamptz)
language sql stable security definer set search_path to '' as $$
  select (d + x.t_from) at time zone 'Asia/Damascus', (d + x.t_to + case when x.t_to <= x.t_from then interval '1 day' else interval '0' end) at time zone 'Asia/Damascus'
    from cafe_private.duty_shifts x
    cross join lateral (select (now() at time zone 'Asia/Damascus')::date + g as d from generate_series(-1, 7) g) q
   where x.user_id = p_user and x.t_from is not null and extract(dow from d)::int = any (x.days) $$;

/** خارج الدوام الآن؟ (فقط إذا كان الإغلاق مفعّلاً وللحساب دوام محدد). يفتح قبل الموعد بنصف ساعة */
create or replace function cafe_private.off_duty(p_user uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select coalesce((select s.close_end and coalesce(x.strict, p.role::text <> 'cashier') and x.t_from is not null and not coalesce(x.allow_until > now(), false)
      and not exists (select 1 from cafe_private.duty_windows(p.id) w where now() >= w.s - interval '30 minutes' and now() < w.e + make_interval(mins => s.grace_min))
    from cafe.profiles p join cafe_private.duty_shifts x on x.user_id = p.id cross join cafe_private.duty_settings s
   where p.id = p_user and p.role::text <> 'manager'), false) $$;

/** سبب إغلاق الباب على الحساب: network أو off، أو null إذا كان مفتوحاً */
create or replace function cafe_private.door(p_user uuid) returns text
language sql stable security definer set search_path to '' as $$
  select case
      when p.role::text = 'manager' or not coalesce(x.strict, p.role::text <> 'cashier') or x.allow_until > now() then null
      -- بلا رؤوس طلب: قراءة داخلية (الاتصال اللحظي)، وليست طلباً من جهاز
      when s.net_lock and nullif(current_setting('request.headers', true), '') is not null
        and not exists (select 1 from cafe.settings c, unnest(c.allowed_networks) n where c.id = 1 and cafe_private.client_ip() <<= n) then 'network'
      when cafe_private.off_duty(p.id) then 'off' end
    from cafe.profiles p cross join cafe_private.duty_settings s left join cafe_private.duty_shifts x on x.user_id = p.id
   where p.id = p_user $$;

-- الباب داخل فحص الدور والأقسام: كل عملية تمر من هنا
create or replace function cafe_private.role() returns cafe.staff_role
language sql stable security definer set search_path to '' as $$
  select p.role from cafe.profiles p where p.id = auth.uid() and p.active and (p.role::text = 'manager' or cafe_private.door(p.id) is null) $$;

create or replace function cafe_private.sec(variadic p_keys text[]) returns boolean
language sql stable security definer set search_path to '' as $$
  select cafe_private.is_till() or (cafe_private.role() is not null and exists (
    select 1 from cafe_private.user_perms u
     where u.user_id = auth.uid() and (u.tabs && p_keys or exists (select 1 from unnest(u.perms) x where '*' || x = any (p_keys))))) $$;

create or replace function cafe_private.sees_shop() returns boolean
language sql stable security definer set search_path to '' as $$
  select cafe_private.is_staff() or (cafe_private.role() is not null and exists (
    select 1 from cafe_private.user_perms u where u.user_id = auth.uid() and (cardinality(u.tabs) > 0 or cardinality(u.perms) > 0))) $$;

create or replace function cafe_private.sees_call(p_kind text) returns boolean
language sql stable security definer set search_path to '' as $$
  select coalesce(cafe_private.is_staff() or (cafe_private.role() is not null and p_kind = any (cafe_private.call_kinds(auth.uid()))), false) $$;

create or replace function cafe.my_part_lines() returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'order_id', o.id, 'order_type', o.order_type, 'table_number', o.table_number, 'customer_name', o.customer_name,
      'name', i.item_name, 'qty', i.qty, 'note', i.note, 'at', l.at, 'seen', l.seen_at is not null) order by l.at, i.id), '[]'::jsonb)
    from cafe_private.part_lines l join cafe.order_items i on i.id = l.order_item join cafe.orders o on o.id = i.order_id join cafe.menu_items m on m.id = i.item_id
   where l.done_at is null and l.at > now() - interval '12 hours' and o.status <> 'cancelled' and o.deleted_at is null
     and (o.status <> 'served' or l.at > now() - interval '45 minutes')
     and cafe_private.role() is not null
     and m.category_id = any (coalesce(cafe_private.recv_cats(auth.uid()), array[]::bigint[])) $$;

-- من هو خارج دوامه لا تصله نداءات ولا طلبات (عند تفعيل الإغلاق)
create or replace function cafe.push_targets(p_kind text) returns table (id bigint, endpoint text, p256dh text, auth text)
language sql stable security definer set search_path to '' as $$
  select s.id, s.endpoint, s.p256dh, s.auth from cafe.push_subscriptions s
  where s.calls and p_kind = any (coalesce(cafe_private.call_kinds(s.user_id), array[]::text[])) and not cafe_private.off_duty(s.user_id) $$;

do $do$
declare v text := pg_get_functiondef('cafe_private.part_push(jsonb)'::regprocedure); w text;
begin
  if v !~ 'off_duty' then
    w := replace(v, 'where p.active and cardinality(c.cats) > 0', 'where p.active and not cafe_private.off_duty(p.id) and cardinality(c.cats) > 0');
    if w = v then raise exception 'part_push: لم يُعدَّل'; end if;
    execute w;
  end if;
  -- زيادة الكمية تعيد الطلب إلى «غير مستلم»
  v := pg_get_functiondef('cafe_private.part_push(jsonb)'::regprocedure);
  if v !~ 'nag_n' then
    w := replace(v, 'set at = now(), done_at = null, done_by = null', 'set at = now(), done_at = null, done_by = null, seen_at = null, nag_n = 0, nag_at = null');
    if w = v then raise exception 'part_push (2): لم يُعدَّل'; end if;
    execute w;
  end if;
  v := pg_get_functiondef('cafe.report_claim(text)'::regprocedure);
  if v !~ 'duty' then
    w := replace(v, $x$q.msg ? 'part'$x$, $x$q.msg ? 'part' or q.msg ? 'duty'$x$);
    if w = v then raise exception 'report_claim: لم يُعدَّل'; end if;
    execute w;
  end if;
end $do$;

-- ---------- الإشعار: قبل الدوام بربع ساعة ----------
create or replace function cafe_private.duty_notify(p_user uuid, p_msg jsonb) returns boolean
language plpgsql security definer set search_path to '' as $$
declare v_web boolean := false;
begin
  perform cafe.push_live(array(select id from cafe.push_subscriptions where user_id = p_user and endpoint like 'rt:%'), p_msg);
  if exists (select 1 from cafe.push_subscriptions where user_id = p_user and endpoint not like 'rt:%') then
    insert into cafe_private.report_queue (user_id, msg) values (p_user, p_msg); v_web := true;
  end if;
  return v_web;
end $$;

create or replace function cafe_private.duty_wake() returns void language sql security definer set search_path to '' as $$
  select net.http_post(url := 'https://zvwhiqjmydyyswwqmcwy.supabase.co/functions/v1/daily-report', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-report-secret', (select secret from cafe_private.report_secret where id = 1)), timeout_milliseconds := 15000) $$;

create or replace function cafe_private.duty_tick() returns void
language plpgsql security definer set search_path to '' as $$
declare r record; v_web boolean := false;
begin
  delete from cafe_private.duty_sent where shift_at < now() - interval '3 days';
  delete from cafe_private.bio_challenges where created_at < now() - interval '1 hour';
  if not (select remind from cafe_private.duty_settings where id = 1) then return; end if;
  for r in
    select p.id, p.role::text as role, w.s, w.e from cafe.profiles p join cafe_private.duty_shifts x on x.user_id = p.id
      cross join lateral cafe_private.duty_windows(p.id) w
     where p.active and w.s > now() and w.s <= now() + make_interval(mins => (select remind_min from cafe_private.duty_settings where id = 1))
       and exists (select 1 from cafe.push_subscriptions s where s.user_id = p.id)
       and not exists (select 1 from cafe.employees e where e.account_id = p.id and not e.active)
  loop
    insert into cafe_private.duty_sent (user_id, shift_at) values (r.id, r.s) on conflict do nothing;
    continue when not found;
    v_web := cafe_private.duty_notify(r.id, jsonb_build_object('title', 'يبدأ دوامك بعد ' || greatest(1, ceil(extract(epoch from r.s - now()) / 60))::int || ' دقيقة',
      'body', 'دوامك اليوم من ' || to_char(r.s at time zone 'Asia/Damascus', 'HH12:MI') || case when extract(hour from r.s at time zone 'Asia/Damascus') < 12 then ' ص' else ' م' end
        || ' حتى ' || to_char(r.e at time zone 'Asia/Damascus', 'HH12:MI') || case when extract(hour from r.e at time zone 'Asia/Damascus') < 12 then ' ص' else ' م' end,
      'path', '', 'cafe', '', 'tag', 'duty', 'id', 'duty', 'duty', true,
      'page', case r.role when 'kitchen' then 'kitchen.html' when 'cashier' then 'casher.html' else 'waiter.html' end)) or v_web;
  end loop;
  if v_web then perform cafe_private.duty_wake(); end if;
exception when others then raise log 'duty_tick: %', sqlerrm;
end $$;
select cron.schedule('dd-duty-reminder', '*/5 * * * *', 'select cafe_private.duty_tick()');

-- ---------- التكرار حتى الاستلام ----------
/** استلام الطلب: يوقف التذكير، ويبقى ظاهراً حتى «تمّ» */
create or replace function cafe.part_lines_seen(p_ids bigint[]) returns void language plpgsql security definer set search_path to '' as $$
begin
  if not cafe_private.is_floor() then raise exception 'غير مصرّح.' using errcode = '42501'; end if;
  if p_ids is null or cardinality(p_ids) not between 1 and 60 then raise exception 'القائمة غير صالحة.'; end if;
  update cafe_private.part_lines l set seen_at = now()
    from cafe.order_items i join cafe.menu_items m on m.id = i.item_id
   where l.order_item = any (p_ids) and l.done_at is null and l.seen_at is null and i.id = l.order_item and m.category_id = any (coalesce(cafe_private.recv_cats(auth.uid()), array[]::bigint[]));
  if found then perform realtime.send('{}'::jsonb, 'changed', 'part-lines', false); end if;
end $$;

create or replace function cafe_private.nag_tick() returns void
language plpgsql security definer set search_path to '' as $$
declare c cafe_private.duty_settings; r record; v_web boolean := false; v_gap interval;
begin
  select * into c from cafe_private.duty_settings where id = 1;
  if not c.nag then return; end if;
  v_gap := make_interval(mins => c.nag_min) - interval '10 seconds';
  if c.nag_calls then   -- النداء نفسه ينتهي بعد خمس دقائق
    for r in select k.id, k.table_number, k.kind, k.created_at, t.user_id from cafe.service_calls k
        cross join lateral (select distinct s.user_id from cafe.push_targets(k.kind) g join cafe.push_subscriptions s on s.id = g.id) t
       where k.done_at is null and k.created_at between now() - interval '5 minutes' and now() - v_gap
         and floor(extract(epoch from now() - k.created_at + interval '10 seconds') / 60)::int % c.nag_min = 0
         and floor(extract(epoch from now() - k.created_at) / 60) <= c.nag_min * c.nag_max loop
      v_web := cafe_private.duty_notify(r.user_id, jsonb_build_object('title', 'تذكير · طاولة ' || r.table_number,
        'body', case r.kind when 'charcoal' then 'ما زالت تنتظر تغيير الفحم' when 'bill' then 'ما زالت تنتظر الفاتورة' else 'ما زالت تنتظر النادل' end,
        'path', '', 'cafe', '', 'tag', 'call-' || r.id, 'id', r.id, 'part', true, 'page', 'waiter.html')) or v_web;
    end loop;
  end if;
  if c.nag_parts then
    for r in with due as (update cafe_private.part_lines l set nag_n = nag_n + 1, nag_at = now() from cafe.order_items i join cafe.orders o on o.id = i.order_id
          where i.id = l.order_item and l.done_at is null and l.seen_at is null and l.nag_n < c.nag_max and coalesce(l.nag_at, l.at) <= now() - v_gap and l.at > now() - interval '3 hours'
            and o.status not in ('cancelled', 'served') and o.deleted_at is null returning l.order_item)
      select p.id as user_id, o.id as order_id, min(i.id) as line, case when o.order_type = 'takeaway' then 'سفري' || coalesce(' · ' || o.customer_name, '') else 'طاولة ' || o.table_number end as place,
             string_agg(i.qty || '× ' || i.item_name, '، ' order by i.id) as items
        from due join cafe.order_items i on i.id = due.order_item join cafe.orders o on o.id = i.order_id join cafe.menu_items m on m.id = i.item_id
        join cafe.profiles p on p.active and m.category_id = any (coalesce(cafe_private.recv_cats(p.id), array[]::bigint[])) and not cafe_private.off_duty(p.id)
       where exists (select 1 from cafe.push_subscriptions s where s.user_id = p.id and s.calls) group by p.id, o.id loop
      v_web := cafe_private.duty_notify(r.user_id, jsonb_build_object('title', 'تذكير · ' || r.place, 'body', left('لم تستلم بعد: ' || r.items, 300),
        'path', '', 'cafe', '', 'tag', 'part-' || r.line, 'id', 'part-' || r.line, 'part', true, 'page', 'waiter.html')) or v_web;
    end loop;
  end if;
  if c.nag_kitchen and exists (select 1 from cafe.profiles p join cafe.push_subscriptions s on s.user_id = p.id where p.active and p.role::text = 'kitchen') then
    delete from cafe_private.nag_orders where at < now() - interval '1 day';
    for r in with due as (insert into cafe_private.nag_orders (order_id, n) select o.id, 1 from cafe.orders o
          where o.status = 'new' and o.deleted_at is null and o.created_at between now() - interval '2 hours' and now() - v_gap
        on conflict (order_id) do update set n = cafe_private.nag_orders.n + 1, at = now() where cafe_private.nag_orders.n < c.nag_max and cafe_private.nag_orders.at <= now() - v_gap returning order_id)
      select p.id as user_id, count(*) as n, string_agg(case when o.order_type = 'takeaway' then 'سفري #' || o.id else 'طاولة ' || o.table_number end, '، ' order by o.id) as places
        from due join cafe.orders o on o.id = due.order_id join cafe.profiles p on p.active and p.role::text = 'kitchen' and not cafe_private.off_duty(p.id)
       where exists (select 1 from cafe.push_subscriptions s where s.user_id = p.id) group by p.id loop
      v_web := cafe_private.duty_notify(r.user_id, jsonb_build_object('title', case when r.n = 1 then 'طلب لم يبدأ تحضيره' else r.n || ' طلبات لم يبدأ تحضيرها' end, 'body', left(r.places, 300),
        'path', '', 'cafe', '', 'tag', 'kitchen-wait', 'id', 'kitchen-wait', 'part', true, 'page', 'kitchen.html')) or v_web;
    end loop;
  end if;
  if v_web then perform cafe_private.duty_wake(); end if;
exception when others then raise log 'nag_tick: %', sqlerrm;
end $$;
select cron.schedule('dd-nag', '* * * * *', 'select cafe_private.nag_tick()');

/** تسجيل جهاز العامل للإشعارات من بطاقة «دوامي» (يعمل حتى قبل بداية الدوام) */
create or replace function cafe.duty_device(p_secret text default null, p_endpoint text default null, p_p256dh text default null, p_auth text default null) returns void
language plpgsql security definer set search_path to '' as $$
declare v_role text := (select role::text from cafe.profiles where id = auth.uid() and active); v_ep text := coalesce('rt:' || p_secret, p_endpoint);
begin
  if v_role is null then raise exception 'غير مصرّح.' using errcode = '42501'; end if;
  if p_secret is not null then
    if p_secret !~ '^[A-Za-z0-9_-]{40,64}$' then raise exception 'رمز الجهاز غير صالح.'; end if;
  elsif p_endpoint is null or length(p_endpoint) > 1000 or p_endpoint !~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.apple\.com|notify\.windows\.com|push\.services\.mozilla\.com)/[^\s]+$' then
    raise exception 'هذا المتصفح غير مدعوم للإشعارات.';
  end if;
  insert into cafe.push_subscriptions (user_id, endpoint, p256dh, auth, calls)
    values (auth.uid(), v_ep, case when p_secret is null then p_p256dh else '' end, case when p_secret is null then p_auth else '' end, v_role in ('waiter', 'shisha'))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now(),
    calls = case when cafe.push_subscriptions.user_id = excluded.user_id then cafe.push_subscriptions.calls else excluded.calls end;
  delete from cafe.push_subscriptions where user_id = auth.uid()
    and id not in (select id from cafe.push_subscriptions where user_id = auth.uid() order by created_at desc, id desc limit 5);
end $$;

-- ---------- شاشة العامل: الدوام والراتب وحالة الباب ----------
create or replace function cafe.my_work() returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('now', now(), 'name', p.full_name, 'role', p.role, 'state', cafe_private.door(p.id),
    'bio', s.bio, 'pin_lock', s.pin_lock and r.profile_id is not null, 'push_must', s.push_must and p.role::text <> 'manager', 'sound_must', s.sound_must and p.role::text <> 'manager', 'contact', r.contact, 'kind', r.kind,
    'close', s.close_end and coalesce(x.strict, p.role::text <> 'cashier') and x.t_from is not null, 'grace', s.grace_min, 'allow_until', case when x.allow_until > now() then x.allow_until end,
    'shift', case when x.t_from is not null then jsonb_build_object('from', to_char(x.t_from, 'HH24:MI'), 'to', to_char(x.t_to, 'HH24:MI'), 'days', to_jsonb(x.days)) end,
    'next', (select jsonb_build_object('s', w.s, 'e', w.e) from cafe_private.duty_windows(p.id) w where w.e + make_interval(mins => s.grace_min) > now() order by w.s limit 1),
    'pay', (select case when s.show_pay then cafe_private.pay_state(e, cafe_private.today()) || (
         select jsonb_build_object('advance', coalesce(sum(m.amount) filter (where m.kind = 'advance'), 0), 'bonus', coalesce(sum(m.amount) filter (where m.kind = 'bonus'), 0),
           'deduction', coalesce(sum(m.amount) filter (where m.kind = 'deduction'), 0), 'salary_paid', coalesce(sum(m.amount) filter (where m.kind = 'salary'), 0))
           from cafe.salary_payments m where m.employee_id = e.id and m.voided_at is null
            and cafe_private.period_start(e.pay_period, coalesce(m.period_start, (m.month || '-01')::date)) = cafe_private.period_start(e.pay_period, cafe_private.today()))
       || jsonb_build_object('today', cafe_private.today(), 'last', coalesce((select jsonb_agg(jsonb_build_object('kind', q.kind, 'amount', q.amount, 'at', q.paid_at, 'note', q.note) order by q.paid_at desc)
            from (select kind, amount, paid_at, note from cafe.salary_payments where employee_id = e.id and voided_at is null order by paid_at desc limit 5) q), '[]'::jsonb)) end
       from cafe.employees e where e.account_id = p.id and e.active and e.deleted_at is null and e.salary > 0 limit 1))
  from cafe.profiles p cross join cafe_private.duty_settings s
  left join cafe_private.duty_shifts x on x.user_id = p.id left join cafe_private.account_reg r on r.profile_id = p.id
  where p.id = auth.uid() and p.active $$;

-- ---------- لوحة صاحب المحل ----------
create or replace function cafe.door_info() returns jsonb
language plpgsql stable security definer set search_path to '' as $$
begin
  perform cafe_private.require_manager();
  return jsonb_build_object(
    'settings', (select to_jsonb(s) - 'id' - 'updated_at' from cafe_private.duty_settings s where s.id = 1),
    'networks', (select cardinality(allowed_networks) from cafe.settings where id = 1),
    'my_net', exists (select 1 from cafe.settings c, unnest(c.allowed_networks) n where c.id = 1 and cafe_private.client_ip() <<= n),
    'users', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', coalesce(nullif(p.full_name, ''), 'موظف'), 'role', p.role, 'active', p.active,
        'from', to_char(x.t_from, 'HH24:MI'), 'to', to_char(x.t_to, 'HH24:MI'), 'days', to_jsonb(coalesce(x.days, '{0,1,2,3,4,5,6}')),
        'strict', coalesce(x.strict, p.role::text <> 'cashier'), 'allow_until', case when x.allow_until > now() then x.allow_until end, 'off', cafe_private.off_duty(p.id),
        'code', exists (select 1 from cafe.account_pins c where c.profile_id = p.id),
        'reg', case when r.profile_id is not null then jsonb_build_object('kind', r.kind, 'contact', r.contact, 'pin', extensions.pgp_sym_decrypt(r.pin_enc, (select pepper from cafe.pin_secret where id = 1)), 'at', r.registered_at, 'device', r.device) end,
        'bio', (select count(*) from cafe_private.bio_keys b where b.user_id = p.id), 'push', exists (select 1 from cafe.push_subscriptions s where s.user_id = p.id),
        'salary', (select jsonb_build_object('amount', e.salary, 'period', e.pay_period, 'day', e.pay_day) from cafe.employees e where e.account_id = p.id and e.active and e.deleted_at is null limit 1))
      order by array_position(array['cashier','kitchen','waiter','shisha'], p.role::text), p.full_name)
      from cafe.profiles p left join cafe_private.duty_shifts x on x.user_id = p.id left join cafe_private.account_reg r on r.profile_id = p.id
     where p.role::text <> 'manager'), '[]'::jsonb));
end $$;

create or replace function cafe.door_settings(p jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
begin
  perform cafe_private.require_manager();
  if coalesce((p->>'net_lock')::boolean, false) and not exists (select 1 from cafe.settings where id = 1 and cardinality(allowed_networks) > 0) then
    raise exception 'أضف شبكة المحل أولاً من «تتبع الشبكة»، ثم فعّل القفل.';
  end if;
  update cafe_private.duty_settings set net_lock = coalesce((p->>'net_lock')::boolean, net_lock), close_end = coalesce((p->>'close_end')::boolean, close_end),
    remind = coalesce((p->>'remind')::boolean, remind), bio = coalesce((p->>'bio')::boolean, bio), pin_lock = coalesce((p->>'pin_lock')::boolean, pin_lock),
    grace_min = coalesce((p->>'grace_min')::int, grace_min), remind_min = coalesce((p->>'remind_min')::int, remind_min),
    nag = coalesce((p->>'nag')::boolean, nag), nag_min = coalesce((p->>'nag_min')::int, nag_min), nag_max = coalesce((p->>'nag_max')::int, nag_max),
    nag_calls = coalesce((p->>'nag_calls')::boolean, nag_calls), nag_parts = coalesce((p->>'nag_parts')::boolean, nag_parts), nag_kitchen = coalesce((p->>'nag_kitchen')::boolean, nag_kitchen),
    push_must = coalesce((p->>'push_must')::boolean, push_must), sound_must = coalesce((p->>'sound_must')::boolean, sound_must), show_pay = coalesce((p->>'show_pay')::boolean, show_pay), updated_at = now() where id = 1;
  perform cafe_private.audit('تعديل إعدادات الدوام والدخول', '', left(p::text, 200));
  return (select to_jsonb(s) - 'id' - 'updated_at' from cafe_private.duty_settings s where s.id = 1);
end $$;

create or replace function cafe.door_shift(p_user uuid, p_from time, p_to time, p_days int[], p_strict boolean) returns void
language plpgsql security definer set search_path to '' as $$
declare v_name text := (select full_name from cafe.profiles where id = p_user and role::text <> 'manager');
begin
  perform cafe_private.require_manager();
  if v_name is null then raise exception 'الحساب غير موجود.'; end if;
  if (p_from is null) <> (p_to is null) then raise exception 'اكتب بداية الدوام ونهايته معاً.'; end if;
  if p_from = p_to then raise exception 'بداية الدوام ونهايته متساويتان.'; end if;
  if p_from is not null and coalesce(cardinality(p_days), 0) = 0 then raise exception 'اختر يوم دوام واحداً على الأقل.'; end if;
  insert into cafe_private.duty_shifts (user_id, t_from, t_to, days, strict) values (p_user, p_from, p_to, coalesce(p_days, '{0,1,2,3,4,5,6}'), p_strict)
  on conflict (user_id) do update set t_from = excluded.t_from, t_to = excluded.t_to, days = excluded.days, strict = excluded.strict, updated_at = now();
  perform cafe_private.audit('تعديل دوام', v_name, coalesce(to_char(p_from, 'HH24:MI') || ' - ' || to_char(p_to, 'HH24:MI'), 'بلا دوام محدد'));
end $$;

/** سماح مؤقت بالدقائق (0 = إلغاء السماح): يتجاوز الشبكة والدوام */
create or replace function cafe.door_allow(p_user uuid, p_minutes int) returns void
language plpgsql security definer set search_path to '' as $$
declare v_name text := (select full_name from cafe.profiles where id = p_user and role::text <> 'manager');
begin
  perform cafe_private.require_manager();
  if v_name is null then raise exception 'الحساب غير موجود.'; end if;
  if p_minutes is null or p_minutes not between 0 and 1440 then raise exception 'المدة غير صالحة.'; end if;
  insert into cafe_private.duty_shifts (user_id, allow_until) values (p_user, now() + make_interval(mins => p_minutes))
  on conflict (user_id) do update set allow_until = excluded.allow_until, updated_at = now();
  perform cafe_private.audit(case when p_minutes = 0 then 'إلغاء سماح مؤقت' else 'سماح مؤقت' end, v_name, case when p_minutes = 0 then '' else p_minutes || ' دقيقة' end);
end $$;

-- ---------- فتح الحساب والدخول (لدالة staff-door على الخادم فقط) ----------
create or replace function cafe_private.door_fail(p_ip text, p_account uuid) returns void language sql security definer set search_path to '' as $$
  insert into cafe.pin_failures (ip) values (left(coalesce(nullif(btrim(p_ip), ''), '?'), 64));
  insert into cafe.pin_failures (ip) select 'acc:' || p_account where p_account is not null $$;

/** يفتح حساب العامل بعد التحقق من رمز صاحب المحل: الرمز يُستعمل مرة واحدة */
create or replace function cafe.door_open(p_account uuid, p_kind text, p_contact text, p_pin text, p_device text) returns void
language plpgsql security definer set search_path to '' as $$
declare v_name text; m uuid; v_web boolean := false;
begin
  select full_name into v_name from cafe.profiles where id = p_account and active and role::text in ('kitchen', 'waiter', 'shisha');
  if v_name is null then raise exception 'الحساب غير موجود.'; end if;
  if p_kind = 'phone' and p_contact !~ '^09[0-9]{8}$' then raise exception 'رقم الجوال يبدأ بـ09 ويتكوّن من 10 أرقام.'; end if;
  if p_kind = 'email' and (p_contact !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(p_contact) > 200) then raise exception 'البريد الإلكتروني غير صالح.'; end if;
  if coalesce(p_pin, '') !~ '^[0-9]{6}$' then raise exception 'الرمز السري 6 أرقام.'; end if;
  if p_pin ~ '^([0-9])\1{5}$' or p_pin in ('123456', '654321', '012345') then raise exception 'هذا الرمز سهل التخمين. اختر غيره.'; end if;
  insert into cafe_private.account_reg (profile_id, kind, contact, pin_hash, pin_enc, device)
    values (p_account, p_kind, lower(p_contact), cafe_private.pin_hash(p_account || ':' || p_pin), extensions.pgp_sym_encrypt(p_pin, (select pepper from cafe.pin_secret where id = 1)), left(p_device, 80))
  on conflict (profile_id) do update set kind = excluded.kind, contact = excluded.contact, pin_hash = excluded.pin_hash, pin_enc = excluded.pin_enc, device = excluded.device, registered_at = now(), updated_at = now();
  delete from cafe.account_pins where profile_id = p_account;
  delete from cafe_private.bio_keys where user_id = p_account;
  insert into cafe.audit_log (user_id, by_name, by_role, action, subject, details) select p.id, p.full_name, p.role, 'فتح حساب عامل', p.full_name, lower(p_contact) from cafe.profiles p where p.id = p_account;
  for m in select id from cafe.profiles where role::text = 'manager' and active loop
    v_web := cafe_private.duty_notify(m, jsonb_build_object('title', v_name || ' فتح حسابه', 'body', lower(p_contact) || ' · التفاصيل في «الدوام والدخول»', 'path', '', 'cafe', '',
      'tag', 'reg-' || p_account, 'id', 'reg-' || p_account, 'duty', true, 'page', 'casher.html')) or v_web;
  end loop;
  if v_web then perform cafe_private.duty_wake(); end if;
exception when unique_violation then raise exception 'هذا الرقم أو البريد مستعمل لحساب آخر.';
end $$;

/** الدخول بالرقم أو البريد مع الرمز السري */
create or replace function cafe.door_enter(p_who text, p_pin text, p_ip text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare v_ip text := left(coalesce(nullif(btrim(p_ip), ''), '?'), 64); r record;
begin
  perform pg_advisory_xact_lock(hashtext('cafe.pin_login'));
  delete from cafe.pin_failures where at < now() - interval '1 day';
  select g.profile_id, g.pin_hash, p.email into r from cafe_private.account_reg g join cafe.profiles p on p.id = g.profile_id and p.active
   where g.contact = lower(btrim(coalesce(p_who, ''))) and not exists (select 1 from cafe.employees e where e.account_id = p.id and not e.active);
  if (select count(*) from cafe.pin_failures where ip = v_ip and at > now() - interval '15 minutes') >= 5
     or (r.profile_id is not null and (select count(*) from cafe.pin_failures where ip = 'acc:' || r.profile_id and at > now() - interval '1 hour') >= 10) then
    return jsonb_build_object('error', 'محاولات خاطئة كثيرة. انتظر ربع ساعة أو راجع صاحب المحل.');
  end if;
  if r.profile_id is null or r.pin_hash <> cafe_private.pin_hash(r.profile_id || ':' || coalesce(p_pin, '')) then
    perform cafe_private.door_fail(v_ip, r.profile_id);
    return jsonb_build_object('error', 'الرقم أو البريد أو الرمز غير صحيح.');
  end if;
  delete from cafe.pin_failures where ip in (v_ip, 'acc:' || r.profile_id);
  return jsonb_build_object('user_id', r.profile_id, 'email', r.email);
end $$;

/** تغيير الرمز السري من العامل نفسه */
create or replace function cafe.my_pin_change(p_old text, p_new text) returns void
language plpgsql security definer set search_path to '' as $$
declare r record;
begin
  select g.profile_id, g.contact into r from cafe_private.account_reg g join cafe.profiles p on p.id = g.profile_id and p.active where g.profile_id = auth.uid();
  if r.profile_id is null then raise exception 'افتح حسابك أولاً برمز صاحب المحل.'; end if;
  if (select count(*) from cafe.pin_failures where ip = 'acc:' || r.profile_id and at > now() - interval '1 hour') >= 10 then raise exception 'محاولات خاطئة كثيرة. حاول بعد ساعة.'; end if;
  if coalesce(p_new, '') !~ '^[0-9]{6}$' then raise exception 'الرمز السري 6 أرقام.'; end if;
  if p_new ~ '^([0-9])\1{5}$' or p_new in ('123456', '654321', '012345') then raise exception 'هذا الرمز سهل التخمين. اختر غيره.'; end if;
  update cafe_private.account_reg set pin_hash = cafe_private.pin_hash(r.profile_id || ':' || p_new), pin_enc = extensions.pgp_sym_encrypt(p_new, (select pepper from cafe.pin_secret where id = 1)), updated_at = now()
   where profile_id = r.profile_id and pin_hash = cafe_private.pin_hash(r.profile_id || ':' || coalesce(p_old, ''));
  if not found then raise exception 'الرمز الحالي غير صحيح.'; end if;
end $$;

/** فحص الرمز السري لفتح شاشة التطبيق (الجلسة موجودة أصلاً) */
create or replace function cafe.my_pin_ok(p_pin text) returns boolean
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := auth.uid(); v_hash text;
begin
  select g.pin_hash into v_hash from cafe_private.account_reg g join cafe.profiles p on p.id = g.profile_id and p.active where g.profile_id = v_me;
  if v_hash is null then raise exception 'افتح حسابك أولاً برمز صاحب المحل.'; end if;
  if (select count(*) from cafe.pin_failures where ip = 'acc:' || v_me and at > now() - interval '1 hour') >= 10 then raise exception 'محاولات خاطئة كثيرة. حاول بعد ساعة.'; end if;
  if v_hash = cafe_private.pin_hash(v_me || ':' || coalesce(p_pin, '')) then return true; end if;
  insert into cafe.pin_failures (ip) values ('acc:' || v_me);
  return false;
end $$;

-- رمز جديد من صاحب المحل: يلغي التسجيل السابق والبصمات، فيفتح العامل حسابه من جديد
create or replace function cafe.pin_set_account(p_account uuid, p_pin text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if coalesce(p_pin, '') !~ '^[0-9]{6}$' then raise exception 'الرمز لازم يكون ٦ أرقام.'; end if;
  if p_pin ~ '^([0-9])\1{5}$' or p_pin in ('123456', '654321', '012345') then raise exception 'هالرمز سهل التخمين. اختر غيره.'; end if;
  if not exists (select 1 from cafe.profiles where id = p_account and role::text in ('kitchen', 'waiter', 'shisha')) then
    raise exception 'رمز الدخول للمطبخ والكرسون والأراكيل فقط.';
  end if;
  insert into cafe.account_pins (profile_id, pin_hash) values (p_account, cafe_private.pin_hash(p_pin))
  on conflict (profile_id) do update set pin_hash = excluded.pin_hash, updated_at = now();
  delete from cafe_private.account_reg where profile_id = p_account;
  delete from cafe_private.bio_keys where user_id = p_account;
exception when unique_violation then raise exception 'هالرمز مستعمل لعامل تاني. اختر غيره.';
end $$;

create or replace function cafe.pin_accounts() returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform cafe_private.require_till();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'role', p.role, 'active', p.active,
      'has_pin', exists (select 1 from cafe.account_pins s where s.profile_id = p.id) or r.profile_id is not null, 'registered', r.profile_id is not null) order by p.created_at), '[]')
    from cafe.profiles p left join cafe_private.account_reg r on r.profile_id = p.id where p.role::text in ('kitchen', 'waiter', 'shisha'));
end $$;

create or replace function cafe.pin_employees() returns bigint[] language plpgsql stable security definer set search_path to '' as $$
begin
  perform cafe_private.require_perm('employees');
  return coalesce((select array_agg(e.id) from cafe.employees e where exists (select 1 from cafe.account_pins s where s.profile_id = e.account_id)
    or exists (select 1 from cafe_private.account_reg r where r.profile_id = e.account_id)), '{}');
end $$;

-- ---------- البصمة (لدالة staff-door فقط) ----------
create or replace function cafe.bio_challenge(p_challenge text, p_user uuid) returns uuid language sql security definer set search_path to '' as $$
  insert into cafe_private.bio_challenges (challenge, user_id) values (p_challenge, p_user) returning id $$;

/** التحدي يُستعمل مرة واحدة خلال خمس دقائق */
create or replace function cafe.bio_take(p_id uuid) returns jsonb language sql security definer set search_path to '' as $$
  with d as (delete from cafe_private.bio_challenges where id = p_id returning challenge, user_id, created_at)
  select jsonb_build_object('challenge', challenge, 'user_id', user_id) from d where created_at > now() - interval '5 minutes' $$;

create or replace function cafe.bio_add(p_id text, p_user uuid, p_kind text, p_key text, p_counter bigint, p_device text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if not (select bio from cafe_private.duty_settings where id = 1) then raise exception 'أوقف صاحب المحل الدخول بالبصمة.'; end if;
  insert into cafe_private.bio_keys (id, user_id, kind, public_key, counter, device) values (p_id, p_user, p_kind, p_key, p_counter, left(p_device, 80));
  delete from cafe_private.bio_keys where user_id = p_user and id not in (select id from cafe_private.bio_keys where user_id = p_user order by created_at desc limit 5);
end $$;

create or replace function cafe.bio_get(p_id text) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', b.id, 'kind', b.kind, 'public_key', b.public_key, 'counter', b.counter, 'user_id', p.id, 'email', p.email)
    from cafe_private.bio_keys b join cafe.profiles p on p.id = b.user_id and p.active cross join cafe_private.duty_settings s
   where b.id = p_id and s.bio and not exists (select 1 from cafe.employees e where e.account_id = p.id and not e.active) $$;

create or replace function cafe.bio_used(p_id text, p_counter bigint) returns void language sql security definer set search_path to '' as $$
  update cafe_private.bio_keys set counter = p_counter, last_used = now() where id = p_id $$;

-- ---------- الصلاحيات على الدوال ----------
revoke all on function cafe_private.duty_windows(uuid), cafe_private.off_duty(uuid), cafe_private.door(uuid), cafe_private.duty_notify(uuid, jsonb), cafe_private.duty_wake(), cafe_private.duty_tick(), cafe_private.nag_tick(), cafe_private.door_fail(text, uuid) from public, anon, authenticated;
revoke all on function cafe.part_lines_seen(bigint[]), cafe.duty_device(text, text, text, text), cafe.my_work(), cafe.door_info(), cafe.door_settings(jsonb), cafe.door_shift(uuid, time, time, int[], boolean), cafe.door_allow(uuid, int), cafe.my_pin_change(text, text), cafe.my_pin_ok(text),
  cafe.door_open(uuid, text, text, text, text), cafe.door_enter(text, text, text), cafe.bio_challenge(text, uuid), cafe.bio_take(uuid), cafe.bio_add(text, uuid, text, text, bigint, text), cafe.bio_get(text), cafe.bio_used(text, bigint) from public, anon, authenticated;
grant execute on function cafe.part_lines_seen(bigint[]), cafe.duty_device(text, text, text, text), cafe.my_work(), cafe.door_info(), cafe.door_settings(jsonb), cafe.door_shift(uuid, time, time, int[], boolean), cafe.door_allow(uuid, int), cafe.my_pin_change(text, text), cafe.my_pin_ok(text) to authenticated;
grant execute on function cafe.door_open(uuid, text, text, text, text), cafe.door_enter(text, text, text), cafe.bio_challenge(text, uuid), cafe.bio_take(uuid), cafe.bio_add(text, uuid, text, text, bigint, text), cafe.bio_get(text), cafe.bio_used(text, bigint) to service_role;
