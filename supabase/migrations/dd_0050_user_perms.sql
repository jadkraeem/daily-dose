-- dd_0050: صلاحيات لكل كاشير وحده + صلاحية «الإعدادات العامة»
-- صاحب المحل يفتح الصلاحيات إمّا لكل الكاشيرية (cashier_perms من dd_0046) أو لحساب كاشير محدد (user_perms).
-- القفل في القاعدة: cafe_private.can() يجمع الاثنين. حسابات الدخول وصفحة الصلاحيات تبقى لصاحب المحل وحده.

create table if not exists cafe_private.user_perms (
  user_id uuid primary key references cafe.profiles(id) on delete cascade,
  perms text[] not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by uuid
);
revoke all on cafe_private.user_perms from public, anon, authenticated;

create or replace function cafe_private.perm_keys()
returns text[] language sql immutable set search_path to '' as $$
  select array['reports','inventory','orders','expenses','loyalty','employees','prices','audit','settings']::text[];
$$;

create or replace function cafe_private.can(p_perm text)
returns boolean language sql stable security definer set search_path to '' as $$
  select cafe_private.is_manager()
      or (coalesce(cafe_private.role() = 'cashier', false)
          and (exists (select 1 from cafe_private.cashier_perms c where c.id = 1 and p_perm = any(c.perms))
               or exists (select 1 from cafe_private.user_perms u where u.user_id = auth.uid() and p_perm = any(u.perms))));
$$;

create or replace function cafe.my_perms()
returns text[] language sql stable security definer set search_path to '' as $$
  select case when cafe_private.is_manager() then cafe_private.perm_keys()
              when coalesce(cafe_private.role() = 'cashier', false) then array(
                select distinct k from unnest(coalesce((select perms from cafe_private.cashier_perms where id = 1), '{}')
                                              || coalesce((select perms from cafe_private.user_perms where user_id = auth.uid()), '{}')) k order by 1)
              else '{}'::text[] end;
$$;

-- حسابات الكاشير وصلاحيات كل منها (لصاحب المحل)
create or replace function cafe.perms_users()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform cafe_private.require_manager();
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', coalesce(nullif(p.full_name, ''), 'كاشير'),
                     'perms', to_jsonb(coalesce(u.perms, '{}'))) order by p.full_name)
                   from cafe.profiles p left join cafe_private.user_perms u on u.user_id = p.id
                  where p.active and p.role = 'cashier'), '[]'::jsonb);
end $$;

create or replace function cafe.perms_user_save(p_user uuid, p_perms text[])
returns void language plpgsql security definer set search_path to '' as $$
declare v_name text; v_old text[]; v_new text[];
begin
  perform cafe_private.require_manager();
  select coalesce(nullif(full_name, ''), 'كاشير') into v_name from cafe.profiles where id = p_user and active and role = 'cashier';
  if not found then raise exception 'الحساب غير موجود أو ليس كاشيراً.'; end if;
  if p_perms is null or cardinality(p_perms) > 20 then raise exception 'قائمة الصلاحيات غير صالحة.'; end if;
  if exists (select 1 from unnest(p_perms) k where not (k = any(cafe_private.perm_keys()))) then raise exception 'صلاحية غير معروفة.'; end if;
  v_old := coalesce((select perms from cafe_private.user_perms where user_id = p_user), '{}');
  v_new := array(select distinct k from unnest(p_perms) k order by 1);
  if cardinality(v_new) = 0 then
    delete from cafe_private.user_perms where user_id = p_user;
  else
    insert into cafe_private.user_perms (user_id, perms, updated_at, updated_by) values (p_user, v_new, now(), auth.uid())
    on conflict (user_id) do update set perms = excluded.perms, updated_at = now(), updated_by = auth.uid();
  end if;
  if array(select unnest(v_old) order by 1) is distinct from v_new then
    perform cafe_private.audit('صلاحيات ' || v_name, coalesce(nullif(array_to_string(v_new, '، '), ''), 'لا شيء'), null);
  end if;
end $$;

revoke all on function cafe.perms_users(), cafe.perms_user_save(uuid, text[]) from public, anon;
grant execute on function cafe.perms_users(), cafe.perms_user_save(uuid, text[]) to authenticated;

-- «الإعدادات العامة» صارت صلاحية تُفتح
alter policy owner_update on cafe.settings
  using ((select cafe_private.can('settings'))) with check ((select cafe_private.can('settings')));
