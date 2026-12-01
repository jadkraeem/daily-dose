-- dd_0019: «اطلب الفاتورة» من المنيو، بيوصل للكاشير والكرسون ومسؤول الأراكيل
begin;

-- توسيع أنواع النداءات المسموحة (استبدال قيد التحقق بس، ما بيمسح أي بيانات)
alter table cafe.service_calls drop constraint service_calls_kind_check;
alter table cafe.service_calls add constraint service_calls_kind_check check (kind in ('waiter', 'charcoal', 'bill'));

create or replace function cafe.call_service(p_table int, p_kind text) returns text
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not cafe_private.network_ok() then raise exception 'هالخدمة متاحة من شبكة واي فاي الكافيه.'; end if;
  if p_kind is null or p_kind not in ('waiter', 'charcoal', 'bill') then raise exception 'طلب غير صالح.'; end if;
  if not exists (select 1 from cafe.cafe_tables where number = p_table and active) then
    raise exception 'رقم الطاولة غير صالح. امسح رمز QR الموجود على طاولتك مرة أخرى.';
  end if;
  perform pg_advisory_xact_lock(hashtext('cafe.call_service'));
  if exists (select 1 from cafe.service_calls where table_number = p_table and kind = p_kind and done_at is null
             and created_at > now() - interval '5 minutes') then
    return 'pending';   -- النداء واصل وناطر
  end if;
  if (select count(*) from cafe.service_calls where table_number = p_table and created_at > now() - interval '1 minute') >= 3
     or (select count(*) from cafe.service_calls where created_at > now() - interval '1 minute') >= 30 then
    raise exception 'انبعتت نداءات كتيرة. انتظر دقيقة.';
  end if;
  insert into cafe.service_calls (table_number, kind) values (p_table, p_kind);
  return 'sent';
end $$;

-- طلب الفاتورة بيوصل لكل حسابات الصالة والكاشير وصاحب المحل مهما كانت وظيفة الموظف
create or replace function cafe_private.call_kinds(p_user uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select array_remove(array[case when e.recv_waiter then 'waiter' end, case when e.recv_charcoal then 'charcoal' end], null)
       from cafe.employees e where e.account_id = p.id and e.active),
    case p.role::text when 'waiter' then array['waiter'] when 'shisha' then array['charcoal']
                      when 'manager' then array['waiter', 'charcoal'] when 'cashier' then array['waiter', 'charcoal'] else array[]::text[] end)
    || case when p.role::text in ('manager', 'cashier', 'waiter', 'shisha') then array['bill'] else array[]::text[] end
  from cafe.profiles p where p.id = p_user and p.active
$$;

notify pgrst, 'reload schema';
commit;
