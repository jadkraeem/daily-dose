-- dd_0055: الطلبات المسبقة والتوصيل (منقولة من برايم كاش pv_0030 + pv_0033 + pv_0034، مبسّطة لمحل واحد)
-- • طلب بموعد تسليم، استلام أو توصيل بعنوان، ومجموع وعربون.
-- • العربون النقدي يدخل صندوق الوردية المفتوحة (drawer_moves). عند التسليم تُسجَّل الفاتورة كاملة من شاشة البيع،
--   فيُخصم العربون من المتوقع حتى لا يُحسب مرتين. عند الإلغاء يُخصم إذا أُعيد نقداً.
-- • shift_json: «مقبوضات أخرى» (other_in) تدخل المتوقع في الصندوق.
-- • النسخة الاحتياطية صارت تشمل: الطلبات المسبقة، حركات الصندوق، الحجوزات، الديون، الموردين.

create table if not exists cafe.preorders (
  id bigint generated always as identity primary key,
  customer_name text not null check (char_length(customer_name) between 2 and 80),
  phone text not null default '' check (char_length(phone) <= 30),
  due_at timestamptz not null,
  delivery boolean not null default false,
  address text not null default '' check (char_length(address) <= 300),
  details text not null check (char_length(details) between 2 and 1000),
  total bigint not null default 0 check (total between 0 and 1000000000000),
  deposit bigint not null default 0 check (deposit >= 0),
  status text not null default 'new' check (status in ('new', 'ready', 'done', 'cancelled')),
  note text not null default '' check (char_length(note) <= 300),
  client_ref uuid unique,
  created_at timestamptz not null default now(),
  created_by uuid references cafe.profiles(id) on delete set null,
  created_by_name text not null default '',
  check (deposit <= total)
);
create index if not exists preorders_due on cafe.preorders(due_at);

create table if not exists cafe.drawer_moves (
  id bigint generated always as identity primary key,
  shift_id bigint not null references cafe.shifts(id),
  preorder_id bigint not null references cafe.preorders(id),
  amount bigint not null check (amount <> 0),
  note text not null default '',
  at timestamptz not null default now(),
  by_name text not null default ''
);
create index if not exists drawer_moves_shift on cafe.drawer_moves(shift_id);
create index if not exists drawer_moves_pre on cafe.drawer_moves(preorder_id);

alter table cafe.preorders enable row level security;      -- الوصول عبر الدوال فقط
alter table cafe.drawer_moves enable row level security;
revoke all on cafe.preorders, cafe.drawer_moves from anon, authenticated;

-- ملخص الوردية: نفسه مع إضافة other_in إلى المتوقع
create or replace function cafe_private.shift_json(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare s cafe.shifts; v_cash bigint; v_card bigint; v_cnt bigint; v_exp bigint; v_in bigint;
begin
  select * into s from cafe.shifts where id = p_id;
  if not found then return null; end if;
  select coalesce(sum(total) filter (where payment_method = 'cash'), 0), coalesce(sum(total) filter (where payment_method = 'card'), 0), count(*)
    into v_cash, v_card, v_cnt from cafe.orders where shift_id = s.id and paid_at is not null and status <> 'cancelled';
  select coalesce(sum(amount), 0) into v_exp from cafe.expenses where shift_id = s.id and from_drawer;
  select coalesce(sum(amount), 0) into v_in from cafe.drawer_moves where shift_id = s.id;
  return jsonb_build_object('id', s.id, 'status', s.status, 'opened_at', s.opened_at, 'closed_at', s.closed_at,
    'opened_by', (select full_name from cafe.profiles where id = s.opened_by), 'closed_by', (select full_name from cafe.profiles where id = s.closed_by),
    'opening_cash', s.opening_cash, 'cash_sales', v_cash, 'card_sales', v_card, 'paid_orders', v_cnt, 'cash_expenses', v_exp, 'other_in', v_in,
    'expected_cash', s.opening_cash + v_cash - v_exp + v_in, 'counted_cash', s.counted_cash, 'difference', s.difference, 'note', s.note,
    'unpaid_open', (select count(*) from cafe.orders where paid_at is null and status <> 'cancelled'));
end $$;

create or replace function cafe_private.blind(p jsonb)
returns jsonb language sql stable security definer set search_path to '' as $$
  select case when p->>'status' = 'open' and not cafe_private.is_manager()
    then p || '{"blind":true,"cash_sales":null,"card_sales":null,"cash_expenses":null,"other_in":null,"expected_cash":null}'::jsonb else p end
$$;

-- حركة على صندوق الوردية المفتوحة (موجبة: قبض، سالبة: خصم). بلا وردية مفتوحة: خطأ واضح
create or replace function cafe_private.drawer_add(p_preorder bigint, p_amount bigint, p_note text)
returns void language plpgsql security definer set search_path to '' as $$
declare v_shift bigint;
begin
  if coalesce(p_amount, 0) = 0 then return; end if;
  select id into v_shift from cafe.shifts where status = 'open' for update;
  if v_shift is null then raise exception 'لا توجد وردية مفتوحة. افتح الوردية أولاً لأن العربون نقدي في الصندوق.'; end if;
  insert into cafe.drawer_moves (shift_id, preorder_id, amount, note, by_name)
  values (v_shift, p_preorder, p_amount, p_note, coalesce(cafe_private.my_name(), ''));
end $$;

create or replace function cafe.preorders_list(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform cafe_private.require_till();
  if p_from is null or p_to is null or p_to - p_from not between 0 and 62 then raise exception 'الفترة غير صالحة.'; end if;
  return jsonb_build_object(
    'can_cancel', cafe_private.can('orders'),
    'shift_open', exists (select 1 from cafe.shifts where status = 'open'),
    -- المتأخرة التي لم تُسلَّم تظهر دائماً
    'items', coalesce((select jsonb_agg(x order by x.due_at) from (
      select p.id, p.customer_name, p.phone, p.due_at, p.delivery, p.address, p.details, p.total, p.deposit, p.status, p.note, p.created_by_name,
        (select coalesce(sum(m.amount), 0) from cafe.drawer_moves m where m.preorder_id = p.id)::bigint as in_drawer
      from cafe.preorders p
      where (p.due_at at time zone 'Asia/Damascus')::date between p_from and p_to
         or (p.status in ('new', 'ready') and p.due_at < now())) x), '[]'::jsonb));
end $$;

create or replace function cafe.preorder_save(p_ref uuid, p_id bigint, p jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_id bigint; v_old bigint := 0; v_due timestamptz; v_total bigint; v_dep bigint; v_del boolean; v_name text;
begin
  perform cafe_private.require_till();
  if p_id is null then
    if p_ref is null then raise exception 'بيانات الطلب غير صالحة.'; end if;
    select id into v_id from cafe.preorders where client_ref = p_ref;   -- إعادة إرسال الطلب نفسه
    if v_id is not null then return jsonb_build_object('id', v_id); end if;
  end if;
  v_due := (p ->> 'due_at')::timestamptz; v_total := coalesce((p ->> 'total')::bigint, 0); v_dep := coalesce((p ->> 'deposit')::bigint, 0);
  v_del := coalesce((p ->> 'delivery')::boolean, false); v_name := btrim(coalesce(p ->> 'customer_name', ''));
  if char_length(v_name) < 2 then raise exception 'اكتب اسم الزبون.'; end if;
  if v_due is null then raise exception 'حدّد موعد التسليم.'; end if;
  if v_del and char_length(btrim(coalesce(p ->> 'address', ''))) < 3 then raise exception 'اكتب عنوان التوصيل.'; end if;
  if v_dep > v_total then raise exception 'العربون أكبر من المجموع.'; end if;
  if p_id is null then
    if v_due < now() - interval '1 hour' then raise exception 'موعد التسليم مضى.'; end if;
    insert into cafe.preorders (customer_name, phone, due_at, delivery, address, details, total, deposit, note, client_ref, created_by, created_by_name)
    values (v_name, btrim(coalesce(p ->> 'phone', '')), v_due, v_del, case when v_del then btrim(p ->> 'address') else '' end,
      btrim(coalesce(p ->> 'details', '')), v_total, v_dep, btrim(coalesce(p ->> 'note', '')), p_ref, auth.uid(), coalesce(cafe_private.my_name(), ''))
    returning id into v_id;
  else
    select id, deposit into v_id, v_old from cafe.preorders where id = p_id and status in ('new', 'ready') for update;
    if v_id is null then raise exception 'الطلب غير موجود أو أُغلق.'; end if;
    update cafe.preorders set customer_name = v_name, phone = btrim(coalesce(p ->> 'phone', '')), due_at = v_due, delivery = v_del,
      address = case when v_del then btrim(p ->> 'address') else '' end, details = btrim(coalesce(p ->> 'details', '')),
      total = v_total, deposit = v_dep, note = btrim(coalesce(p ->> 'note', '')) where id = v_id;
  end if;
  if coalesce((p ->> 'deposit_cash')::boolean, false) then
    perform cafe_private.drawer_add(v_id, v_dep - v_old, 'عربون ' || v_name);
  end if;
  perform cafe_private.audit(case when p_id is null then 'طلب مسبق جديد' else 'تعديل طلب مسبق' end, format('#%s %s', v_id, v_name),
    format('المجموع %s · العربون %s', v_total, v_dep) || case when p_id is not null and v_old <> v_dep then format(' (كان %s)', v_old) else '' end);
  return jsonb_build_object('id', v_id);
exception
  when check_violation then raise exception 'تأكد من تفاصيل الطلب والمبالغ.';
  when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then raise exception 'بيانات الطلب غير صالحة.';
end $$;

create or replace function cafe.preorder_status(p_id bigint, p_status text, p_refund boolean default false)
returns void language plpgsql security definer set search_path to '' as $$
declare r cafe.preorders; v_in bigint;
begin
  perform cafe_private.require_till();
  if p_status is null or p_status not in ('ready', 'done', 'cancelled') then raise exception 'الحالة غير صالحة.'; end if;
  if p_status = 'cancelled' and not cafe_private.can('orders') then raise exception 'إلغاء الطلب المسبق لصاحب المحل أو لمن يملك الصلاحية.' using errcode = '42501'; end if;
  select * into r from cafe.preorders where id = p_id and status in ('new', 'ready') for update;
  if r.id is null then raise exception 'الطلب غير موجود أو أُغلق.'; end if;
  if p_status = 'done' or (p_status = 'cancelled' and coalesce(p_refund, false)) then
    select coalesce(sum(amount), 0) into v_in from cafe.drawer_moves where preorder_id = r.id;
    perform cafe_private.drawer_add(r.id, -v_in, case when p_status = 'done' then 'تسليم طلب ' else 'إعادة عربون ' end || r.customer_name);
  end if;
  update cafe.preorders set status = p_status where id = r.id;
  perform cafe_private.audit('حالة طلب مسبق', format('#%s %s', r.id, r.customer_name),
    case p_status when 'ready' then 'جاهز' when 'done' then 'سُلِّم' else 'أُلغي' || case when r.deposit > 0 then case when p_refund then ' وأُعيد العربون' else ' دون إعادة العربون' end else '' end end);
end $$;

-- النسخة الاحتياطية: الدالة الحالية كما هي، ويُضاف إليها ما استجدّ من جداول
do $$
begin
  if to_regprocedure('cafe_private.backup_base()') is null then
    alter function cafe.backup_export() set schema cafe_private;
    alter function cafe_private.backup_export() rename to backup_base;
  end if;
end $$;
create or replace function cafe.backup_export()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v jsonb;
begin
  perform cafe_private.require_till();
  v := cafe_private.backup_base();
  return jsonb_set(v, '{tables}', (v -> 'tables') || jsonb_build_object(
    'preorders',        (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.preorders t),
    'drawer_moves',     (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.drawer_moves t),
    'table_reservations', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.table_reservations t),
    'credit_customers', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.credit_customers t),
    'credit_moves',     (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.credit_moves t),
    'suppliers',        (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.suppliers t),
    'supplier_moves',   (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from cafe.supplier_moves t)));
end $$;

revoke execute on function cafe_private.drawer_add(bigint, bigint, text), cafe_private.backup_base() from public, anon, authenticated;
revoke execute on function cafe.backup_export(), cafe.preorders_list(date, date), cafe.preorder_save(uuid, bigint, jsonb), cafe.preorder_status(bigint, text, boolean) from public, anon;
grant execute on function cafe.backup_export(), cafe.preorders_list(date, date), cafe.preorder_save(uuid, bigint, jsonb), cafe.preorder_status(bigint, text, boolean) to authenticated;
notify pgrst, 'reload schema';
