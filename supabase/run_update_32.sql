-- dd_0032: الأرقام بتنحفظ وبتنعرض متل ما كتبها الشخص (بلا رمز دولة وبلا اختصار)
--   بطاقات الولاء: phone_display = الرقم متل ما انكتب؛ العمود phone بيضل أرقام بس للمطابقة («عندي بطاقة» والبحث وعدم التكرار).
--   طلب السفري: الرقم بينحفظ متل ما انكتب، والتحقق والمطابقة على الأرقام.
--   رقم واتساب صاحب المحل: بينحفظ متل ما انكتب (أرقام ومسافات و+).
begin;

alter table cafe.loyalty_cards add column if not exists phone_display text;
alter table cafe.loyalty_cards drop constraint if exists loyalty_cards_phone_display_check;
alter table cafe.loyalty_cards add constraint loyalty_cards_phone_display_check check (phone_display is null or char_length(phone_display) between 1 and 30);

-- البطاقات القديمة: كانت بتنحفظ بـ963، منرجّعها متل ما انكتبت (09…)
select set_config('cafe.fx', '1', true);
update cafe.loyalty_cards set phone_display = case when phone ~ '^9639[0-9]{8}$' then '0' || substr(phone, 4) else phone end
 where phone_display is null;
select set_config('cafe.fx', '', true);

create or replace function cafe_private.card_json(c cafe.loyalty_cards, p_staff boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('code', c.code, 'name', c.name, 'stamps', c.stamps, 'needed', s.stamps_needed, 'reward', s.reward,
      'rewards_redeemed', c.rewards_redeemed, 'active', s.active, 'note', s.card_note, 'cafe', (select cafe_name from cafe.settings where id = 1))
    || case when p_staff then jsonb_build_object('phone', coalesce(c.phone_display, c.phone), 'last_stamp_at', c.last_stamp_at) else '{}'::jsonb end
  from cafe.loyalty_settings s where s.id = 1
$$;

create or replace function cafe_private.create_card(p_name text, p_phone text, p_staff uuid) returns cafe.loyalty_cards
language plpgsql security definer set search_path = '' as $$
declare
  s cafe.loyalty_settings; c cafe.loyalty_cards; b bytea; v_code text;
  v_name text := btrim(coalesce(p_name, '')); v_phone text := cafe_private.phone_key(p_phone);
  v_shown text := btrim(regexp_replace(coalesce(p_phone, ''), '\s+', ' ', 'g'));
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  select * into s from cafe.loyalty_settings where id = 1;
  if not s.active then raise exception 'بطاقة الولاء غير متاحة حالياً.'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 60 then raise exception 'اكتب الاسم (حرفين على الأقل).'; end if;
  if v_phone !~ '^[0-9]{7,15}$' or char_length(v_shown) > 30 then raise exception 'رقم الجوال غير صحيح.'; end if;
  if exists (select 1 from cafe.loyalty_cards where phone = v_phone) then
    raise exception 'هذا الرقم عنده بطاقة من قبل. اكبس «عندي بطاقة» واكتب نفس اسمك ورقمك.';
  end if;
  b := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
  select string_agg(substr(abc, (get_byte(b, i) % 32) + 1, 1), '' order by n) into v_code
    from unnest(array[0,1,2,3,4,5,9,10,11,12]) with ordinality u(i, n);
  insert into cafe.loyalty_cards (code, name, phone, phone_display, stamps, last_stamp_at)
  values (v_code, v_name, v_phone, v_shown, s.welcome_stamps, case when s.welcome_stamps > 0 then now() end) returning * into c;
  insert into cafe.loyalty_events (card_id, kind, amount, staff_id) values (c.id, 'join', 0, p_staff);
  return c;
end $$;

create or replace function cafe.loyalty_edit_card(p_code text, p_name text, p_phone text, p_stamps integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c cafe.loyalty_cards; v_name text := btrim(coalesce(p_name, '')); v_phone text := cafe_private.phone_key(p_phone);
  v_shown text := btrim(regexp_replace(coalesce(p_phone, ''), '\s+', ' ', 'g')); v_old int;
begin
  perform cafe_private.require_manager();
  c := cafe_private.staff_card(p_code);
  if char_length(v_name) not between 2 and 60 or v_phone !~ '^[0-9]{7,15}$' or char_length(v_shown) > 30 or p_stamps is null or p_stamps not between 0 and 100 then
    raise exception 'بيانات البطاقة غير صالحة.';
  end if;
  v_old := c.stamps;
  update cafe.loyalty_cards set name = v_name, phone = v_phone, phone_display = v_shown, stamps = p_stamps where id = c.id returning * into c;
  perform cafe_private.audit('تعديل بطاقة ولاء', c.name, format('الأختام %s ← %s', v_old, p_stamps));
  return cafe_private.card_json(c, true);
exception when unique_violation then raise exception 'الرقم مستعمل ببطاقة تانية.';
end $$;

-- طلب السفري: بينحفظ الرقم متل ما انكتب
alter table cafe.orders drop constraint if exists orders_customer_phone_check;
alter table cafe.orders add constraint orders_customer_phone_check check (customer_phone is null or (char_length(customer_phone) between 7 and 20 and customer_phone ~ '^[0-9٠-٩+ ()-]+$'));
create or replace function cafe.place_takeaway(p_items jsonb, p_name text, p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
        v_phone text := translate(regexp_replace(coalesce(p_phone, ''), '[\s-]', '', 'g'), '٠١٢٣٤٥٦٧٨٩', '0123456789');
        v_shown text := btrim(regexp_replace(coalesce(p_phone, ''), '\s+', ' ', 'g'));
        v jsonb;
begin
  if not cafe_private.network_ok() then raise exception 'الطلب متاح فقط من شبكة واي فاي الكافيه. اتصل بالشبكة ثم أعد المحاولة.'; end if;
  if char_length(v_name) not between 2 and 40 then raise exception 'اكتب اسمك (حرفين على الأقل).'; end if;
  if v_phone !~ '^09[0-9]{8}$' or char_length(v_shown) > 20 then raise exception 'رقم الجوال لازم يبلّش بـ09 ويكون ١٠ أرقام.'; end if;
  perform pg_advisory_xact_lock(hashtext('cafe.place_order'));
  if (select count(*) from cafe.orders where created_by is null and created_at > now() - interval '1 minute') >= 40
     or (select count(*) from cafe.orders where created_by is null and order_type = 'takeaway' and created_at > now() - interval '1 minute') >= 8 then
    raise exception 'في ضغط طلبات هلق. انتظر دقيقة أو اطلب من الكاشير.';
  end if;
  if (select count(*) from cafe.orders where translate(regexp_replace(coalesce(customer_phone, ''), '[\s-]', '', 'g'), '٠١٢٣٤٥٦٧٨٩', '0123456789') = v_phone
        and created_at > now() - interval '5 minutes') >= 3 then
    raise exception 'انبعتت طلبات كتير من هالرقم. انتظر شوي أو اطلب من الكاشير.';
  end if;
  v := cafe_private.insert_order(null, null, 'takeaway', p_items, null);
  update cafe.orders set customer_name = v_name, customer_phone = v_shown where id = (v->>'order_id')::bigint;
  return v || jsonb_build_object('customer_name', v_name);
end $$;

-- رقم واتساب صاحب المحل: متل ما انكتب
alter table cafe.settings drop constraint if exists settings_owner_whatsapp_check;
alter table cafe.settings add constraint settings_owner_whatsapp_check check (owner_whatsapp is null or owner_whatsapp ~ '^[0-9+ ()-]{7,25}$');

notify pgrst, 'reload schema';
commit;
