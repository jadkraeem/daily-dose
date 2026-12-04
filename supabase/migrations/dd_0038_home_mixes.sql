-- dd_0038: الشغل البيتي (بشاميل، مايونيز…): مكوّنات كل خلطة، وسعرها بينحسب لحاله من أسعار مكوّناتها.
--   pack_size للخلطة = قديش بتطلع، pack_price = تكلفة الطبخة. إذا مكوّن واحد بلا سعر، سعر الخلطة بيضل صفر (يعني «ناقص»).
begin;

create table if not exists cafe.ingredient_mix (
  mix_id   bigint not null references cafe.ingredients(id) on delete cascade,
  part_id  bigint not null references cafe.ingredients(id) on delete restrict,
  qty      numeric(12,2) not null check (qty > 0),
  primary key (mix_id, part_id),
  check (mix_id <> part_id)
);
create index if not exists ingredient_mix_part_idx on cafe.ingredient_mix(part_id);
alter table cafe.ingredient_mix enable row level security;
revoke all on cafe.ingredient_mix from public, anon, authenticated;

create or replace function cafe_private.recalc_mix(p_mix bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  select case when count(*) = 0 then null
              when bool_or(i.pack_price = 0) then 0
              else round(sum(i.pack_price / i.pack_size * x.qty))::bigint end
    into v
    from cafe.ingredient_mix x join cafe.ingredients i on i.id = x.part_id
   where x.mix_id = p_mix;
  if v is not null then
    update cafe.ingredients set pack_price = v where id = p_mix and pack_price is distinct from v;
  end if;
end $$;

create or replace function cafe_private.mix_on_price() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if new.pack_size is distinct from old.pack_size then perform cafe_private.recalc_mix(new.id); end if;
  if new.pack_price is distinct from old.pack_price or new.pack_size is distinct from old.pack_size then
    for r in select mix_id from cafe.ingredient_mix where part_id = new.id loop
      perform cafe_private.recalc_mix(r.mix_id);
    end loop;
  end if;
  return new;
end $$;

create or replace trigger z_mix after update of pack_price, pack_size on cafe.ingredients
  for each row execute function cafe_private.mix_on_price();

revoke all on function cafe_private.recalc_mix(bigint) from public, anon, authenticated;
revoke all on function cafe_private.mix_on_price() from public, anon, authenticated;

-- النسخة الاحتياطية بتشمل مكوّنات الخلطات
do $$
declare d text := pg_get_functiondef('cafe.backup_export()'::regprocedure);
begin
  if position('ingredient_mix' in d) = 0 then
    execute replace(d, '''print_log'',', '''ingredient_mix'', (select coalesce(jsonb_agg(to_jsonb(t)), ''[]'') from cafe.ingredient_mix t), ''print_log'',');
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
