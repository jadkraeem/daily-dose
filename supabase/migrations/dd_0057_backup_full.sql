-- النسخة الاحتياطية تشمل أيضاً: طلبات التعديل، وإعدادات الدولاب والحجز، والصلاحيات، وموعد التقرير اليومي
create or replace function cafe.backup_export()
returns jsonb language plpgsql stable security definer set search_path to '' as $function$
declare v jsonb;
begin
  perform cafe_private.require_till();
  v := cafe_private.backup_base();
  return jsonb_set(v, '{tables}', (v -> 'tables') || jsonb_build_object(
    'preorders',        (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.preorders t),
    'drawer_moves',     (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.drawer_moves t),
    'table_reservations', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.table_reservations t),
    'credit_customers', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.credit_customers t),
    'credit_moves',     (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.credit_moves t),
    'suppliers',        (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.suppliers t),
    'supplier_moves',   (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.supplier_moves t),
    'edit_requests',    (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.edit_requests t),
    'loyalty_wheel',    (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from cafe.loyalty_wheel t),
    'reserve_cfg',      (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from cafe_private.reserve_cfg t),
    'cashier_perms',    (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from cafe_private.cashier_perms t),
    'user_perms',       (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from cafe_private.user_perms t),
    'report_prefs',     (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from cafe_private.report_prefs t)));
end $function$;
