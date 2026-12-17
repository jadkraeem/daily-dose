-- dd_0046: صفحة «الصلاحيات» — صاحب المحل يفتح للكاشير عمليات كانت له وحده.
-- القفل في القاعدة: cafe_private.can('مفتاح') بدل is_manager()، وcafe_private.require_perm بدل require_manager()،
-- في الدوال المعنية فقط. صاحب المحل يبقى له كل شيء. الإعدادات العامة وحسابات الدخول وهذه الصفحة تبقى له وحده.

create table if not exists cafe_private.cashier_perms (
  id int primary key default 1 check (id = 1),
  perms text[] not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by uuid
);
revoke all on cafe_private.cashier_perms from public, anon, authenticated;

create or replace function cafe_private.perm_keys()
returns text[] language sql immutable set search_path to '' as $$
  select array['reports','inventory','orders','expenses','loyalty','employees','prices','audit']::text[];
$$;

create or replace function cafe_private.can(p_perm text)
returns boolean language sql stable security definer set search_path to '' as $$
  select cafe_private.is_manager()
      or (coalesce(cafe_private.role() = 'cashier', false)
          and exists (select 1 from cafe_private.cashier_perms c where c.id = 1 and p_perm = any(c.perms)));
$$;

create or replace function cafe_private.require_perm(p_perm text)
returns void language plpgsql stable security definer set search_path to '' as $$
begin
  if not cafe_private.can(p_perm) then raise exception 'هذه العملية لصاحب المحل فقط.' using errcode = '42501'; end if;
end $$;

-- صلاحياتي (للواجهة فقط): صاحب المحل كل المفاتيح، والكاشير ما فُتح له
create or replace function cafe.my_perms()
returns text[] language sql stable security definer set search_path to '' as $$
  select case when cafe_private.is_manager() then cafe_private.perm_keys()
              when coalesce(cafe_private.role() = 'cashier', false) then coalesce((select perms from cafe_private.cashier_perms where id = 1), '{}')
              else '{}'::text[] end;
$$;

create or replace function cafe.perms_get()
returns text[] language plpgsql stable security definer set search_path to '' as $$
begin
  perform cafe_private.require_manager();
  return coalesce((select perms from cafe_private.cashier_perms where id = 1), '{}');
end $$;

create or replace function cafe.perms_save(p_perms text[])
returns void language plpgsql security definer set search_path to '' as $$
declare v_old text[]; v_new text[];
begin
  perform cafe_private.require_manager();
  if p_perms is null or cardinality(p_perms) > 20 then raise exception 'قائمة الصلاحيات غير صالحة.'; end if;
  if exists (select 1 from unnest(p_perms) k where not (k = any(cafe_private.perm_keys()))) then raise exception 'صلاحية غير معروفة.'; end if;
  v_old := coalesce((select perms from cafe_private.cashier_perms where id = 1), '{}');
  v_new := array(select distinct k from unnest(p_perms) k order by 1);
  insert into cafe_private.cashier_perms (id, perms, updated_at, updated_by) values (1, v_new, now(), auth.uid())
  on conflict (id) do update set perms = excluded.perms, updated_at = now(), updated_by = auth.uid();
  if array(select unnest(v_old) order by 1) is distinct from v_new then
    perform cafe_private.audit('صلاحيات الكاشير', coalesce(nullif(array_to_string(v_new, '، '), ''), 'لا شيء'), null);
  end if;
end $$;

revoke all on function cafe.my_perms(), cafe.perms_get(), cafe.perms_save(text[]) from public, anon;
grant execute on function cafe.my_perms(), cafe.perms_get(), cafe.perms_save(text[]) to authenticated;
revoke all on function cafe_private.can(text), cafe_private.require_perm(text), cafe_private.perm_keys() from public, anon;
grant execute on function cafe_private.can(text) to authenticated;   -- تستعمله سياسات RLS

-- تبديل الفحص في الدوال المعنية (مع التأكد أن الدالة فيها الفحص فعلاً)
do $mig$
declare r record; d text; n text;
  m constant jsonb := '{
    "reports":   ["report_sales","report_pnl","report_items"],
    "inventory": ["costing_data","save_ingredient","delete_ingredient","save_recipe","report_inventory","move_ingredient","adjust_stock"],
    "orders":    ["decide_cancel","decide_order_edit","cancel_now","delete_order","edit_line","request_order_edit"],
    "expenses":  ["decide_expense_edit","void_expense","request_expense_edit","add_expense"],
    "loyalty":   ["loyalty_delete_card","loyalty_edit_card","loyalty_save_settings","wheel_save","wheel_get"],
    "employees": ["delete_employee","pay_employee","pay_salary","void_salary","pin_employees"],
    "prices":    ["set_usd_rate","set_item_usd","set_item_usd_out","bulk_price_out"]
  }'::jsonb;
  k text; f text; cnt int;
begin
  for k in select jsonb_object_keys(m) loop
    for f in select jsonb_array_elements_text(m->k) loop
      cnt := 0;
      for r in select p.oid from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname in ('cafe', 'cafe_private') and p.proname = f loop
        d := pg_get_functiondef(r.oid);
        n := replace(replace(d, 'cafe_private.require_manager()', format('cafe_private.require_perm(%L)', k)), 'cafe_private.is_manager()', format('cafe_private.can(%L)', k));
        if n = d then raise exception 'dd_0046: لا فحص في %', r.oid::regprocedure; end if;
        execute n; cnt := cnt + 1;
      end loop;
      if cnt = 0 then raise exception 'dd_0046: الدالة % غير موجودة', f; end if;
    end loop;
  end loop;
end $mig$;

-- القراءة المباشرة من الجداول (RLS)
alter policy owner_read on cafe.audit_log using ((select cafe_private.can('audit')));
alter policy owner_read on cafe.employees using ((select cafe_private.can('employees')));
alter policy owner_insert on cafe.employees with check ((select cafe_private.can('employees')));
alter policy owner_update on cafe.employees using ((select cafe_private.can('employees'))) with check ((select cafe_private.can('employees')));
alter policy owner_read on cafe.salary_payments using ((select cafe_private.can('employees')));
alter policy owner_read on cafe.fx_settings using ((select cafe_private.can('prices')));
alter policy owner_read on cafe.item_usd using ((select cafe_private.can('prices')));
