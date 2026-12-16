-- dd_0041 (طُبّق): التحكم بأماكن الأقسام والأصناف يدوياً.
-- 1) cafe.set_category_order(p_ids): ترتيب الأقسام (للكاشير والمدير)، مع سجل وبث تحديث المنيو.
-- 2) تثبيت الترتيب الظاهر وقت التطبيق (المتشابه جنب بعض) في عمود sort للأصناف (10، 20، 30…)،
--    لأن المنيو والكاشير صارا يعرضان الأصناف حسب sort كما هو، والمدير يغيّره من «ترتيب المنيو».
create or replace function cafe.set_category_order(p_ids bigint[])
returns integer language plpgsql security definer set search_path to '' as $function$
declare v_count int;
begin
  perform cafe_private.require_till();
  if p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 500 then raise exception 'قائمة الأقسام غير صالحة.'; end if;
  if (select count(distinct x) from unnest(p_ids) x) <> cardinality(p_ids) then raise exception 'يوجد قسم مكرر في القائمة.'; end if;
  update cafe.categories c set sort = v.n::int
    from unnest(p_ids) with ordinality v(id, n) where c.id = v.id and c.sort is distinct from v.n::int;
  get diagnostics v_count = row_count;
  perform cafe_private.audit('ترتيب الأقسام', 'تغيير أماكن أقسام المنيو', format('تغيّر مكان %s قسم', v_count));
  begin
    perform realtime.send(jsonb_build_object('table', 'categories'), 'changed', 'menu-updates', false);
  exception when others then null;
  end;
  return v_count;
end $function$;
revoke all on function cafe.set_category_order(bigint[]) from public, anon;
grant execute on function cafe.set_category_order(bigint[]) to authenticated;
-- (تثبيت الترتيب: update لمرة واحدة بقائمة أرقام الأصناف كما كانت ظاهرة، عبر set_config('cafe.fx','1'))
