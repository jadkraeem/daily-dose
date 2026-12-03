-- dd_0035: تعديل المصاريف، ومنع تكرار التسجيل وقت ضعف النت
--   صاحب المحل بيعدّل (أو بيلغي) المصروف فورًا. الكاشير بيبعت التعديل وما بينطبق لحتى يوافق صاحب المحل.
begin;

create table if not exists cafe.expense_requests (
  id bigint generated always as identity primary key,
  expense_id bigint not null references cafe.expenses(id) on delete cascade,
  changes jsonb not null check (jsonb_typeof(changes) = 'object' and char_length(changes::text) <= 1000),
  before jsonb not null,
  reason text not null check (char_length(reason) between 3 and 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by uuid, requested_by_name text, requested_at timestamptz not null default now(),
  decided_by uuid, decided_at timestamptz
);
create unique index if not exists expense_requests_one_pending on cafe.expense_requests(expense_id) where status = 'pending';
create index if not exists expense_requests_expense_idx on cafe.expense_requests(expense_id);
alter table cafe.expense_requests enable row level security;
revoke all on cafe.expense_requests from public, anon, authenticated;
grant select on cafe.expense_requests to authenticated;
drop policy if exists till_read on cafe.expense_requests;
create policy till_read on cafe.expense_requests for select to authenticated using ((select cafe_private.is_till()));
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'cafe' and tablename = 'expense_requests') then
    alter publication supabase_realtime add table cafe.expense_requests;
  end if;
end $$;

-- تطبيق التعديل (داخلي). p_changes: {"void": true} أو {"category","amount","description","from_drawer"}
create or replace function cafe_private.apply_expense_change(p_id bigint, p_changes jsonb, p_reason text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare e cafe.expenses; v_cat text; v_amt bigint; v_desc text; v_drawer boolean; v_shift bigint; s record;
begin
  select * into e from cafe.expenses where id = p_id for update;
  if not found or e.voided_at is not null then raise exception 'المصروف غير موجود أو ملغى.'; end if;
  if exists (select 1 from cafe.salary_payments where expense_id = e.id and voided_at is null) then
    raise exception 'هذا المصروف دفعة راتب: عدّله من تبويب «الموظفين والرواتب».';
  end if;
  if coalesce(p_changes->'void' = 'true'::jsonb, false) then
    update cafe.expenses set voided_at = now(), voided_by = auth.uid(), void_reason = p_reason, original_amount = e.amount, amount = 0 where id = e.id;
    v_shift := e.shift_id;
  else
    if jsonb_typeof(p_changes->'amount') is distinct from 'number' or jsonb_typeof(p_changes->'from_drawer') is distinct from 'boolean' then
      raise exception 'بيانات التعديل غير صالحة.';
    end if;
    v_cat := p_changes->>'category';
    v_desc := nullif(btrim(coalesce(p_changes->>'description', '')), '');
    v_drawer := (p_changes->>'from_drawer')::boolean;
    if v_cat is null or v_cat not in ('supplies', 'salaries', 'rent', 'utilities', 'maintenance', 'marketing', 'other')
       or (p_changes->>'amount')::numeric <> trunc((p_changes->>'amount')::numeric)
       or (p_changes->>'amount')::numeric not between 1 and 1000000000000 or char_length(v_desc) > 200 then
      raise exception 'بيانات المصروف غير صالحة (تأكد من النوع والمبلغ).';
    end if;
    v_amt := (p_changes->>'amount')::bigint;
    if not v_drawer then v_shift := null;
    elsif e.from_drawer then v_shift := e.shift_id;
    else
      select id into v_shift from cafe.shifts where status = 'open' for update;
      if v_shift is null then raise exception 'لا توجد وردية مفتوحة للدفع من الصندوق.'; end if;
    end if;
    update cafe.expenses set category = v_cat, amount = v_amt, description = v_desc, from_drawer = v_drawer, shift_id = v_shift where id = e.id;
  end if;
  -- الصندوق: الوردية المفتوحة ما بتصير بالسالب، والمسكّرة بيتصحّح المتوقع والفرق
  for s in select * from cafe.shifts where id in (e.shift_id, v_shift) loop
    if s.status = 'open' then
      if (cafe_private.shift_json(s.id)->>'expected_cash')::bigint < 0 then raise exception 'المبلغ أكبر من الموجود بالصندوق.'; end if;
    elsif e.amount is distinct from (select amount from cafe.expenses where id = e.id) or e.shift_id is distinct from v_shift then
      update cafe.shifts set expected_cash = (cafe_private.shift_json(s.id)->>'expected_cash')::bigint,
        difference = counted_cash - (cafe_private.shift_json(s.id)->>'expected_cash')::bigint where id = s.id;
    end if;
  end loop;
end $$;
revoke all on function cafe_private.apply_expense_change(bigint, jsonb, text) from public, anon, authenticated;

create or replace function cafe.request_expense_edit(p_expense_id bigint, p_changes jsonb, p_reason text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare e cafe.expenses; v_reason text; v_mgr boolean; v_id bigint; v_before jsonb; v_what text;
begin
  perform cafe_private.require_till();
  select * into e from cafe.expenses where id = p_expense_id;
  if not found or e.voided_at is not null then raise exception 'المصروف غير موجود أو ملغى.'; end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'object' then raise exception 'بيانات التعديل غير صالحة.'; end if;
  if exists (select 1 from cafe.expense_requests where expense_id = e.id and status = 'pending') then raise exception 'في تعديل لهالمصروف ناطر موافقة صاحب المحل.'; end if;
  v_reason := cafe_private.need_reason(p_reason);
  v_mgr := cafe_private.is_manager();
  v_before := jsonb_build_object('category', e.category, 'amount', e.amount, 'description', e.description, 'from_drawer', e.from_drawer);
  -- منجرّب التعديل ومنرجع عنه، حتى ما ينبعت طلب غلط
  begin
    perform cafe_private.apply_expense_change(e.id, p_changes, v_reason);
    raise exception using errcode = 'P0098', message = 'ok';
  exception when sqlstate 'P0098' then null;
  end;
  insert into cafe.expense_requests (expense_id, changes, before, reason, status, requested_by, requested_by_name, decided_by, decided_at)
  values (e.id, p_changes, v_before, v_reason, case when v_mgr then 'approved' else 'pending' end, auth.uid(),
          (select full_name from cafe.profiles where id = auth.uid()), case when v_mgr then auth.uid() end, case when v_mgr then now() end)
  returning id into v_id;
  v_what := case when coalesce(p_changes->'void' = 'true'::jsonb, false) then format('إلغاء %s', e.amount) else format('%s ← %s', e.amount, p_changes->>'amount') end;
  if v_mgr then
    perform cafe_private.apply_expense_change(e.id, p_changes, v_reason);
    perform cafe_private.audit('تعديل مصروف', format('مصروف #%s', e.id), v_what || ' · ' || v_reason);
  else
    perform cafe_private.audit('طلب تعديل مصروف', format('مصروف #%s', e.id), v_what || ' · ' || v_reason);
  end if;
  return jsonb_build_object('id', v_id, 'applied', v_mgr);
end $$;

create or replace function cafe.decide_expense_edit(p_id bigint, p_approve boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r cafe.expense_requests;
begin
  perform cafe_private.require_manager();
  select * into r from cafe.expense_requests where id = p_id for update;
  if not found or r.status <> 'pending' then raise exception 'الطلب مو موجود أو انحسم من قبل.'; end if;
  if coalesce(p_approve, false) then
    perform cafe_private.apply_expense_change(r.expense_id, r.changes, r.reason);
  end if;
  update cafe.expense_requests set status = case when coalesce(p_approve, false) then 'approved' else 'rejected' end,
    decided_by = auth.uid(), decided_at = now() where id = r.id;
  perform cafe_private.audit(case when coalesce(p_approve, false) then 'موافقة على تعديل مصروف' else 'رفض تعديل مصروف' end, format('مصروف #%s', r.expense_id), r.reason);
  return jsonb_build_object('expense_id', r.expense_id, 'approved', coalesce(p_approve, false));
end $$;

revoke all on function cafe.request_expense_edit(bigint, jsonb, text) from public, anon;
revoke all on function cafe.decide_expense_edit(bigint, boolean) from public, anon;
grant execute on function cafe.request_expense_edit(bigint, jsonb, text) to authenticated;
grant execute on function cafe.decide_expense_edit(bigint, boolean) to authenticated;

-- ---------- ضعف النت: نفس الحفظ ما بيتسجّل مرتين ----------
--   كل نافذة تسجيل إلها مفتاح: إذا انعاد الإرسال بنفس المفتاح بيرجع نفس النتيجة بلا تسجيل جديد.
--   وإذا نفس الشخص سجّل نفس المصروف خلال ٣ دقايق (سكّر النافذة وعاد) بيطلب تأكيد.
create table if not exists cafe_private.request_keys (
  key uuid primary key,
  result jsonb,
  created_at timestamptz not null default now()
);
alter table cafe_private.request_keys enable row level security;
revoke all on cafe_private.request_keys from public, anon, authenticated;

create or replace function cafe.add_expense_once(p_key uuid, p_category text, p_amount bigint, p_description text default null,
  p_from_drawer boolean default false, p_force boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_old jsonb; v_id bigint; v_res jsonb;
begin
  perform cafe_private.require_till();
  if p_key is null then raise exception 'طلب غير صالح.'; end if;
  insert into cafe_private.request_keys (key) values (p_key) on conflict (key) do nothing;
  if not found then
    select result into v_old from cafe_private.request_keys where key = p_key;
    return coalesce(v_old, '{}'::jsonb) || '{"repeated": true}'::jsonb;
  end if;
  if not coalesce(p_force, false) and exists (select 1 from cafe.expenses
       where created_by = auth.uid() and voided_at is null and category = p_category and amount = p_amount
         and coalesce(description, '') = coalesce(nullif(btrim(p_description), ''), '') and created_at > now() - interval '3 minutes') then
    raise exception using errcode = 'P0097', message = 'نفس المصروف تسجّل من شوي.';
  end if;
  v_id := cafe.add_expense(p_category, p_amount, p_description, p_from_drawer, null);
  v_res := jsonb_build_object('id', v_id);
  update cafe_private.request_keys set result = v_res where key = p_key;
  return v_res;
end $$;

create or replace function cafe.pay_employee_once(p_key uuid, p_employee_id bigint, p_kind text, p_amount bigint,
  p_from_drawer boolean default false, p_note text default null, p_date date default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_old jsonb; v_res jsonb;
begin
  perform cafe_private.require_till();
  if p_key is null then raise exception 'طلب غير صالح.'; end if;
  insert into cafe_private.request_keys (key) values (p_key) on conflict (key) do nothing;
  if not found then
    select result into v_old from cafe_private.request_keys where key = p_key;
    return coalesce(v_old, '{}'::jsonb) || '{"repeated": true}'::jsonb;
  end if;
  v_res := jsonb_build_object('result', to_jsonb(cafe.pay_employee(p_employee_id, p_kind, p_amount, p_from_drawer, p_note, p_date)));
  update cafe_private.request_keys set result = v_res where key = p_key;
  return v_res;
end $$;

revoke all on function cafe.add_expense_once(uuid, text, bigint, text, boolean, boolean) from public, anon;
revoke all on function cafe.pay_employee_once(uuid, bigint, text, bigint, boolean, text, date) from public, anon;
grant execute on function cafe.add_expense_once(uuid, text, bigint, text, boolean, boolean) to authenticated;
grant execute on function cafe.pay_employee_once(uuid, bigint, text, bigint, boolean, text, date) to authenticated;

notify pgrst, 'reload schema';
commit;
