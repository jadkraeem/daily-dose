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
