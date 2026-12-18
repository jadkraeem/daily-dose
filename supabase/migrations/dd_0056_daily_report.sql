-- dd_0056: التقرير اليومي إشعاراً على جوال صاحب المحل (منقول من برايم كاش pv_0043)
-- • كل ساعة يفحص cron من اختار هذه الساعة بتوقيت دمشق. يوم العمل من 6 صباحاً إلى 6 صباح اليوم التالي، لأن الدوام ينتهي بعد منتصف الليل.
-- • قبل الساعة 11 صباحاً يُرسل تقرير اليوم المنتهي، وبعدها تقرير اليوم الجاري. يوم بلا حركة لا يُرسل عنه شيء.
-- • تطبيق أندرويد: بثّ مباشر (push_live). المتصفح وآيفون: دالة daily-report، ومعها رمز سري تولّده القاعدة هنا ولا يُكتب في أي ملف.
create extension if not exists pg_net;
create extension if not exists pg_cron;

-- أجهزة «التقرير فقط»: صاحب المحل يفعّل التقرير دون أن تصله نداءات الطاولات
alter table cafe.push_subscriptions add column if not exists calls boolean not null default true;

create or replace function cafe.push_targets(p_kind text)
returns table(id bigint, endpoint text, p256dh text, auth text) language sql stable security definer set search_path to '' as $$
  select s.id, s.endpoint, s.p256dh, s.auth from cafe.push_subscriptions s
  where s.calls and p_kind = any (coalesce(cafe_private.call_kinds(s.user_id), array[]::text[]))
$$;

-- تفعيل الإشعارات من شاشة الصالة: نفس السابق، مع إعادة النداءات إن كان الجهاز للتقرير فقط
create or replace function cafe.save_push(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not cafe_private.is_floor() then raise exception 'غير مصرّح.' using errcode = '42501'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.apple\.com|notify\.windows\.com|push\.services\.mozilla\.com)/[^\s]+$' then
    raise exception 'هذا المتصفح غير مدعوم للإشعارات.';
  end if;
  insert into cafe.push_subscriptions (user_id, endpoint, p256dh, auth) values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth, calls = true, created_at = now();
  delete from cafe.push_subscriptions where user_id = auth.uid()
    and id not in (select id from cafe.push_subscriptions where user_id = auth.uid() order by created_at desc, id desc limit 5);
end $$;

create or replace function cafe.save_push_live(p_secret text)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not cafe_private.is_floor() then raise exception 'غير مصرّح.' using errcode = '42501'; end if;
  if coalesce(p_secret, '') !~ '^[A-Za-z0-9_-]{40,64}$' then raise exception 'رمز الجهاز غير صالح.'; end if;
  insert into cafe.push_subscriptions (user_id, endpoint, p256dh, auth) values (auth.uid(), 'rt:' || p_secret, '', '')
  on conflict (endpoint) do update set user_id = auth.uid(), calls = true, created_at = now();
  delete from cafe.push_subscriptions where user_id = auth.uid()
    and id not in (select id from cafe.push_subscriptions where user_id = auth.uid() order by created_at desc, id desc limit 5);
end $$;

-- تسجيل جهاز صاحب المحل للتقرير: p_secret لتطبيق أندرويد، أو بيانات اشتراك المتصفح. الجهاز الذي تصله النداءات أصلاً يبقى كما هو
create or replace function cafe.report_device(p_secret text default null, p_endpoint text default null, p_p256dh text default null, p_auth text default null)
returns void language plpgsql security definer set search_path to '' as $$
declare v_ep text := coalesce('rt:' || p_secret, p_endpoint); v_calls boolean;
begin
  perform cafe_private.require_manager();
  select calls into v_calls from cafe.push_subscriptions where endpoint = v_ep and user_id = auth.uid();
  if p_secret is not null then perform cafe.save_push_live(p_secret); else perform cafe.save_push(p_endpoint, p_p256dh, p_auth); end if;
  update cafe.push_subscriptions set calls = coalesce(v_calls, false) where endpoint = v_ep;
end $$;

create table if not exists cafe_private.report_prefs (
  user_id uuid primary key references cafe.profiles(id) on delete cascade,
  hour int not null check (hour between 0 and 23),
  last_day date, test_at timestamptz
);
create table if not exists cafe_private.report_queue (
  id bigint generated always as identity primary key,
  user_id uuid not null references cafe.profiles(id) on delete cascade,
  msg jsonb not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create table if not exists cafe_private.report_secret (id int primary key check (id = 1), secret text not null);
insert into cafe_private.report_secret values (1, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) on conflict (id) do nothing;
alter table cafe_private.report_secret enable row level security;
alter table cafe_private.report_prefs enable row level security;
alter table cafe_private.report_queue enable row level security;
revoke all on cafe_private.report_secret, cafe_private.report_prefs, cafe_private.report_queue from public, anon, authenticated;

-- نص التقرير ليوم عمل، أو null إذا لم تكن فيه حركة
create or replace function cafe_private.report_msg(p_day date)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare a timestamptz := (p_day + time '06:00') at time zone 'Asia/Damascus'; b timestamptz := (p_day + 1 + time '06:00') at time zone 'Asia/Damascus';
  v_paid bigint; v_cash bigint; v_exp bigint; v_orders int; v_unpaid int; v_unpaid_total bigint; v_shifts int; v_diff bigint; v_top text; v_cur text;
begin
  select coalesce(sum(total), 0), coalesce(sum(total) filter (where payment_method = 'cash'), 0) into v_paid, v_cash
    from cafe.orders where paid_at >= a and paid_at < b and status <> 'cancelled';
  select coalesce(sum(amount), 0) into v_exp from cafe.expenses where spent_at >= a and spent_at < b and voided_at is null;
  select count(*), count(*) filter (where paid_at is null), coalesce(sum(total) filter (where paid_at is null), 0) into v_orders, v_unpaid, v_unpaid_total
    from cafe.orders where created_at >= a and created_at < b and status <> 'cancelled' and merged_into is null;
  select count(*), coalesce(sum(difference), 0) into v_shifts, v_diff from cafe.shifts where closed_at >= a and closed_at < b;
  if v_paid = 0 and v_exp = 0 and v_orders = 0 and v_shifts = 0 then return null; end if;
  select i.item_name into v_top from cafe.order_items i join cafe.orders o on o.id = i.order_id
    where o.created_at >= a and o.created_at < b and o.status <> 'cancelled' and o.merged_into is null group by i.item_name order by sum(i.qty) desc, i.item_name limit 1;
  select currency into v_cur from cafe.settings where id = 1;
  return jsonb_build_object('title', format('تقرير %s: %s %s', to_char(p_day, 'DD/MM'), to_char(v_paid, 'FM999,999,999,990'), v_cur),
    'body', array_to_string(array_remove(array[
      format('كاش %s · بطاقة %s', to_char(v_cash, 'FM999,999,999,990'), to_char(v_paid - v_cash, 'FM999,999,999,990')),
      format('المصاريف %s · الصافي %s', to_char(v_exp, 'FM999,999,999,990'), to_char(v_paid - v_exp, 'FM999,999,999,990')),
      format('الطلبات %s', v_orders) || case when v_unpaid > 0 then format(' · غير محصّل %s', to_char(v_unpaid_total, 'FM999,999,999,990')) else '' end,
      case when v_shifts = 0 then null when v_diff = 0 then 'الصندوق مطابق' when v_diff < 0 then 'نقص في الصندوق ' || to_char(-v_diff, 'FM999,999,999,990')
        else 'زيادة في الصندوق ' || to_char(v_diff, 'FM999,999,999,990') end,
      'الأكثر مبيعاً: ' || v_top], null), E'\n'),
    'path', '', 'cafe', '', 'tag', 'report-' || p_day, 'report', true);
end $$;

create or replace function cafe_private.report_day_now()
returns date language sql stable set search_path to '' as $$
  select (now() at time zone 'Asia/Damascus')::date - case when extract(hour from now() at time zone 'Asia/Damascus') < 11 then 1 else 0 end;
$$;

-- يرسل لمستخدم: تطبيق أندرويد فوراً، والبقية عبر الطابور ودالة daily-report. يعيد false إن لم تكن حركة
create or replace function cafe_private.report_send(p_user uuid, p_day date)
returns boolean language plpgsql security definer set search_path to '' as $$
declare v jsonb := cafe_private.report_msg(p_day);
begin
  if v is null then return false; end if;
  perform cafe.push_live(array(select id from cafe.push_subscriptions where user_id = p_user and endpoint like 'rt:%'), v);
  if exists (select 1 from cafe.push_subscriptions where user_id = p_user and endpoint not like 'rt:%') then
    insert into cafe_private.report_queue (user_id, msg) values (p_user, v);
    perform net.http_post(url := 'https://zvwhiqjmydyyswwqmcwy.supabase.co/functions/v1/daily-report', body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-report-secret', (select secret from cafe_private.report_secret where id = 1)), timeout_milliseconds := 15000);
  end if;
  return true;
end $$;

create or replace function cafe_private.report_tick()
returns void language plpgsql security definer set search_path to '' as $$
declare u uuid; v_day date := cafe_private.report_day_now();
begin
  delete from cafe_private.report_queue where created_at < now() - interval '2 days';
  for u in select r.user_id from cafe_private.report_prefs r join cafe.profiles p on p.id = r.user_id and p.active and p.role = 'manager'
      where r.hour = extract(hour from now() at time zone 'Asia/Damascus') and r.last_day is distinct from v_day loop
    update cafe_private.report_prefs set last_day = v_day where user_id = u;
    begin
      perform cafe_private.report_send(u, v_day);
    exception when others then raise warning 'report: %', sqlerrm;   -- خطأ عند حساب لا يوقف غيره
    end;
  end loop;
end $$;

-- إعداد صاحب الحساب: بلا قيم يقرأ فقط. p_on = false يوقف التقرير
create or replace function cafe.report_pref(p_on boolean default null, p_hour int default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  perform cafe_private.require_manager();
  if p_on is false then delete from cafe_private.report_prefs where user_id = auth.uid();
  elsif p_on then
    if p_hour is null or p_hour not between 0 and 23 then raise exception 'الساعة غير صالحة.'; end if;
    insert into cafe_private.report_prefs (user_id, hour) values (auth.uid(), p_hour)
    on conflict (user_id) do update set hour = excluded.hour;
  end if;
  return jsonb_build_object('hour', (select hour from cafe_private.report_prefs where user_id = auth.uid()),
    'devices', (select count(*) from cafe.push_subscriptions where user_id = auth.uid()));
end $$;

-- «أرسل التقرير الآن»: مرة كل دقيقة
create or replace function cafe.report_now()
returns boolean language plpgsql security definer set search_path to '' as $$
declare v_at timestamptz;
begin
  perform cafe_private.require_manager();
  select test_at into v_at from cafe_private.report_prefs where user_id = auth.uid() for update;
  if not found then raise exception 'فعّل التقرير أولاً.'; end if;
  if v_at > now() - interval '1 minute' then raise exception 'أُرسل التقرير قبل قليل. انتظر دقيقة.'; end if;
  update cafe_private.report_prefs set test_at = now() where user_id = auth.uid();
  return cafe_private.report_send(auth.uid(), cafe_private.report_day_now());
end $$;

-- لدالة daily-report فقط: تحجز ما لم يُرسل (مرة واحدة) مع أجهزة صاحبه
create or replace function cafe.report_claim(p_secret text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v jsonb;
begin
  if p_secret is distinct from (select secret from cafe_private.report_secret where id = 1) then raise exception 'denied' using errcode = '42501'; end if;
  with q as (update cafe_private.report_queue set sent_at = now() where sent_at is null and created_at > now() - interval '1 hour' returning user_id, msg)
  select coalesce(jsonb_agg(jsonb_build_object('msg', q.msg, 'id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb) into v
    from q join cafe.profiles p on p.id = q.user_id and p.active and p.role = 'manager'
    join cafe.push_subscriptions s on s.user_id = q.user_id and s.endpoint not like 'rt:%';
  return v;
end $$;

revoke execute on function cafe_private.report_msg(date), cafe_private.report_day_now(), cafe_private.report_send(uuid, date), cafe_private.report_tick() from public, anon, authenticated;
revoke execute on function cafe.report_device(text, text, text, text), cafe.report_pref(boolean, int), cafe.report_now(), cafe.report_claim(text) from public, anon, authenticated;
grant execute on function cafe.report_device(text, text, text, text), cafe.report_pref(boolean, int), cafe.report_now() to authenticated;
grant execute on function cafe.report_claim(text) to service_role;
select cron.schedule('dd-daily-report', '0 * * * *', 'select cafe_private.report_tick()');
notify pgrst, 'reload schema';
