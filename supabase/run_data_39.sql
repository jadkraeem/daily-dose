-- أغراض ساقطة من فاتورة مؤسسة المش (01/12/2026) ومن جرد المطبخ + تصحيح النعنع بالسلطة الشرقية. ما بيمسح شي.
with v(name, unit, size, price, stock, low) as (values
  ('جرة غاز', 'pc', 1, 1650, 2, 1),
  ('جرة غاز دبل', 'pc', 1, 2900, 2, 1),
  ('نعنع ناشف', 'g', 200, 130, 200, 50),
  ('ملح صيني', 'g', 200, 80, 200, 50),
  ('نكهات بوشار', 'g', 200, 150, 200, 50),
  ('بهار شرحات', 'g', 235, 79, 235, 50)
),
added as (
  insert into cafe.ingredients (name, unit, pack_size, pack_price, stock_qty, low_threshold)
  select name, unit, size, price, stock, low from v
  on conflict (name) do nothing
  returning id, stock_qty
)
insert into cafe.ingredient_movements (ingredient_id, change, reason, note)
select id, stock_qty, 'restock', 'من الفاتورة وجرد المطبخ' from added;

update cafe.recipe_lines r set ingredient_id = n.id
  from cafe.ingredients n, cafe.ingredients b, cafe.menu_items m
 where n.name = 'نعنع' and b.name = 'بقلة وزعتر' and r.ingredient_id = b.id
   and m.id = r.item_id and btrim(m.name) = 'سلطة شرقية'
   and not exists (select 1 from cafe.recipe_lines z where z.item_id = r.item_id and z.ingredient_id = n.id);

select (select count(*) from cafe.ingredients) as "المواد",
       (select string_agg(name, '، ') from cafe.ingredients where pack_price = 0) as "ناقص سعرها";
