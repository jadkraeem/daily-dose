-- اسم القسم مع اسم الصنف بالطلب: «وجبة زنجر» غير «صندويش زنجر»، و«برغر لحم كلاسيك» غير «برغر دجاج كلاسيك».
begin;

alter table cafe.categories add column if not exists order_label text
  check (order_label is null or char_length(order_label) <= 30);
comment on column cafe.categories.order_label is 'كلمة بتنضاف قبل اسم الصنف بالطلب. فاضي = اسم القسم بس إذا الاسم مكرر بقسم تاني. نص فارغ = بدون.';

update cafe.categories c set order_label = v.label
  from (values ('وجبات غربية', 'وجبة'), ('الصندويش', 'صندويش'), ('برغر لحم', 'برغر لحم'),
               ('برغر دجاج', 'برغر دجاج'), ('باستا', 'باستا')) v(cat, label)
 where btrim(c.name) = v.cat and c.order_label is null;

create or replace function cafe_private.line_name(p_name text, p_category bigint) returns text
language sql stable security definer set search_path = '' as $$
  select case
           when x.label is null or x.label = '' or starts_with(btrim(p_name) || ' ', x.label || ' ') then p_name
           else x.label || ' ' || btrim(p_name)
         end
    from (select coalesce(
            (select btrim(c.order_label) from cafe.categories c where c.id = p_category),
            (select btrim(c.name) from cafe.categories c where c.id = p_category
               and exists (select 1 from cafe.menu_items m where m.category_id <> p_category and btrim(m.name) = btrim(p_name)))
          ) as label) x
$$;
revoke all on function cafe_private.line_name(text, bigint) from public, anon, authenticated;

-- السلة وفاتورة الكاشير وطلب الزبون
create or replace function cafe_private.price_lines(p_items jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_line jsonb; v_out jsonb := '[]'; v_id bigint; v_qty int; v_note text; v_disc bigint; r record;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'بيانات السلة غير صالحة.'; end if;
  if jsonb_array_length(p_items) = 0 then raise exception 'السلة فارغة. أضف صنفاً واحداً على الأقل.'; end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'عدد الأسطر في الطلب كبير جداً (الحد الأقصى 30).'; end if;
  for v_line in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_line) <> 'object' or coalesce(v_line->>'item_id', '') !~ '^[0-9]{1,15}$' or coalesce(v_line->>'qty', '') !~ '^[0-9]{1,3}$' then
      raise exception 'بيانات السلة غير صالحة.';
    end if;
    if v_line ? 'note' and jsonb_typeof(v_line->'note') not in ('string', 'null') then raise exception 'بيانات السلة غير صالحة.'; end if;
    v_id := (v_line->>'item_id')::bigint; v_qty := (v_line->>'qty')::int; v_note := nullif(btrim(v_line->>'note'), '');
    if v_qty < 1 or v_qty > 50 then raise exception 'الكمية يجب أن تكون بين 1 و 50.'; end if;
    if char_length(v_note) > 200 then raise exception 'الملاحظة طويلة جداً (الحد الأقصى 200 حرف).'; end if;
    select mi.id, mi.name, mi.price, mi.available, mi.category_id, c.name as category_name, c.active as category_active into r
      from cafe.menu_items mi join cafe.categories c on c.id = mi.category_id where mi.id = v_id;
    if not found then raise exception 'أحد الأصناف في سلتك لم يعد موجوداً في المنيو. حدّث الصفحة.'; end if;
    if not r.available or not r.category_active then raise exception 'الصنف "%" غير متوفر حالياً.', r.name; end if;
    v_disc := cafe_private.unit_discount(r.id, r.category_id, r.price);
    v_out := v_out || jsonb_build_object('item_id', r.id, 'item_name', cafe_private.line_name(r.name, r.category_id), 'category_name', r.category_name,
      'unit_price', r.price, 'unit_discount', v_disc, 'qty', v_qty, 'note', v_note, 'line_total', (r.price - v_disc) * v_qty);
  end loop;
  select mi.name into r from (select (l->>'item_id')::bigint as id, sum((l->>'qty')::int) as q from jsonb_array_elements(v_out) l group by 1) s
    join cafe.menu_items mi on mi.id = s.id where mi.track_stock and mi.stock_qty < s.q limit 1;
  if found then raise exception 'الكمية المطلوبة من "%" غير متوفرة في المخزون حالياً.', r.name; end if;
  return v_out;
end $$;

-- أي إضافة تانية لصنف من المنيو (إضافة لطلب مفتوح، تعديل من السجل)
create or replace function cafe_private.label_line() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select m.name, m.category_id into r from cafe.menu_items m where m.id = new.item_id;
  if found and new.item_name = r.name then new.item_name := cafe_private.line_name(r.name, r.category_id); end if;
  return new;
end $$;
revoke all on function cafe_private.label_line() from public, anon, authenticated;

create or replace trigger a_label before insert on cafe.order_items
  for each row when (new.item_id is not null) execute function cafe_private.label_line();

notify pgrst, 'reload schema';
commit;
