-- dd_0054: اسم الزبون ورقمه (اختياريان) لطلب السفري من «طلب جديد» عند الكاشير.
-- يُربط بالطلب عبر client_ref، فيعمل أيضاً بعد مزامنة طلب محفوظ دون إنترنت. (طُبِّقت عبر MCP)
create or replace function cafe.pos_set_customer(p_ref uuid, p_name text, p_phone text)
returns void language plpgsql security definer set search_path to '' as $$
declare v_name text := nullif(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), '');
        v_phone text := nullif(translate(regexp_replace(coalesce(p_phone, ''), '[\s-]', '', 'g'), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '');
begin
  perform cafe_private.require_till();
  if v_name is null and v_phone is null then return; end if;
  if v_name is not null and char_length(v_name) > 40 then raise exception 'اسم الزبون طويل (40 حرفاً على الأكثر).'; end if;
  if v_phone is not null and v_phone !~ '^09[0-9]{8}$' then raise exception 'رقم الجوال يبدأ بـ09 ويتكوّن من 10 أرقام.'; end if;
  update cafe.orders set customer_name = coalesce(v_name, customer_name), customer_phone = coalesce(v_phone, customer_phone)
  where client_ref = p_ref and order_type = 'takeaway';
end $$;
revoke execute on function cafe.pos_set_customer(uuid, text, text) from public, anon;
grant execute on function cafe.pos_set_customer(uuid, text, text) to authenticated;
