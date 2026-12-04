-- مقادير الأراكيل والرز والموالح (من ملف التعبئة). ما بيمسح شي، وإذا انشغّل مرتين ما بيتكرر شي.
-- كل أركيلة: 11غ معسلها + 4 فحمات + سلفانة + غاز 20 ليرة. الرز: 100غ رز + غاز 50 ليرة.
with v(name, unit, size, price) as (values
  ('معسل فاخر', 'g', 50, 250),
  ('معسل كاندي', 'g', 50, 200),
  ('معسل لاف', 'g', 50, 200),
  ('معسل مسكة وقرفة', 'g', 50, 200),
  ('معسل مسكة ونعنع', 'g', 50, 200),
  ('معسل عنب ونعنع', 'g', 50, 200),
  ('معسل نخلة', 'g', 50, 471),
  ('معسل بولو', 'g', 50, 200),
  ('معسل بلو بيري', 'g', 50, 200),
  ('معسل دوز', 'g', 50, 200),
  ('فحم أركيلة', 'pc', 72, 640),
  ('سلفانة', 'pc', 1, 5),
  ('غاز (ثابت)', 'pc', 1, 10),
  ('بزر عباد الشمس', 'g', 1000, 500),
  ('تخليطة اكسترا', 'g', 1000, 1000)
)
insert into cafe.ingredients (name, unit, pack_size, pack_price, stock_qty, low_threshold)
select name, unit, size, price, 0, 0 from v
on conflict (name) do update set pack_price = excluded.pack_price
  where cafe.ingredients.pack_price = 0;

with shisha(item, tobacco) as (values
  ('أركيلة فاخر', 'معسل فاخر'),
  ('أركيلة كاندي', 'معسل كاندي'),
  ('أركيلة لوف', 'معسل لاف'),
  ('أركيلة مسكه وقرفه', 'معسل مسكة وقرفة'),
  ('أركيلة مسكه ونعنع', 'معسل مسكة ونعنع'),
  ('أركيلة عنب ونعنع', 'معسل عنب ونعنع'),
  ('أركيلة نخله', 'معسل نخلة'),
  ('أركيلة بولو', 'معسل بولو'),
  ('أركيلة بلو بيري', 'معسل بلو بيري'),
  ('اركيلة دوز', 'معسل دوز')
),
r(item, ing, qty) as (
  select item, tobacco, 11 from shisha
  union all select item, 'فحم أركيلة', 4 from shisha
  union all select item, 'سلفانة', 1 from shisha
  union all select item, 'غاز (ثابت)', 2 from shisha
  union all values
    ('رز مطبوخ', 'رز', 100),
    ('رز مطبوخ', 'غاز (ثابت)', 5),
    ('بزر عباد الشمس', 'بزر عباد الشمس', 100),
    ('تخليطة اكسترا صحن', 'تخليطة اكسترا', 100)
)
insert into cafe.recipe_lines (item_id, ingredient_id, qty)
select m.id, i.id, r.qty from r
  join cafe.menu_items m on btrim(m.name) = r.item
  join cafe.ingredients i on i.name = r.ing
 where not exists (select 1 from cafe.recipe_lines z where z.item_id = m.id)
on conflict do nothing;

select (select count(distinct item_id) from cafe.recipe_lines) as "أصناف إلها مقادير",
       (select string_agg(name, '، ') from cafe.ingredients where pack_price = 0) as "ناقص سعرها";
