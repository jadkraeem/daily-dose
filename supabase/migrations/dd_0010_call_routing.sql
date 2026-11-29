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
