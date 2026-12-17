-- =========================================================
-- dd_0044b: سعر السفري في البيع دون إنترنت وفي تعديل الطلب
-- يُعدَّل سطر قراءة الصنف فقط في كل دالة: السعر = eff_price حسب نوع الطلب
-- (كل استبدال يُتحقق منه، وإن لم يجد النص المتوقع يتوقف كل شيء)
-- =========================================================
do $mig$
declare
  v_src text; v_new text;
  v_fix text[][] := array[
    array['cafe_private.pos_send_order_base(uuid,text,integer,jsonb,timestamp with time zone)',
          'select mi.id, mi.name, mi.price, mi.category_id, c.name as category_name into r',
          'select mi.id, mi.name, cafe_private.eff_price(mi.price, mi.price_out, p_type) as price, mi.category_id, c.name as category_name into r'],
    array['cafe.add_menu_line(bigint,bigint,integer,bigint,text)',
          'select mi.id, mi.name, mi.price, mi.category_id, mi.track_stock, mi.stock_qty, c.name as category_name into r',
          'select mi.id, mi.name, cafe_private.eff_price(mi.price, mi.price_out, o.order_type) as price, mi.category_id, mi.track_stock, mi.stock_qty, c.name as category_name into r'],
    array['cafe_private.apply_order_ops(bigint,jsonb)',
          'select mi2.*, c.name as category_name into r',
          'select mi2.id, mi2.name, mi2.category_id, mi2.track_stock, cafe_private.eff_price(mi2.price, mi2.price_out, o.order_type) as price, c.name as category_name into r']
  ];
  i int;
begin
  for i in 1 .. array_length(v_fix, 1) loop
    v_src := pg_get_functiondef(v_fix[i][1]::regprocedure);
    if position(v_fix[i][2] in v_src) = 0 then raise exception 'النص المتوقع غير موجود في %', v_fix[i][1]; end if;
    v_new := replace(v_src, v_fix[i][2], v_fix[i][3]);
    execute v_new;
  end loop;
end $mig$;
