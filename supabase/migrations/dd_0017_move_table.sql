-- dd_0017: نقل طاولة (للكاشير وصاحب المحل)
-- بينقل كل الطلبات المفتوحة والنداءات الناطرة من طاولة لطاولة. الطلبات المسكّرة بتضل متل ما هي.
begin;

create or replace function cafe.move_table(p_from int, p_to int) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare t cafe.cafe_tables; v_ids bigint[];
begin
  perform cafe_private.require_till();
  if p_from is null or p_to is null or p_from = p_to then raise exception 'اختر طاولة تانية.'; end if;
  select * into t from cafe.cafe_tables where number = p_to and active;
  if not found then raise exception 'الطاولة المختارة غير موجودة أو متوقفة.'; end if;

  with moved as (
    update cafe.orders set table_id = t.id, table_number = t.number, updated_by = auth.uid()
     where order_type = 'table' and table_number = p_from
       and (status in ('new', 'preparing', 'ready') or (status = 'served' and paid_at is null))
    returning id)
  select array_agg(id order by id) into v_ids from moved;
  if v_ids is null then raise exception 'ما في طلبات مفتوحة على هالطاولة.'; end if;

  update cafe.service_calls set table_number = t.number where table_number = p_from and done_at is null;
  perform cafe_private.audit('نقل طاولة', format('من %s إلى %s', p_from, t.number), 'الطلبات: ' || array_to_string(v_ids, '، '));
  return array_length(v_ids, 1);
end $$;

revoke all on function cafe.move_table(int, int) from public, anon;
grant execute on function cafe.move_table(int, int) to authenticated;

notify pgrst, 'reload schema';
commit;
