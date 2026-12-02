-- dd_0024: حرية أكبر بعروض الخصم
--   1) except_ids: أصناف مستثناة من خصم القسم (أو من خصم كل المنيو)
--   2) show_ad: إذا false، الخصم بيبين على أسعار المنيو بس، وعنوانه ما بيطلع على شريط العروض
begin;

alter table cafe.offers add column if not exists except_ids bigint[];
alter table cafe.offers add column if not exists show_ad boolean not null default true;

alter table cafe.offers drop constraint if exists offers_except_ids_ok;
alter table cafe.offers add constraint offers_except_ids_ok check (
  except_ids is null or (cardinality(except_ids) between 1 and 200 and item_id is null and item_ids is null));
alter table cafe.offers drop constraint if exists offers_show_ad_ok;
alter table cafe.offers add constraint offers_show_ad_ok check (show_ad or discount_type <> 'none');

grant select (except_ids, show_ad) on cafe.offers to anon;
grant select (except_ids, show_ad), insert (except_ids, show_ad), update (except_ids, show_ad) on cafe.offers to authenticated;

-- الخصم ما بينطبق على الصنف المستثنى
create or replace function cafe_private.unit_discount(p_item bigint, p_category bigint, p_price bigint) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(max(least(p_price, case when o.discount_type = 'percent' then round(p_price * o.discount_value / 100)::bigint
                                          else round(o.discount_value)::bigint end)), 0)
  from cafe.offers o
  where o.active and o.discount_type <> 'none'
    and (o.starts_at is null or o.starts_at <= now()) and (o.ends_at is null or o.ends_at > now())
    and (o.item_id = p_item or o.category_id = p_category or p_item = any (o.item_ids)
         or (o.item_id is null and o.category_id is null and o.item_ids is null))
    and not (p_item = any (coalesce(o.except_ids, '{}')))
$$;

notify pgrst, 'reload schema';
commit;
