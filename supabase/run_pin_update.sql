-- =============================================================
-- Daily Dose — تحديث رمز دخول الصالة (يُشغَّل مرة واحدة من SQL Editor)
-- 1) جداول ودوال رمز PIN (إضافة فقط).
-- 2) إيقاف استقبال الطلبات على النظام القديم، حتى ما يضيع طلب من صفحة قديمة مفتوحة.
--    للرجوع للنظام القديم: grant execute on function public.place_order(uuid, text, jsonb) to anon, authenticated;
-- =============================================================
begin;
-- =============================================================
-- Daily Dose — dd_0011: دخول موظفين الصالة (كرسون / أراكيل) برمز PIN
-- الرمز ٦ أرقام، بينحفظ مشفّر، وما بيقرأه أي حساب. للصالة فقط: ما بيفتح الكاشير ولا الإدارة.
-- الدوال هون لدالة السيرفر (service_role) فقط.
-- =============================================================
create table cafe.pin_secret (
  id     smallint primary key default 1 check (id = 1),
  pepper text not null
);
insert into cafe.pin_secret (pepper) values (gen_random_uuid()::text || gen_random_uuid()::text);
create table cafe.staff_pins (
  employee_id bigint primary key references cafe.employees(id) on delete cascade,
  pin_hash    text not null unique,
  updated_at  timestamptz not null default now()
);
create table cafe.pin_failures (
  id  bigint generated always as identity primary key,
  ip  text not null,
  at  timestamptz not null default now()
);
create index pin_failures_at_idx on cafe.pin_failures(at);
alter table cafe.pin_secret enable row level security;
alter table cafe.staff_pins enable row level security;
alter table cafe.pin_failures enable row level security;
revoke all on cafe.pin_secret, cafe.staff_pins, cafe.pin_failures from public, anon, authenticated;
grant all on cafe.pin_secret, cafe.staff_pins, cafe.pin_failures to service_role;
grant usage, select on all sequences in schema cafe to service_role;

create function cafe_private.pin_hash(p_pin text) returns text
language sql stable security definer set search_path = '' as $$
  select encode(sha256(convert_to(s.pepper || ':' || p_pin, 'UTF8')), 'hex') from cafe.pin_secret s where s.id = 1
$$;
revoke all on function cafe_private.pin_hash(text) from public, anon, authenticated;

create function cafe.pin_set(p_employee bigint, p_pin text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare e cafe.employees; v_role text;
begin
  if coalesce(p_pin, '') !~ '^[0-9]{6}$' then raise exception 'الرمز لازم يكون ٦ أرقام.'; end if;
  if p_pin ~ '^([0-9])\1{5}$' or p_pin in ('123456', '654321', '012345') then raise exception 'هالرمز سهل التخمين. اختر غيره.'; end if;
  select * into e from cafe.employees where id = p_employee and active;
  if not found or e.account_id is null then raise exception 'الموظف غير موجود أو متوقف.'; end if;
  select role::text into v_role from cafe.profiles where id = e.account_id;
  if v_role not in ('waiter', 'shisha') then raise exception 'رمز الدخول للكرسون ومسؤول الأراكيل فقط.'; end if;
  insert into cafe.staff_pins (employee_id, pin_hash) values (p_employee, cafe_private.pin_hash(p_pin))
  on conflict (employee_id) do update set pin_hash = excluded.pin_hash, updated_at = now();
exception when unique_violation then raise exception 'هالرمز مستعمل لموظف تاني. اختر غيره.';
end $$;

-- التحقق من الرمز مع حد للمحاولات الغلط: ٥ لنفس الجهاز كل ربع ساعة، و٤٠ بالساعة للكل
create function cafe.pin_login(p_pin text, p_ip text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v jsonb; v_ip text := left(coalesce(nullif(btrim(p_ip), ''), '?'), 64);
begin
  perform pg_advisory_xact_lock(hashtext('cafe.pin_login'));
  delete from cafe.pin_failures where at < now() - interval '1 day';
  if (select count(*) from cafe.pin_failures where ip = v_ip and at > now() - interval '15 minutes') >= 5
     or (select count(*) from cafe.pin_failures where at > now() - interval '1 hour') >= 40 then
    return jsonb_build_object('error', 'محاولات غلط كتيرة. انتظر ربع ساعة أو راجع صاحب المحل.');
  end if;
  select jsonb_build_object('user_id', p.id, 'email', p.email) into v
    from cafe.staff_pins s
    join cafe.employees e on e.id = s.employee_id and e.active
    join cafe.profiles p on p.id = e.account_id and p.active and p.role::text in ('waiter', 'shisha')
   where s.pin_hash = cafe_private.pin_hash(coalesce(p_pin, ''));
  if v is null then
    insert into cafe.pin_failures (ip) values (v_ip);
    return jsonb_build_object('error', 'الرمز غير صحيح.');
  end if;
  delete from cafe.pin_failures where ip = v_ip;
  return v;
end $$;

create function cafe.pin_employees() returns bigint[]
language plpgsql stable security definer set search_path = '' as $$
begin
  perform cafe_private.require_manager();
  return coalesce((select array_agg(employee_id) from cafe.staff_pins), '{}');
end $$;

-- توقيف موظف الصالة بيوقف دخوله ونداءاته فورًا، وإرجاعه بيفعّلها
create function cafe_private.sync_hall_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.account_id is not null and new.active is distinct from old.active then
    update cafe.profiles set active = new.active where id = new.account_id and role::text in ('waiter', 'shisha');
  end if;
  return new;
end $$;
revoke all on function cafe_private.sync_hall_account() from public, anon, authenticated;
create trigger employees_sync_hall after update of active on cafe.employees for each row execute function cafe_private.sync_hall_account();

revoke all on function cafe.pin_set(bigint, text), cafe.pin_login(text, text), cafe.pin_employees() from public, anon, authenticated;
grant execute on function cafe.pin_set(bigint, text), cafe.pin_login(text, text) to service_role;
grant execute on function cafe.pin_employees() to authenticated;

notify pgrst, 'reload schema';

revoke execute on function public.place_order(uuid, text, jsonb) from public, anon, authenticated;
commit;

select to_regprocedure('cafe.pin_login(text,text)') is not null as pin_ready,
       not has_function_privilege('anon', 'public.place_order(uuid,text,jsonb)', 'execute') as old_orders_off;
