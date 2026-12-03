-- dd_0031: تعديل طلبات «السجل» (حتى المدفوعة) بموافقة صاحب المحل + خانات الجرد
--   الكاشير بيعمل التعديل وبيبعته، وما بينطبق لحتى يوافق صاحب المحل. تعديل صاحب المحل بينطبق فورًا.
--   العمليات: qty (0 = شيل) · price · note · add (صنف من المنيو) · manual (بند يدوي)
begin;

create table if not exists cafe.edit_requests (
  id bigint generated always as identity primary key,
  order_id bigint not null references cafe.orders(id) on delete cascade,
  ops jsonb not null check (jsonb_typeof(ops) = 'array' and jsonb_array_length(ops) between 1 and 40),
  summary text check (summary is null or char_length(summary) <= 1500),
  reason text not null check (char_length(reason) between 3 and 300),
  old_total bigint not null,
  new_total bigint not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by uuid, requested_by_name text, requested_at timestamptz not null default now(),
  decided_by uuid, decided_at timestamptz
);
create unique index if not exists edit_requests_one_pending on cafe.edit_requests(order_id) where status = 'pending';
alter table cafe.edit_requests enable row level security;
revoke all on cafe.edit_requests from anon, authenticated;
grant select on cafe.edit_requests to authenticated;
drop policy if exists till_read on cafe.edit_requests;
create policy till_read on cafe.edit_requests for select to authenticated using ((select cafe_private.is_till()));
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'cafe' and tablename = 'edit_requests') then
    alter publication supabase_realtime add table cafe.edit_requests;
  end if;
end $$;

-- تطبيق العمليات على الطلب (داخلي): المخزون حسب الفرق، والإجمالي من جديد، والباقي إذا كان مدفوع
create or replace function cafe_private.apply_order_ops(p_order bigint, p_ops jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare o cafe.orders; op jsonb; l cafe.order_items; mi cafe.menu_items; r record; v_qty int; v_price bigint; v_delta int; v_disc bigint; v_tot jsonb;
begin
  select * into o from cafe.orders where id = p_order for update;
  if not found then raise exception 'الطلب غير موجود.'; end if;
  if o.status = 'cancelled' then raise exception 'الطلب محذوف.'; end if;
  if p_ops is null or jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) not between 1 and 40 then raise exception 'التعديل فاضي أو كبير.'; end if;

  for op in select value from jsonb_array_elements(p_ops) loop
    if jsonb_typeof(op) <> 'object' then raise exception 'تعديل غير صالح.'; end if;
    case op->>'op'
      when 'qty', 'price', 'note' then
        if coalesce(op->>'line', '') !~ '^[0-9]{1,15}$' then raise exception 'تعديل غير صالح.'; end if;
        select * into l from cafe.order_items where id = (op->>'line')::bigint and order_id = o.id for update;
        if not found then raise exception 'سطر مو من هالطلب.'; end if;
        if op->>'op' = 'qty' then
          if coalesce(op->>'qty', '') !~ '^[0-9]{1,2}$' or (op->>'qty')::int > 50 then raise exception 'الكمية بين 0 و 50.'; end if;
          v_qty := (op->>'qty')::int; v_delta := v_qty - l.qty;
          if l.item_id is not null and v_delta <> 0 then
            select * into mi from cafe.menu_items where id = l.item_id for update;
            if found and mi.track_stock then
              update cafe.menu_items set stock_qty = greatest(0, stock_qty - v_delta) where id = mi.id;
              insert into cafe.stock_movements (item_id, change, reason, order_id, created_by)
              values (mi.id, -v_delta, case when v_delta > 0 then 'sale' else 'cancel' end::cafe.stock_reason, o.id, auth.uid());
            end if;
          end if;
          if v_qty = 0 then delete from cafe.order_items where id = l.id;
          else update cafe.order_items set qty = v_qty, line_total = (unit_price - unit_discount) * v_qty where id = l.id; end if;
        elsif op->>'op' = 'price' then
          if coalesce(op->>'price', '') !~ '^[0-9]{1,9}$' or (op->>'price')::bigint > 100000000 then raise exception 'السعر غير صالح.'; end if;
          v_price := (op->>'price')::bigint;
          update cafe.order_items set unit_price = v_price, unit_discount = 0, line_total = v_price * qty where id = l.id;
        else
          if char_length(op->>'note') > 200 then raise exception 'الملاحظة طويلة.'; end if;
          update cafe.order_items set note = nullif(btrim(op->>'note'), '') where id = l.id;
        end if;
      when 'add' then
        if coalesce(op->>'item', '') !~ '^[0-9]{1,15}$' or coalesce(op->>'qty', '') !~ '^[0-9]{1,2}$' or (op->>'qty')::int not between 1 and 50 then raise exception 'تعديل غير صالح.'; end if;
        select mi2.*, c.name as category_name into r from cafe.menu_items mi2 join cafe.categories c on c.id = mi2.category_id where mi2.id = (op->>'item')::bigint for update of mi2;
        if not found then raise exception 'الصنف مو موجود بالمنيو.'; end if;
        v_qty := (op->>'qty')::int;
        v_disc := cafe_private.unit_discount(r.id, r.category_id, r.price);
        if op ? 'price' and jsonb_typeof(op->'price') = 'number' then
          if (op->>'price') !~ '^[0-9]{1,9}$' then raise exception 'السعر غير صالح.'; end if;
          v_price := (op->>'price')::bigint; if v_price <> r.price - v_disc then v_disc := 0; else v_price := r.price; end if;
        else v_price := r.price; end if;
        insert into cafe.order_items (order_id, item_id, item_name, category_name, unit_price, unit_discount, qty, note, line_total)
        values (o.id, r.id, r.name, r.category_name, v_price, v_disc, v_qty, null, (v_price - v_disc) * v_qty);
        if r.track_stock then
          update cafe.menu_items set stock_qty = greatest(0, stock_qty - v_qty) where id = r.id;
          insert into cafe.stock_movements (item_id, change, reason, order_id, created_by) values (r.id, -v_qty, 'sale', o.id, auth.uid());
        end if;
      when 'manual' then
        if char_length(btrim(coalesce(op->>'name', ''))) not between 1 and 80 or coalesce(op->>'qty', '') !~ '^[0-9]{1,2}$' or (op->>'qty')::int not between 1 and 50
           or coalesce(op->>'price', '') !~ '^[0-9]{1,9}$' then raise exception 'بند يدوي غير صالح.'; end if;
        insert into cafe.order_items (order_id, item_id, item_name, category_name, unit_price, unit_discount, qty, note, line_total)
        values (o.id, null, btrim(op->>'name'), 'يدوي', (op->>'price')::bigint, 0, (op->>'qty')::int, null, (op->>'price')::bigint * (op->>'qty')::int);
      else raise exception 'تعديل غير صالح.';
    end case;
  end loop;

  if not exists (select 1 from cafe.order_items where order_id = o.id) then raise exception 'ما بيصير الطلب يضل بلا أصناف (احذف الطلب بدل هيك).'; end if;
  v_tot := cafe_private.retotal(o.id);
  if o.paid_at is not null then   -- مدفوع: الباقي حسب الإجمالي الجديد (بالسالب = الزبون عليه فرق)
    update cafe.orders set change_due = case when payment_method = 'cash' then amount_received - (v_tot->>'total')::bigint else 0 end,
      amount_received = case when payment_method = 'cash' then amount_received else (v_tot->>'total')::bigint end
     where id = o.id;
  end if;
  return v_tot;
end $$;
revoke all on function cafe_private.apply_order_ops(bigint, jsonb) from public, anon, authenticated;

-- الكاشير بيبعت التعديل (أو صاحب المحل بيطبّقه فورًا)
create or replace function cafe.request_order_edit(p_order_id bigint, p_ops jsonb, p_reason text, p_summary text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare o cafe.orders; v_reason text; v_new bigint; v_id bigint; v_mgr boolean;
begin
  perform cafe_private.require_till();
  select * into o from cafe.orders where id = p_order_id;
  if not found or o.status = 'cancelled' or o.merged_into is not null then raise exception 'الطلب غير موجود أو محذوف.'; end if;
  if exists (select 1 from cafe.edit_requests where order_id = o.id and status = 'pending') then raise exception 'في تعديل لهالطلب ناطر موافقة صاحب المحل.'; end if;
  v_reason := cafe_private.need_reason(p_reason);
  v_mgr := cafe_private.is_manager();
  -- منجرّب التعديل ومنرجع عنه، لنعرف الإجمالي الجديد ونتأكد إنو صحيح
  begin
    v_new := (cafe_private.apply_order_ops(o.id, p_ops)->>'total')::bigint;
    raise exception using errcode = 'P0099', message = v_new::text;
  exception when sqlstate 'P0099' then v_new := sqlerrm::bigint;
  end;
  insert into cafe.edit_requests (order_id, ops, summary, reason, old_total, new_total, status, requested_by, requested_by_name, decided_by, decided_at)
  values (o.id, p_ops, left(p_summary, 1500), v_reason, o.total, v_new, case when v_mgr then 'approved' else 'pending' end, auth.uid(),
          (select full_name from cafe.profiles where id = auth.uid()), case when v_mgr then auth.uid() end, case when v_mgr then now() end)
  returning id into v_id;
  if v_mgr then
    perform cafe_private.apply_order_ops(o.id, p_ops);
    perform cafe_private.audit('تعديل طلب من السجل', format('طلب #%s', o.id), format('%s ← %s · %s', o.total, v_new, v_reason));
  else
    perform cafe_private.audit('طلب تعديل طلب', format('طلب #%s', o.id), format('%s ← %s · %s', o.total, v_new, v_reason));
  end if;
  return jsonb_build_object('id', v_id, 'applied', v_mgr, 'old_total', o.total, 'new_total', v_new);
end $$;

-- صاحب المحل بيوافق أو بيرفض
create or replace function cafe.decide_order_edit(p_id bigint, p_approve boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r cafe.edit_requests; v_tot jsonb;
begin
  perform cafe_private.require_manager();
  select * into r from cafe.edit_requests where id = p_id for update;
  if not found or r.status <> 'pending' then raise exception 'الطلب مو موجود أو انحسم من قبل.'; end if;
  if coalesce(p_approve, false) then
    v_tot := cafe_private.apply_order_ops(r.order_id, r.ops);
    update cafe.edit_requests set status = 'approved', decided_by = auth.uid(), decided_at = now(), new_total = (v_tot->>'total')::bigint where id = r.id;
    perform cafe_private.audit('موافقة على تعديل طلب', format('طلب #%s', r.order_id), format('%s ← %s · %s', r.old_total, v_tot->>'total', r.reason));
  else
    update cafe.edit_requests set status = 'rejected', decided_by = auth.uid(), decided_at = now() where id = r.id;
    perform cafe_private.audit('رفض تعديل طلب', format('طلب #%s', r.order_id), r.reason);
  end if;
  return jsonb_build_object('order_id', r.order_id, 'approved', coalesce(p_approve, false), 'total', v_tot->>'total');
end $$;

revoke all on function cafe.request_order_edit(bigint, jsonb, text, text) from public, anon;
revoke all on function cafe.decide_order_edit(bigint, boolean) from public, anon;
grant execute on function cafe.request_order_edit(bigint, jsonb, text, text) to authenticated;
grant execute on function cafe.decide_order_edit(bigint, boolean) to authenticated;

-- خانات الجرد: صاحب المحل بيحدد خانات (قسم أو أصناف) لتنعدّ مبيعاتها بأي فترة (مثلاً «الأراكيل»)
alter table cafe.settings add column if not exists stock_counters jsonb not null default '[]';
alter table cafe.settings drop constraint if exists settings_stock_counters_ok;
alter table cafe.settings add constraint settings_stock_counters_ok check (jsonb_typeof(stock_counters) = 'array' and jsonb_array_length(stock_counters) <= 40 and length(stock_counters::text) <= 20000);
grant select (stock_counters), update (stock_counters) on cafe.settings to authenticated;

notify pgrst, 'reload schema';
commit;
