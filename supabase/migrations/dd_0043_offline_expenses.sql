-- dd_0043: تسجيل المصاريف وقت انقطاع الإنترنت
-- المصروف يُحفظ على جهاز الكاشير، ثم يُرفع هنا عند عودة الاتصال:
--   - بوقته الحقيقي (حتى ٧ أيام إلى الوراء)
--   - مع الوردية التي كانت مفتوحة وقته إن كان من الصندوق
--   - لا يتكرر أبداً (المفتاح الفريد p_key)
-- لا يُفحص رصيد الصندوق هنا: المال صُرف فعلاً، ورفضه يضيّع القيد. يُكتب في سجل التتبع.

create or replace function cafe.add_expense_offline(
  p_key uuid, p_category text, p_amount bigint, p_description text default null,
  p_from_drawer boolean default false, p_spent_at timestamptz default null)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare v_old jsonb; v_res jsonb; v_at timestamptz; v_shift bigint; v_id bigint;
begin
  perform cafe_private.require_till();
  if p_key is null then raise exception 'رقم المصروف من الجهاز ناقص.'; end if;
  perform pg_advisory_xact_lock(hashtext('cafe.expense_offline:' || p_key::text));
  insert into cafe_private.request_keys (key) values (p_key) on conflict (key) do nothing;
  if not found then
    select result into v_old from cafe_private.request_keys where key = p_key;
    return coalesce(v_old, '{}'::jsonb) || '{"repeated": true}'::jsonb;
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000000000 or char_length(p_description) > 200 then
    raise exception 'بيانات المصروف غير صالحة (تأكد من النوع والمبلغ).';
  end if;

  v_at := case when p_spent_at between now() - interval '7 days' and now() + interval '5 minutes'
               then least(p_spent_at, now()) else now() end;

  if coalesce(p_from_drawer, false) then
    select id into v_shift from cafe.shifts where status = 'open' and opened_at <= v_at order by opened_at desc limit 1;
    if v_shift is null then select id into v_shift from cafe.shifts where status = 'open' order by opened_at desc limit 1; end if;
    if v_shift is null then raise exception 'لا توجد وردية مفتوحة. افتح وردية ليُرفع المصروف المحفوظ.'; end if;
  end if;

  insert into cafe.expenses (category, amount, description, from_drawer, shift_id, spent_at, created_by)
  values (p_category, p_amount, nullif(btrim(p_description), ''), coalesce(p_from_drawer, false), v_shift, v_at, auth.uid())
  returning id into v_id;

  perform cafe_private.audit('مصروف بدون إنترنت', p_amount::text,
    concat_ws(' · ', coalesce(nullif(btrim(p_description), ''), p_category),
      'وقت الصرف ' || to_char(v_at at time zone 'Asia/Damascus', 'YYYY-MM-DD HH24:MI'),
      case when coalesce(p_from_drawer, false) then 'من الصندوق' end));

  v_res := jsonb_build_object('id', v_id);
  update cafe_private.request_keys set result = v_res where key = p_key;
  return v_res;
exception when check_violation then raise exception 'بيانات المصروف غير صالحة (تأكد من النوع والمبلغ).';
end $$;

revoke all on function cafe.add_expense_offline(uuid, text, bigint, text, boolean, timestamptz) from public, anon;
grant execute on function cafe.add_expense_offline(uuid, text, bigint, text, boolean, timestamptz) to authenticated;
