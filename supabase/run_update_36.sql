-- dd_0036: سجل الطباعة (فواتير الزبون، ورق المطبخ، تقارير الورديات)
--   السجل بينكتب بس عن طريق cafe.log_print، وما بيقدر أي حساب من الموقع يعدّله أو يمسحه.
begin;

create table if not exists cafe.print_log (
  id bigint generated always as identity primary key,
  ref uuid not null unique,                 -- رقم الطبعة من الجهاز: إذا انعاد الإرسال ما بتتسجّل مرتين
  at timestamptz not null default now(),
  kind text not null check (kind in ('invoice', 'kitchen', 'shift')),
  ref_id bigint,                            -- رقم الطلب أو الوردية (فاضي للطلب المحفوظ بدون نت)
  doc_no text not null default '',
  order_at timestamptz,
  total bigint,
  copy int not null default 1,
  offline boolean not null default false,
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object' and char_length(snapshot::text) <= 40000),
  printed_by uuid, printed_by_name text, printed_by_role text,
  logged_at timestamptz not null default now()
);
create index if not exists print_log_at_idx on cafe.print_log(at desc);
create index if not exists print_log_doc_idx on cafe.print_log(kind, ref_id);
alter table cafe.print_log enable row level security;
revoke all on cafe.print_log from public, anon, authenticated;
grant select on cafe.print_log to authenticated;
drop policy if exists till_read on cafe.print_log;
-- تقرير وردية لسا مفتوحة فيه المبلغ المتوقع، فبيشوفه صاحب المحل بس (العدّ الأعمى)
create policy till_read on cafe.print_log for select to authenticated
  using ((select cafe_private.is_till()) and ((select cafe_private.is_manager()) or kind <> 'shift' or snapshot->>'status' is distinct from 'open'));

create or replace function cafe.log_print(p_ref uuid, p_kind text, p_ref_id bigint, p_snapshot jsonb,
  p_offline boolean default false, p_at timestamptz default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_snap jsonb; v_server jsonb; v_at timestamptz; v_order_at timestamptz; v_total bigint; v_no text; v_copy int; v_id bigint; v_off boolean := coalesce(p_offline, false);
begin
  perform cafe_private.require_till();
  if p_ref is null or p_kind is null or p_kind not in ('invoice', 'kitchen', 'shift')
     or p_snapshot is null or jsonb_typeof(p_snapshot) <> 'object' or char_length(p_snapshot::text) > 40000 then
    raise exception 'بيانات الطباعة غير صالحة.';
  end if;
  select id into v_id from cafe.print_log where ref = p_ref;
  if found then return jsonb_build_object('id', v_id, 'repeated', true); end if;
  v_snap := p_snapshot;
  -- نسخة من السجل نفسه: منسجّل نفس الورقة المحفوظة
  if jsonb_typeof(p_snapshot->'copy_of') = 'number' then
    select snapshot into v_server from cafe.print_log where id = (p_snapshot->>'copy_of')::bigint and kind = p_kind;
    if v_server is null then raise exception 'الورقة الأصلية غير موجودة بالسجل.'; end if;
    select offline into v_off from cafe.print_log where id = (p_snapshot->>'copy_of')::bigint;
    v_snap := v_server;
  -- الفاتورة وتقرير الوردية: الأرقام من القاعدة، مو من المتصفح
  elsif not v_off and p_ref_id is not null then
    if p_kind = 'invoice' then
      select to_jsonb(o) || jsonb_build_object('order_items',
               (select coalesce(jsonb_agg(to_jsonb(i) order by i.id), '[]'::jsonb) from cafe.order_items i where i.order_id = o.id))
        into v_server from cafe.orders o where o.id = p_ref_id;
    elsif p_kind = 'shift' then
      v_server := to_jsonb(cafe.shift_summary(p_ref_id));
    end if;
    if v_server is not null and char_length(v_server::text) <= 40000 then v_snap := v_server; end if;
  end if;
  v_at := case when p_at between now() - interval '7 days' and now() + interval '5 minutes' then p_at else now() end;
  begin
    v_order_at := coalesce(v_snap->>'created_at', v_snap->>'opened_at')::timestamptz;
  exception when others then v_order_at := null;
  end;
  if p_kind = 'invoice' and jsonb_typeof(v_snap->'total') = 'number' then v_total := round((v_snap->>'total')::numeric); end if;
  v_no := left(coalesce(p_ref_id::text, v_snap->>'id', ''), 30);
  perform pg_advisory_xact_lock(hashtext('cafe.print_log'), hashtext(p_kind || v_no));
  select count(*) + 1 into v_copy from cafe.print_log
    where kind = p_kind and doc_no = v_no and order_at is not distinct from v_order_at;
  insert into cafe.print_log (ref, at, kind, ref_id, doc_no, order_at, total, copy, offline, snapshot, printed_by, printed_by_name, printed_by_role)
  select p_ref, v_at, p_kind, p_ref_id, v_no, v_order_at, v_total, v_copy, v_off, v_snap, auth.uid(), pr.full_name, pr.role::text
    from (select 1) x left join cafe.profiles pr on pr.id = auth.uid()
  on conflict (ref) do nothing
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'copy', v_copy);
end $$;

revoke all on function cafe.log_print(uuid, text, bigint, jsonb, boolean, timestamptz) from public, anon;
grant execute on function cafe.log_print(uuid, text, bigint, jsonb, boolean, timestamptz) to authenticated;

-- النسخة الاحتياطية صارت تشمل سجل الطباعة وطلبات تعديل المصاريف
create or replace function cafe.backup_export() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform cafe_private.require_till();
  select jsonb_build_object(
    'format', 'dailydose-backup', 'version', 1, 'created_at', now(),
    'tables', jsonb_build_object(
      'settings',        (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from cafe.settings t),
      'categories',      (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.categories t),
      'menu_items',      (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.menu_items t),
      'item_usd',        (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from cafe.item_usd t),
      'fx_settings',     (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from cafe.fx_settings t),
      'offers',          (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.offers t),
      'events',          (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.events t),
      'menu_style',      (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from cafe.menu_style t),
      'cafe_tables',     (select coalesce(jsonb_agg(to_jsonb(t) order by t.number), '[]') from cafe.cafe_tables t),
      'orders',          (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.orders t),
      'order_items',     (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.order_items t),
      'cancel_requests', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.cancel_requests t),
      'service_calls',   (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.service_calls t),
      'shifts',          (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.shifts t),
      'expenses',        (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.expenses t),
      'employees',       (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.employees t),
      'salary_payments', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.salary_payments t),
      'stock_movements', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.stock_movements t),
      'ingredients',     (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.ingredients t),
      'recipe_lines',    (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from cafe.recipe_lines t),
      'ingredient_movements', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.ingredient_movements t),
      'loyalty_settings',(select coalesce(jsonb_agg(to_jsonb(t)), '[]') from cafe.loyalty_settings t),
      'loyalty_cards',   (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.loyalty_cards t),
      'loyalty_events',  (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.loyalty_events t),
      'profiles',        (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'full_name', t.full_name, 'role', t.role, 'active', t.active)), '[]') from cafe.profiles t),
      'expense_requests', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.expense_requests t),
      'print_log',       (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.print_log t),
      'audit_log',       (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.audit_log t)
    )) into v;
  return v;
end $$;

notify pgrst, 'reload schema';
commit;
