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
