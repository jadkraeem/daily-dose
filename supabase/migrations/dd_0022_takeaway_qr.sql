-- dd_0022: رمز QR للسفري. الزبون بيطلب من المنيو بس بيكتب اسمه ورقم جواله (سوري: ٠٩ وعشر أرقام)
begin;

alter table cafe.orders add column if not exists customer_name text check (customer_name is null or char_length(customer_name) between 2 and 40);
alter table cafe.orders add column if not exists customer_phone text check (customer_phone is null or customer_phone ~ '^09[0-9]{8}$');

create or replace function cafe.place_takeaway(p_items jsonb, p_name text, p_phone text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
        v_phone text := translate(regexp_replace(coalesce(p_phone, ''), '[\s-]', '', 'g'), '٠١٢٣٤٥٦٧٨٩', '0123456789');
        v jsonb;
begin
  if not cafe_private.network_ok() then raise exception 'الطلب متاح فقط من شبكة واي فاي الكافيه. اتصل بالشبكة ثم أعد المحاولة.'; end if;
  if char_length(v_name) not between 2 and 40 then raise exception 'اكتب اسمك (حرفين على الأقل).'; end if;
  if v_phone !~ '^09[0-9]{8}$' then raise exception 'رقم الجوال لازم يبلّش بـ09 ويكون ١٠ أرقام.'; end if;
  perform pg_advisory_xact_lock(hashtext('cafe.place_order'));
  if (select count(*) from cafe.orders where created_by is null and created_at > now() - interval '1 minute') >= 40
     or (select count(*) from cafe.orders where created_by is null and order_type = 'takeaway' and created_at > now() - interval '1 minute') >= 8 then
    raise exception 'في ضغط طلبات هلق. انتظر دقيقة أو اطلب من الكاشير.';
  end if;
  if (select count(*) from cafe.orders where customer_phone = v_phone and created_at > now() - interval '5 minutes') >= 3 then
    raise exception 'انبعتت طلبات كتير من هالرقم. انتظر شوي أو اطلب من الكاشير.';
  end if;
  v := cafe_private.insert_order(null, null, 'takeaway', p_items, null);
  update cafe.orders set customer_name = v_name, customer_phone = v_phone where id = (v->>'order_id')::bigint;
  return v || jsonb_build_object('customer_name', v_name);
end $$;

-- الطلب من المنيو بلا طاولة صار من رمز السفري بس (مع الاسم والرقم)
create or replace function cafe.place_order(p_table int, p_items jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t cafe.cafe_tables;
begin
  if not cafe_private.network_ok() then raise exception 'الطلب متاح فقط من شبكة واي فاي الكافيه. اتصل بالشبكة ثم أعد المحاولة.'; end if;
  if p_table is null then raise exception 'للطلب سفري امسح رمز السفري عند الكاشير.'; end if;
  perform pg_advisory_xact_lock(hashtext('cafe.place_order'));
  if (select count(*) from cafe.orders where created_by is null and created_at > now() - interval '1 minute') >= 40 then
    raise exception 'النظام مشغول حالياً. أعد المحاولة بعد دقيقة.';
  end if;
  select * into t from cafe.cafe_tables where number = p_table and active;
  if not found then raise exception 'رقم الطاولة غير صالح. امسح رمز QR الموجود على طاولتك مرة أخرى.'; end if;
  if (select count(*) from cafe.orders where table_id = t.id and created_by is null and created_at > now() - interval '1 minute') >= 3 then
    raise exception 'تم إرسال طلبات كثيرة من هذه الطاولة خلال دقيقة. انتظر قليلاً ثم أعد المحاولة.';
  end if;
  return cafe_private.insert_order(t.id, t.number, 'table', p_items, null);
end $$;

revoke all on function cafe.place_takeaway(jsonb, text, text) from public;
grant execute on function cafe.place_takeaway(jsonb, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
