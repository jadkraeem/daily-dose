-- =============================================================
-- Daily Dose — dd_0012: حذف بطاقة ولاء (لصاحب المحل فقط)
-- =============================================================
create or replace function cafe.loyalty_delete_card(p_code text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare c cafe.loyalty_cards;
begin
  perform cafe_private.require_manager();
  c := cafe_private.staff_card(p_code);
  delete from cafe.loyalty_cards where id = c.id;   -- أحداثها بتنمحى معها، والحذف بينسجّل بسجل التتبع
  perform cafe_private.audit('حذف بطاقة ولاء', c.name, format('%s أختام · %s هدايا', c.stamps, c.rewards_redeemed));
end $$;
revoke all on function cafe.loyalty_delete_card(text) from public, anon, authenticated;
grant execute on function cafe.loyalty_delete_card(text) to authenticated;
notify pgrst, 'reload schema';
