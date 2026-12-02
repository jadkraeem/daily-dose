-- dd_0030: ترتيب المنيو مرة وحدة (الأصناف المتشابهة جنب بعض) + عروض الخصم للكاشير
-- الكاشير بيبعت أرقام الأصناف بالترتيب الجديد، والسيرفر بيرقّمهن 10، 20، 30…
-- بسطر واحد بسجل التتبع وتحديث واحد للمنيو (مو سطر لكل صنف).
begin;

create or replace function cafe.set_menu_order(p_ids bigint[]) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare v_count int;
begin
  perform cafe_private.require_till();
  if p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 2000 then raise exception 'قائمة الأصناف غير صالحة.'; end if;
  if (select count(distinct x) from unnest(p_ids) x) <> cardinality(p_ids) then raise exception 'في صنف مكرر بالقائمة.'; end if;
  perform set_config('cafe.fx', '1', true);   -- بلا سطر بسجل التتبع لكل صنف
  update cafe.menu_items m set sort = (v.n * 10)::int
    from unnest(p_ids) with ordinality v(id, n) where m.id = v.id and m.sort is distinct from (v.n * 10)::int;
  get diagnostics v_count = row_count;
  perform set_config('cafe.fx', '', true);
  perform cafe_private.audit('ترتيب المنيو', 'الأصناف المتشابهة جنب بعض', format('تغيّر مكان %s صنف', v_count));
  begin
    perform realtime.send(jsonb_build_object('table', 'menu_items'), 'changed', 'menu-updates', false);
  exception when others then null;
  end;
  return v_count;
end $$;

revoke all on function cafe.set_menu_order(bigint[]) from public, anon;
grant execute on function cafe.set_menu_order(bigint[]) to authenticated;

-- عروض الخصم صارت للكاشير كمان (مو بس صاحب المحل)
alter policy offers_insert on cafe.offers with check ((select cafe_private.is_till()));
alter policy offers_update on cafe.offers using ((select cafe_private.is_till())) with check ((select cafe_private.is_till()));
alter policy offers_delete on cafe.offers using ((select cafe_private.is_till()));

notify pgrst, 'reload schema';
commit;
