-- dd_0033: التكلفة والمقادير
--   المواد الخام (بن، حليب، سكر…): الوحدة، سعر العبوة، الكمية بالمخزون، حد التنبيه.
--   مقادير كل صنف: كم بياخد من كل مادة ← التكلفة والربح بينحسبوا لحالهم.
--   كل بيعة بتخصم المواد لحالها، والتعديل بيصحّح الفرق، والحذف بيرجّعها. البيع ما بيوقف أبدًا إذا المادة خلصت.
--   الأسعار والتكلفة لصاحب المحل بس؛ الكاشير بيشوف الكميات وبيسجّل التوريد.
begin;

create table if not exists cafe.ingredients (
  id            bigint generated always as identity primary key,
  name          text not null unique check (char_length(btrim(name)) between 1 and 60),
  unit          text not null default 'g' check (unit in ('g', 'ml', 'pc')),
  pack_size     numeric(12,2) not null default 1000 check (pack_size > 0),
  pack_price    bigint not null default 0 check (pack_price >= 0),
  stock_qty     numeric(14,2) not null default 0,
  low_threshold numeric(14,2) not null default 0 check (low_threshold >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists cafe.recipe_lines (
  item_id       bigint not null references cafe.menu_items(id) on delete cascade,
  ingredient_id bigint not null references cafe.ingredients(id) on delete restrict,
  qty           numeric(12,2) not null check (qty > 0 and qty <= 100000),
  primary key (item_id, ingredient_id)
);
create index if not exists recipe_lines_ingredient_idx on cafe.recipe_lines(ingredient_id);

create table if not exists cafe.ingredient_movements (
  id            bigint generated always as identity primary key,
  ingredient_id bigint not null references cafe.ingredients(id) on delete cascade,
  change        numeric(14,2) not null,
  reason        cafe.stock_reason not null,
  order_id      bigint references cafe.orders(id) on delete set null,
  note          text check (note is null or char_length(note) <= 200),
  created_by    uuid,
  created_at    timestamptz not null default now()
);
create index if not exists ingredient_movements_ing_idx on cafe.ingredient_movements(ingredient_id, created_at);
create index if not exists ingredient_movements_order_idx on cafe.ingredient_movements(order_id);

-- بلا وصول مباشر: كل شي من خلال الدوال تحت
alter table cafe.ingredients enable row level security;
alter table cafe.recipe_lines enable row level security;
alter table cafe.ingredient_movements enable row level security;
revoke all on cafe.ingredients, cafe.recipe_lines, cafe.ingredient_movements from public, anon, authenticated;

drop trigger if exists ingredients_touch on cafe.ingredients;
create trigger ingredients_touch before update on cafe.ingredients for each row execute function cafe_private.touch();

-- ---------- الخصم التلقائي ----------
-- الفرق بين الاستعمال القديم والجديد لسطر بالطلب (صنف × كمية) بينطبق عالمواد
create or replace function cafe_private.ingredient_delta(p_order bigint, p_old_item bigint, p_old_qty int, p_new_item bigint, p_new_qty int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  with u as (
    select r.ingredient_id, sum(r.qty * x.q) as q
      from (values (p_old_item, -coalesce(p_old_qty, 0)), (p_new_item, coalesce(p_new_qty, 0))) x(item, q)
      join cafe.recipe_lines r on r.item_id = x.item
     where x.item is not null
     group by r.ingredient_id),
  upd as (
    update cafe.ingredients i set stock_qty = i.stock_qty - u.q from u
     where i.id = u.ingredient_id and u.q <> 0 returning i.id, u.q)
  insert into cafe.ingredient_movements (ingredient_id, change, reason, order_id, created_by)
  select upd.id, -upd.q, case when upd.q > 0 then 'sale'::cafe.stock_reason else 'cancel'::cafe.stock_reason end, p_order, auth.uid() from upd;
end $$;

create or replace function cafe_private.ingredients_on_line() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_status cafe.order_status;
begin
  if tg_op = 'INSERT' then
    select status into v_status from cafe.orders where id = new.order_id;
    if v_status is distinct from 'cancelled' then perform cafe_private.ingredient_delta(new.order_id, null, null, new.item_id, new.qty); end if;
    return new;
  elsif tg_op = 'DELETE' then
    select status into v_status from cafe.orders where id = old.order_id;
    if found and v_status <> 'cancelled' then perform cafe_private.ingredient_delta(old.order_id, old.item_id, old.qty, null, null); end if;
    return old;
  end if;
  -- صنف انحذف من المنيو: الطلبات القديمة ما بتتأثّر
  if new.item_id is null and old.item_id is not null then return new; end if;
  if new.item_id is not distinct from old.item_id and new.qty = old.qty then return new; end if;
  select status into v_status from cafe.orders where id = new.order_id;
  if v_status is distinct from 'cancelled' then perform cafe_private.ingredient_delta(new.order_id, old.item_id, old.qty, new.item_id, new.qty); end if;
  return new;
end $$;
drop trigger if exists z_ingredients on cafe.order_items;
create trigger z_ingredients after insert or delete or update of qty, item_id on cafe.order_items
  for each row execute function cafe_private.ingredients_on_line();

-- حذف طلب كامل: بترجع مواده
create or replace function cafe_private.ingredients_on_cancel() returns trigger
language plpgsql security definer set search_path = '' as $$
declare l record;
begin
  for l in select item_id, qty from cafe.order_items where order_id = new.id loop
    perform cafe_private.ingredient_delta(new.id, l.item_id, l.qty, null, null);
  end loop;
  return new;
end $$;
drop trigger if exists z_ingredients_cancel on cafe.orders;
create trigger z_ingredients_cancel after update of status on cafe.orders
  for each row when (new.status = 'cancelled' and old.status is distinct from 'cancelled')
  execute function cafe_private.ingredients_on_cancel();

revoke all on function cafe_private.ingredient_delta(bigint, bigint, int, bigint, int) from public, anon, authenticated;
revoke all on function cafe_private.ingredients_on_line() from public, anon, authenticated;
revoke all on function cafe_private.ingredients_on_cancel() from public, anon, authenticated;

-- ---------- لصاحب المحل: المواد بأسعارها والمقادير وآخر الحركات ----------
create or replace function cafe.costing_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform cafe_private.require_manager();
  return jsonb_build_object(
    'ingredients', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'unit', i.unit, 'pack_size', i.pack_size,
        'pack_price', i.pack_price, 'stock_qty', i.stock_qty, 'low_threshold', i.low_threshold,
        'used_in', (select count(*) from cafe.recipe_lines r where r.ingredient_id = i.id)) order by i.name), '[]') from cafe.ingredients i),
    'recipes', (select coalesce(jsonb_agg(jsonb_build_object('item_id', r.item_id, 'ingredient_id', r.ingredient_id, 'qty', r.qty)), '[]') from cafe.recipe_lines r),
    'moves', (select coalesce(jsonb_agg(m order by m.id desc), '[]') from (
        select mv.id, mv.ingredient_id, i.name, i.unit, mv.change, mv.reason, mv.order_id, mv.note, mv.created_at,
               coalesce(p.full_name, case when mv.reason = 'sale' then 'زبون' end) as by
          from cafe.ingredient_movements mv join cafe.ingredients i on i.id = mv.ingredient_id
          left join cafe.profiles p on p.id = mv.created_by
         order by mv.id desc limit 80) m));
end $$;

-- للمدير والكاشير: الكميات بلا أسعار (للتنبيهات وللتوريد)
create or replace function cafe.ingredients_stock() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform cafe_private.require_till();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'unit', unit, 'pack_size', pack_size,
      'stock_qty', stock_qty, 'low_threshold', low_threshold) order by name), '[]') from cafe.ingredients);
end $$;

create or replace function cafe.save_ingredient(p_id bigint, p_name text, p_unit text, p_pack_size numeric, p_pack_price bigint,
  p_low numeric, p_stock numeric default null) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); v_id bigint; o cafe.ingredients;
begin
  perform cafe_private.require_manager();
  if char_length(v_name) not between 1 and 60 then raise exception 'اكتب اسم المادة.'; end if;
  if p_unit is null or p_unit not in ('g', 'ml', 'pc') then raise exception 'اختر الوحدة.'; end if;
  if p_pack_size is null or p_pack_size <= 0 or p_pack_size > 10000000 then raise exception 'حجم العبوة غير صحيح.'; end if;
  if p_pack_price is null or p_pack_price < 0 or p_pack_price > 1000000000000 then raise exception 'سعر العبوة غير صحيح.'; end if;
  if p_low is null or p_low < 0 then raise exception 'حد التنبيه غير صحيح.'; end if;
  if exists (select 1 from cafe.ingredients where lower(name) = lower(v_name) and id is distinct from p_id) then
    raise exception 'في مادة بنفس الاسم.';
  end if;
  if p_id is null then
    insert into cafe.ingredients (name, unit, pack_size, pack_price, low_threshold) values (v_name, p_unit, p_pack_size, p_pack_price, p_low) returning id into v_id;
    if coalesce(p_stock, 0) > 0 then
      update cafe.ingredients set stock_qty = p_stock where id = v_id;
      insert into cafe.ingredient_movements (ingredient_id, change, reason, note, created_by) values (v_id, p_stock, 'restock', 'رصيد افتتاحي', auth.uid());
    end if;
    perform cafe_private.audit('إضافة مادة خام', v_name, format('العبوة %s بـ %s', p_pack_size, p_pack_price));
  else
    select * into o from cafe.ingredients where id = p_id for update;
    if not found then raise exception 'المادة غير موجودة.'; end if;
    if o.unit <> p_unit and exists (select 1 from cafe.recipe_lines where ingredient_id = p_id) then
      raise exception 'ما فيك تغيّر وحدة مادة مستعملة بالمقادير. اعمل مادة جديدة.';
    end if;
    update cafe.ingredients set name = v_name, unit = p_unit, pack_size = p_pack_size, pack_price = p_pack_price, low_threshold = p_low where id = p_id;
    v_id := p_id;
    if o.pack_price <> p_pack_price or o.pack_size <> p_pack_size then
      perform cafe_private.audit('تعديل سعر مادة خام', v_name, format('%s بـ %s ← %s بـ %s', o.pack_size, o.pack_price, p_pack_size, p_pack_price));
    end if;
  end if;
  return v_id;
end $$;

create or replace function cafe.delete_ingredient(p_id bigint) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_name text; v_n int;
begin
  perform cafe_private.require_manager();
  select count(*) into v_n from cafe.recipe_lines where ingredient_id = p_id;
  if v_n > 0 then raise exception 'هالمادة داخلة بمقادير % صنف. شيلها من المقادير أول.', v_n; end if;
  delete from cafe.ingredients where id = p_id returning name into v_name;
  if v_name is null then raise exception 'المادة غير موجودة.'; end if;
  perform cafe_private.audit('حذف مادة خام', v_name, '');
end $$;

-- مقادير صنف: بتنحفظ كلها مرة وحدة (اللي مو بالقائمة بينشال)
create or replace function cafe.save_recipe(p_item bigint, p_lines jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_name text; v_n int;
begin
  perform cafe_private.require_manager();
  select name into v_name from cafe.menu_items where id = p_item;
  if v_name is null then raise exception 'الصنف غير موجود.'; end if;
  if jsonb_typeof(coalesce(p_lines, '[]')) <> 'array' or jsonb_array_length(coalesce(p_lines, '[]')) > 40 then raise exception 'المقادير غير صالحة.'; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p_lines, '[]')) e
              where jsonb_typeof(e->'ingredient_id') <> 'number' or jsonb_typeof(e->'qty') <> 'number'
                 or (e->>'qty')::numeric <= 0 or (e->>'qty')::numeric > 100000
                 or not exists (select 1 from cafe.ingredients i where i.id = (e->>'ingredient_id')::bigint)) then
    raise exception 'المقادير غير صالحة: اختر المادة واكتب كمية أكبر من صفر.';
  end if;
  if (select count(distinct e->>'ingredient_id') from jsonb_array_elements(coalesce(p_lines, '[]')) e) <> jsonb_array_length(coalesce(p_lines, '[]')) then
    raise exception 'نفس المادة مكتوبة مرتين.';
  end if;
  delete from cafe.recipe_lines where item_id = p_item;
  insert into cafe.recipe_lines (item_id, ingredient_id, qty)
  select p_item, (e->>'ingredient_id')::bigint, round((e->>'qty')::numeric, 2) from jsonb_array_elements(coalesce(p_lines, '[]')) e;
  get diagnostics v_n = row_count;
  perform cafe_private.audit('تعديل مقادير صنف', v_name, format('%s مادة', v_n));
end $$;

-- حركة يدوية: توريد (المدير والكاشير) · تالف وجرد فعلي (صاحب المحل)
create or replace function cafe.move_ingredient(p_id bigint, p_change numeric, p_reason cafe.stock_reason, p_note text default null,
  p_pack_price bigint default null) returns numeric
language plpgsql volatile security definer set search_path = '' as $$
declare v_new numeric; v_name text;
begin
  perform cafe_private.require_till();
  if p_reason is null or p_reason not in ('restock', 'waste', 'adjust') then raise exception 'سبب الحركة غير صالح.'; end if;
  if p_reason <> 'restock' and not cafe_private.is_manager() then raise exception 'التالف والجرد لصاحب المحل فقط.' using errcode = '42501'; end if;
  if p_pack_price is not null and not cafe_private.is_manager() then raise exception 'تغيير السعر لصاحب المحل فقط.' using errcode = '42501'; end if;
  if p_change is null or p_change = 0 or abs(p_change) > 100000000 then raise exception 'الكمية غير صحيحة.'; end if;
  if p_reason = 'restock' and p_change < 0 then raise exception 'التوريد لازم يكون كمية موجبة.'; end if;
  if p_reason = 'waste' and p_change > 0 then raise exception 'التالف لازم يكون كمية سالبة.'; end if;
  if p_pack_price is not null and p_pack_price < 0 then raise exception 'السعر غير صحيح.'; end if;
  update cafe.ingredients set stock_qty = stock_qty + round(p_change, 2), pack_price = coalesce(p_pack_price, pack_price)
   where id = p_id returning stock_qty, name into v_new, v_name;
  if v_name is null then raise exception 'المادة غير موجودة.'; end if;
  insert into cafe.ingredient_movements (ingredient_id, change, reason, note, created_by)
  values (p_id, round(p_change, 2), p_reason, nullif(btrim(coalesce(p_note, '')), ''), auth.uid());
  if p_reason <> 'restock' then perform cafe_private.audit(case p_reason when 'waste' then 'تالف مادة خام' else 'جرد مادة خام' end, v_name, format('%s', p_change)); end if;
  return v_new;
end $$;

revoke all on function cafe.costing_data() from public, anon;
revoke all on function cafe.ingredients_stock() from public, anon;
revoke all on function cafe.save_ingredient(bigint, text, text, numeric, bigint, numeric, numeric) from public, anon;
revoke all on function cafe.delete_ingredient(bigint) from public, anon;
revoke all on function cafe.save_recipe(bigint, jsonb) from public, anon;
revoke all on function cafe.move_ingredient(bigint, numeric, cafe.stock_reason, text, bigint) from public, anon;
grant execute on function cafe.costing_data() to authenticated;
grant execute on function cafe.ingredients_stock() to authenticated;
grant execute on function cafe.save_ingredient(bigint, text, text, numeric, bigint, numeric, numeric) to authenticated;
grant execute on function cafe.delete_ingredient(bigint) to authenticated;
grant execute on function cafe.save_recipe(bigint, jsonb) to authenticated;
grant execute on function cafe.move_ingredient(bigint, numeric, cafe.stock_reason, text, bigint) to authenticated;

-- النسخة الاحتياطية بتشمل المواد والمقادير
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
      'ingredients',     (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.ingredients t),
      'recipe_lines',    (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from cafe.recipe_lines t),
      'ingredient_movements', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.ingredient_movements t),
      'loyalty_settings',(select coalesce(jsonb_agg(to_jsonb(t)), '[]') from cafe.loyalty_settings t),
      'loyalty_cards',   (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.loyalty_cards t),
      'loyalty_events',  (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.loyalty_events t),
      'profiles',        (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'full_name', t.full_name, 'role', t.role, 'active', t.active)), '[]') from cafe.profiles t),
      'audit_log',       (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.audit_log t)
    )) into v;
  return v;
end $$;

notify pgrst, 'reload schema';
commit;
