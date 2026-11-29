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
