-- تحديث 25 لـ 29 مرة وحدة (كل ملف بمعاملة لحالها، وتشغيله مرتين ما بيضر)

-- dd_0025: التحصيل وقت انقطاع النت
-- الكاشير بيحصّل على الجهاز، والدفعة بترتفع لحالها لما يرجع النت.
-- كل دفعة إلها رقم فريد (pay_ref) فإعادة إرسالها ما بتسجّلها مرتين.
begin;

alter table cafe.orders add column if not exists pay_ref uuid;
create unique index if not exists orders_pay_ref_once on cafe.orders(pay_ref) where pay_ref is not null;

create or replace function cafe.pos_pay_offline(p_ref uuid, p_order_id bigint, p_order_ref uuid, p_method text, p_received bigint, p_paid_at timestamptz)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare o cafe.orders; v_at timestamptz; v_shift bigint; v_recv bigint; v_short bigint := 0;
begin
  perform cafe_private.require_till();
  if p_ref is null then raise exception 'رقم الدفعة من الجهاز ناقص.'; end if;
  perform pg_advisory_xact_lock(hashtext('cafe.pos_pay:' || p_ref::text));

  select * into o from cafe.orders where pay_ref = p_ref;
  if found then   -- وصلت من قبل
    return jsonb_build_object('order_id', o.id, 'total', o.total, 'received', o.amount_received, 'change', o.change_due,
      'method', o.payment_method, 'duplicate', true);
  end if;

  if p_order_id is not null then select * into o from cafe.orders where id = p_order_id for update;
  else select * into o from cafe.orders where client_ref = p_order_ref for update; end if;
  if not found then raise exception 'الطلب لسا ما ارتفع أو مو موجود.'; end if;
  if o.merged_into is not null then raise exception 'الطلب انضم للطلب #% — حصّله من هناك.', o.merged_into; end if;
  if o.status = 'cancelled' then raise exception 'الطلب #% انحذف قبل ما يرتفع التحصيل.', o.id; end if;
  if o.paid_at is not null then raise exception 'الطلب #% مدفوع من قبل.', o.id; end if;
  if p_method is null or p_method not in ('cash', 'card') then raise exception 'طريقة الدفع غير صالحة.'; end if;
  if p_received is not null and (p_received < 0 or p_received > 1000000000000) then raise exception 'المبلغ غير صالح.'; end if;

  -- وقت الدفع الحقيقي بشرط يكون منطقي (آخر ٧ أيام)
  v_at := case when p_paid_at between now() - interval '7 days' and now() + interval '5 minutes' then least(p_paid_at, now()) else now() end;

  -- الوردية اللي كانت مفتوحة وقت الدفع، وإذا تسكّرت: المفتوحة هلق
  select id into v_shift from cafe.shifts where status = 'open' and opened_at <= v_at order by opened_at desc limit 1;
  if v_shift is null then select id into v_shift from cafe.shifts where status = 'open' order by opened_at desc limit 1; end if;
  if v_shift is null then raise exception 'لا توجد وردية مفتوحة. افتح وردية لترتفع الدفعات الناطرة.'; end if;

  if p_method = 'cash' then
    v_recv := coalesce(p_received, o.total);
    if v_recv < o.total then v_short := o.total - v_recv; v_recv := o.total; end if;   -- المبلغ تغيّر على السيرفر: منسجّل الفرق
  else v_recv := o.total; end if;

  update cafe.orders set paid_at = v_at, payment_method = p_method, amount_received = v_recv, change_due = v_recv - o.total,
    paid_by = auth.uid(), shift_id = v_shift, pay_ref = p_ref where id = o.id;
  perform cafe_private.audit('تحصيل بدون نت', format('طلب #%s (%s)', o.id, o.total),
    concat_ws(' · ', case when p_method = 'cash' then 'نقدي' else 'بطاقة' end,
      'وقت الدفع ' || to_char(v_at at time zone 'Asia/Damascus', 'YYYY-MM-DD HH24:MI'),
      case when v_short > 0 then format('المبلغ على الجهاز كان أقل بـ %s', v_short) end));
  return jsonb_build_object('order_id', o.id, 'total', o.total, 'received', v_recv, 'change', v_recv - o.total, 'method', p_method, 'short', v_short);
end $$;

revoke all on function cafe.pos_pay_offline(uuid, bigint, uuid, text, bigint, timestamptz) from public, anon;
grant execute on function cafe.pos_pay_offline(uuid, bigint, uuid, text, bigint, timestamptz) to authenticated;

notify pgrst, 'reload schema';
commit;

-- dd_0026: قفل النظام القديم (مخطط public)
-- النظام الشغّال كلّه بمخطط cafe. القديم ما حدا بيستعمله، فمنسحب صلاحيات الزوار والموظفين عليه.
-- ما بينحذف شي: الجداول والبيانات القديمة بتضل محفوظة، وبترجع بأمر grant إذا لزم.
begin;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from anon, authenticated, public;

-- أي جدول أو دالة جديدة بـpublic ما بتنفتح لحالها
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated, public;

notify pgrst, 'reload schema';
commit;

-- dd_0027: تعديل كامل لسطر بالطلب: الكمية، الملاحظة، أو شيله
--   الزيادة مسموحة قبل الدفع. التنقيص أو الشيل: الكاشير قبل ما تنطبع فاتورة الزبون، وصاحب المحل دايمًا قبل الدفع.
--   المخزون بيتعدّل حسب الفرق، وكل تعديل بسجل التتبع.
begin;

create or replace function cafe.edit_line(p_line_id bigint, p_qty int, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare l cafe.order_items; o cafe.orders; mi cafe.menu_items; v_note text := nullif(btrim(p_note), ''); v_delta int; v_lines int;
begin
  select * into l from cafe.order_items where id = p_line_id;
  if not found then raise exception 'السطر غير موجود.'; end if;
  o := cafe_private.editable_order(l.order_id);   -- مدير أو كاشير، والطلب مو مدفوع ولا محذوف
  if p_qty is null or p_qty < 0 or p_qty > 50 then raise exception 'الكمية بين 0 و 50.'; end if;
  if char_length(v_note) > 200 then raise exception 'الملاحظة طويلة.'; end if;
  v_delta := p_qty - l.qty;

  if v_delta < 0 and o.printed_at is not null and not cafe_private.is_manager() then
    raise exception 'انطبعتله فاتورة: التنقيص أو الشيل بدو صاحب المحل.' using errcode = '42501';
  end if;
  if p_qty = 0 then
    select count(*) into v_lines from cafe.order_items where order_id = o.id;
    if v_lines <= 1 then raise exception 'هاد آخر صنف بالطلب: احذف الطلب كامل بدل هيك.'; end if;
  end if;

  -- المخزون حسب الفرق
  if l.item_id is not null and v_delta <> 0 then
    select * into mi from cafe.menu_items where id = l.item_id for update;
    if found and mi.track_stock then
      if v_delta > 0 and mi.stock_qty < v_delta then raise exception 'الكمية المطلوبة من "%" مو موجودة بالمخزون.', mi.name; end if;
      update cafe.menu_items set stock_qty = stock_qty - v_delta where id = mi.id;
      insert into cafe.stock_movements (item_id, change, reason, order_id, created_by)
      values (mi.id, -v_delta, case when v_delta > 0 then 'sale' else 'cancel' end::cafe.stock_reason, o.id, auth.uid());
    end if;
  end if;

  if p_qty = 0 then
    delete from cafe.order_items where id = l.id;
    perform cafe_private.audit('شيل صنف من الطلب', format('طلب #%s · %s', o.id, l.item_name), format('كان %s × %s', l.qty, l.unit_price - l.unit_discount));
  else
    update cafe.order_items set qty = p_qty, note = v_note, line_total = (unit_price - unit_discount) * p_qty where id = l.id;
    if v_delta <> 0 or v_note is distinct from l.note then
      perform cafe_private.audit('تعديل صنف بالطلب', format('طلب #%s · %s', o.id, l.item_name),
        concat_ws(' · ', case when v_delta <> 0 then format('الكمية %s ← %s', l.qty, p_qty) end,
                         case when v_note is distinct from l.note then format('الملاحظة: %s', coalesce(v_note, 'بلا')) end));
    end if;
  end if;
  return cafe_private.retotal(o.id);
end $$;

revoke all on function cafe.edit_line(bigint, int, text) from public, anon;
grant execute on function cafe.edit_line(bigint, int, text) to authenticated;

notify pgrst, 'reload schema';
commit;

-- dd_0028: تقرير الأصناف (لصاحب المحل)
-- كل صنف بالمنيو (حتى اللي ما انباع) مع الكمية والإيراد وعدد الطلبات وآخر بيع،
-- ومقارنة مع الفترة اللي قبلها بنفس الطول. البنود اليدوية بتطلع لحالها.
begin;

create or replace function cafe.report_items(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb; v_prev timestamptz;
begin
  perform cafe_private.require_manager();
  perform cafe_private.check_range(p_from, p_to);
  v_prev := p_from - (p_to - p_from);
  with li as (
    select oi.*, o.created_at as sold_at, (o.created_at >= p_from) as cur
      from cafe.order_items oi join cafe.orders o on o.id = oi.order_id
     where o.created_at >= v_prev and o.created_at < p_to and o.status <> 'cancelled' and o.merged_into is null
  ),
  agg as (
    select coalesce(item_id::text, 'm:' || item_name) as k, max(item_id) as item_id, max(item_name) as item_name, max(category_name) as category_name,
      coalesce(sum(qty) filter (where cur), 0) as qty, coalesce(sum(line_total) filter (where cur), 0) as revenue,
      coalesce(sum(unit_discount * qty) filter (where cur), 0) as discount,
      count(distinct order_id) filter (where cur) as orders, max(sold_at) filter (where cur) as last_sold,
      coalesce(sum(qty) filter (where not cur), 0) as qty_prev, coalesce(sum(line_total) filter (where not cur), 0) as revenue_prev
    from li group by 1
  ),
  menu as (
    select mi.id as item_id, mi.name as item_name, c.name as category_name, mi.price, mi.hidden, mi.available, mi.track_stock, mi.stock_qty, c.sort as csort, mi.sort as isort
      from cafe.menu_items mi join cafe.categories c on c.id = mi.category_id
  ),
  rows as (
    select m.item_id, m.item_name, m.category_name, m.price, m.hidden, m.available, m.track_stock, m.stock_qty, false as manual,
      coalesce(a.qty, 0) as qty, coalesce(a.revenue, 0) as revenue, coalesce(a.discount, 0) as discount, coalesce(a.orders, 0) as orders,
      a.last_sold, coalesce(a.qty_prev, 0) as qty_prev, coalesce(a.revenue_prev, 0) as revenue_prev, m.csort, m.isort
      from menu m left join agg a on a.item_id = m.item_id
    union all   -- أصناف انحذفت من المنيو أو بنود يدوية
    select a.item_id, a.item_name, coalesce(a.category_name, 'يدوي'), null, null, null, null, null, a.item_id is null,
      a.qty, a.revenue, a.discount, a.orders, a.last_sold, a.qty_prev, a.revenue_prev, 99999, 0
      from agg a where a.item_id is null or not exists (select 1 from menu m where m.item_id = a.item_id)
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(to_jsonb(r) - 'csort' - 'isort' order by r.csort, r.isort, r.item_name) from rows r where r.qty > 0 or r.qty_prev > 0 or r.price is not null), '[]'),
    'total_qty', (select coalesce(sum(qty), 0) from rows), 'total_revenue', (select coalesce(sum(revenue), 0) from rows),
    'prev_from', v_prev
  ) into v;
  return v;
end $$;

revoke all on function cafe.report_items(timestamptz, timestamptz) from public, anon;
grant execute on function cafe.report_items(timestamptz, timestamptz) to authenticated;

notify pgrst, 'reload schema';
commit;

-- dd_0029: نسخة احتياطية من الكاشير
-- بترجع كل بيانات الشغل (منيو، طلبات، ورديات، مصاريف، موظفين، ولاء، مخزون، سجل التتبع) بملف واحد.
-- ما فيها أسرار: رموز PIN ومفاتيح الإشعارات ما بتطلع.
begin;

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
      'loyalty_settings',(select coalesce(jsonb_agg(to_jsonb(t)), '[]') from cafe.loyalty_settings t),
      'loyalty_cards',   (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.loyalty_cards t),
      'loyalty_events',  (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.loyalty_events t),
      'profiles',        (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'full_name', t.full_name, 'role', t.role, 'active', t.active)), '[]') from cafe.profiles t),
      'audit_log',       (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.audit_log t)
    )) into v;
  return v;
end $$;

revoke all on function cafe.backup_export() from public, anon;
grant execute on function cafe.backup_export() to authenticated;

-- تسجيل إنو انعملت نسخة (الدالة فوق للقراءة بس)
create or replace function cafe.backup_done(p_kind text, p_size int) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform cafe_private.require_till();
  perform cafe_private.audit('نسخة احتياطية', case p_kind when 'auto' then 'تلقائية' else 'يدوية' end,
    format('الحجم %s كيلوبايت', greatest(0, coalesce(p_size, 0)) / 1024));
end $$;

revoke all on function cafe.backup_done(text, int) from public, anon;
grant execute on function cafe.backup_done(text, int) to authenticated;

notify pgrst, 'reload schema';
commit;
