-- Daily Dose — تحديث رموز العمال (يُشغَّل مرة واحدة من SQL Editor). إضافة وتعديل دوال فقط، بلا حذف بيانات.
begin;
-- =============================================================
-- Daily Dose — dd_0013: كل العمال (مطبخ، كرسون، أراكيل) برمز PIN، والكاشير بيدير رموزهم
-- الإيميل وكلمة السر لصاحب المحل والكاشير فقط.
-- =============================================================
create table cafe.account_pins (
  profile_id  uuid primary key references cafe.profiles(id) on delete cascade,
  pin_hash    text not null unique,
  updated_at  timestamptz not null default now()
);
alter table cafe.account_pins enable row level security;
revoke all on cafe.account_pins from public, anon, authenticated;
grant all on cafe.account_pins to service_role;
-- نقل أي رموز قديمة (مربوطة بموظف) إلى الحساب
insert into cafe.account_pins (profile_id, pin_hash)
  select e.account_id, s.pin_hash from cafe.staff_pins s join cafe.employees e on e.id = s.employee_id where e.account_id is not null
  on conflict do nothing;

create function cafe.pin_set_account(p_account uuid, p_pin text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if coalesce(p_pin, '') !~ '^[0-9]{6}$' then raise exception 'الرمز لازم يكون ٦ أرقام.'; end if;
  if p_pin ~ '^([0-9])\1{5}$' or p_pin in ('123456', '654321', '012345') then raise exception 'هالرمز سهل التخمين. اختر غيره.'; end if;
  if not exists (select 1 from cafe.profiles where id = p_account and role::text in ('kitchen', 'waiter', 'shisha')) then
    raise exception 'رمز الدخول للمطبخ والكرسون والأراكيل فقط.';
  end if;
  insert into cafe.account_pins (profile_id, pin_hash) values (p_account, cafe_private.pin_hash(p_pin))
  on conflict (profile_id) do update set pin_hash = excluded.pin_hash, updated_at = now();
exception when unique_violation then raise exception 'هالرمز مستعمل لعامل تاني. اختر غيره.';
end $$;

create or replace function cafe.pin_login(p_pin text, p_ip text) returns jsonb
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
    from cafe.account_pins s
    join cafe.profiles p on p.id = s.profile_id and p.active and p.role::text in ('kitchen', 'waiter', 'shisha')
   where s.pin_hash = cafe_private.pin_hash(coalesce(p_pin, ''))
     and not exists (select 1 from cafe.employees e where e.account_id = p.id and not e.active);
  if v is null then
    insert into cafe.pin_failures (ip) values (v_ip);
    return jsonb_build_object('error', 'الرمز غير صحيح.');
  end if;
  delete from cafe.pin_failures where ip = v_ip;
  return v;
end $$;

-- قائمة عمال الرمز (لصاحب المحل والكاشير): بدون أي رمز أو إيميل
create function cafe.pin_accounts() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform cafe_private.require_till();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'role', p.role, 'active', p.active,
      'has_pin', exists (select 1 from cafe.account_pins s where s.profile_id = p.id)) order by p.created_at), '[]')
    from cafe.profiles p where p.role::text in ('kitchen', 'waiter', 'shisha'));
end $$;

create or replace function cafe.pin_employees() returns bigint[]
language plpgsql stable security definer set search_path = '' as $$
begin
  perform cafe_private.require_manager();
  return coalesce((select array_agg(e.id) from cafe.employees e join cafe.account_pins s on s.profile_id = e.account_id), '{}');
end $$;

-- توقيف/إرجاع موظف بيشمل حساب المطبخ كمان
create or replace function cafe_private.sync_hall_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.account_id is not null and new.active is distinct from old.active then
    update cafe.profiles set active = new.active where id = new.account_id and role::text in ('kitchen', 'waiter', 'shisha');
  end if;
  return new;
end $$;

revoke all on function cafe.pin_set_account(uuid, text), cafe.pin_accounts() from public, anon, authenticated;
grant execute on function cafe.pin_set_account(uuid, text) to service_role;
grant execute on function cafe.pin_accounts() to authenticated;
notify pgrst, 'reload schema';
commit;

select to_regprocedure('cafe.pin_accounts()') is not null as ready;
