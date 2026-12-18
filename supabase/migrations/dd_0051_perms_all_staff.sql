-- dd_0051: الصلاحيات لكل حسابات الفريق (كاشير، مطبخ، كرسون، أراكيل)، مع إطفاء الأقسام المفتوحة لهم تلقائياً
-- off = مفاتيح الأقسام المطفأة لهذا الحساب (تبويبات الكاشير، أو 'kitchen' لشاشة المطبخ، أو 'calls' لشاشة الصالة)
-- (طُبِّقت عبر MCP)

alter table cafe_private.user_perms add column if not exists off text[] not null default '{}';

-- الأقسام المطفأة للحساب الحالي
create or replace function cafe.my_off()
returns text[] language sql stable security definer set search_path to '' as $$
  select coalesce((select off from cafe_private.user_perms where user_id = auth.uid()), '{}');
$$;
revoke all on function cafe.my_off() from public, anon;
grant execute on function cafe.my_off() to authenticated;

-- كل الحسابات الفعّالة عدا صاحب المحل
create or replace function cafe.perms_users()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform cafe_private.require_manager();
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'role', p.role,
                     'name', coalesce(nullif(p.full_name, ''), 'موظف'),
                     'perms', to_jsonb(coalesce(u.perms, '{}')), 'off', to_jsonb(coalesce(u.off, '{}')))
                   order by array_position(array['cashier','kitchen','waiter','shisha'], p.role::text), p.full_name)
                   from cafe.profiles p left join cafe_private.user_perms u on u.user_id = p.id
                  where p.active and p.role <> 'manager'), '[]'::jsonb);
end $$;

-- حفظ حساب واحد: صلاحيات إضافية (للكاشير فقط) وأقسام مطفأة (لأي دور)
create or replace function cafe.perms_user_set(p_user uuid, p_perms text[], p_off text[])
returns void language plpgsql security definer set search_path to '' as $$
declare v_name text; v_role text; v_old text[]; v_old_off text[]; v_new text[]; v_off text[];
begin
  perform cafe_private.require_manager();
  select coalesce(nullif(full_name, ''), 'موظف'), role::text into v_name, v_role from cafe.profiles where id = p_user and active and role <> 'manager';
  if not found then raise exception 'الحساب غير موجود أو غير فعّال.'; end if;
  if p_perms is null or cardinality(p_perms) > 20 then raise exception 'قائمة الصلاحيات غير صالحة.'; end if;
  if exists (select 1 from unnest(p_perms) k where not (k = any(cafe_private.perm_keys()))) then raise exception 'صلاحية غير معروفة.'; end if;
  if v_role <> 'cashier' and cardinality(p_perms) > 0 then raise exception 'الصلاحيات الإضافية للكاشير فقط.'; end if;
  if p_off is null or cardinality(p_off) > 40 or exists (select 1 from unnest(p_off) k where k !~ '^[a-z-]{2,30}$') then raise exception 'قائمة الأقسام غير صالحة.'; end if;
  select perms, off into v_old, v_old_off from cafe_private.user_perms where user_id = p_user;
  v_new := array(select distinct k from unnest(p_perms) k order by 1);
  v_off := array(select distinct k from unnest(p_off) k order by 1);
  if cardinality(v_new) = 0 and cardinality(v_off) = 0 then
    delete from cafe_private.user_perms where user_id = p_user;
  else
    insert into cafe_private.user_perms (user_id, perms, off, updated_at, updated_by) values (p_user, v_new, v_off, now(), auth.uid())
    on conflict (user_id) do update set perms = excluded.perms, off = excluded.off, updated_at = now(), updated_by = auth.uid();
  end if;
  if coalesce(v_old, '{}') is distinct from v_new or coalesce(v_old_off, '{}') is distinct from v_off then
    perform cafe_private.audit('صلاحيات ' || v_name,
      'إضافية: ' || coalesce(nullif(array_to_string(v_new, '، '), ''), 'لا شيء') || ' · أقسام مطفأة: ' || coalesce(nullif(array_to_string(v_off, '، '), ''), 'لا شيء'), null);
  end if;
end $$;
revoke all on function cafe.perms_user_set(uuid, text[], text[]) from public, anon;
grant execute on function cafe.perms_user_set(uuid, text[], text[]) to authenticated;
