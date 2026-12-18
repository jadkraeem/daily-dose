-- dd_0053: العملاء والديون + الموردون والمشتريات (منقولة من برايم كاش pv_0030، مبسّطة لمحل واحد)
-- • الديون: دَين على العميل وتسديد منه، ورصيد كل عميل، وسقف اختياري. الكاشير يسجّل، والإلغاء بسبب لمن يملك صلاحية «credit».
-- • الموردون: فاتورة شراء ودفعة للمورد. الدفعة تُسجَّل مصروفاً «مستلزمات» (من الصندوق أو من خارجه). القسم لمن يملك صلاحية «suppliers».
-- لا حذف: الإلغاء بسبب ويُسجَّل في سجل التتبع. (طُبِّقت عبر MCP)

create or replace function cafe_private.perm_keys()
returns text[] language sql immutable set search_path to '' as $$
  select array['reports','inventory','orders','expenses','loyalty','employees','prices','audit','settings','credit','suppliers']::text[];
$$;

-- ---------- العملاء والديون ----------
create table if not exists cafe.credit_customers (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 2 and 80),
  phone text not null default '' check (char_length(phone) <= 30),
  note text not null default '' check (char_length(note) <= 200),
  credit_limit bigint check (credit_limit is null or credit_limit >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists cafe.credit_moves (
  id bigint generated always as identity primary key,
  customer_id bigint not null references cafe.credit_customers(id),
  kind text not null check (kind in ('debt', 'payment')),
  amount bigint not null check (amount between 1 and 1000000000000),
  note text not null default '' check (char_length(note) <= 200),
  at timestamptz not null default now(),
  by_user uuid references cafe.profiles(id) on delete set null,
  by_name text not null default '',
  client_ref uuid unique,
  voided_at timestamptz, void_reason text
);
create index if not exists credit_moves_customer_idx on cafe.credit_moves (customer_id, at desc);
create index if not exists credit_moves_by_idx on cafe.credit_moves (by_user);
alter table cafe.credit_customers enable row level security;
alter table cafe.credit_moves enable row level security;
revoke all on cafe.credit_customers, cafe.credit_moves from anon, authenticated;

create or replace function cafe_private.my_name()
returns text language sql stable security definer set search_path to '' as $$
  select coalesce(nullif(full_name, ''), '') from cafe.profiles where id = auth.uid()
$$;

create or replace function cafe.credit_list()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform cafe_private.require_till();
  return jsonb_build_object('can_void', cafe_private.can('credit'), 'customers', coalesce((
    select jsonb_agg(x order by x.balance desc, x.name) from (
      select c.id, c.name, c.phone, c.note, c.credit_limit, c.active,
        coalesce(sum(case when l.kind = 'debt' then l.amount else -l.amount end) filter (where l.voided_at is null), 0)::bigint as balance,
        max(l.at) filter (where l.voided_at is null) as last_at
      from cafe.credit_customers c left join cafe.credit_moves l on l.customer_id = c.id
      group by c.id) x), '[]'::jsonb));
end $$;

create or replace function cafe.credit_moves_of(p_customer bigint)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform cafe_private.require_till();
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'amount', l.amount, 'note', l.note, 'at', l.at,
                     'by_name', l.by_name, 'voided_at', l.voided_at, 'void_reason', l.void_reason) order by l.at desc)
    from (select * from cafe.credit_moves where customer_id = p_customer order by at desc limit 300) l), '[]'::jsonb);
end $$;

create or replace function cafe.credit_save_customer(p_id bigint, p_c jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_id bigint; v_lim bigint;
begin
  perform cafe_private.require_till();
  v_lim := nullif(p_c ->> 'credit_limit', '')::bigint;
  if char_length(btrim(coalesce(p_c ->> 'name', ''))) < 2 then raise exception 'اكتب اسم العميل.'; end if;
  if p_id is null then
    insert into cafe.credit_customers (name, phone, note, credit_limit)
    values (btrim(p_c ->> 'name'), btrim(coalesce(p_c ->> 'phone', '')), btrim(coalesce(p_c ->> 'note', '')), v_lim) returning id into v_id;
  else
    -- السقف والإيقاف لمن يملك صلاحية الديون
    update cafe.credit_customers set name = btrim(p_c ->> 'name'), phone = btrim(coalesce(p_c ->> 'phone', '')), note = btrim(coalesce(p_c ->> 'note', '')),
      credit_limit = case when cafe_private.can('credit') then v_lim else credit_limit end,
      active = case when cafe_private.can('credit') then coalesce((p_c ->> 'active')::boolean, active) else active end
    where id = p_id returning id into v_id;
    if v_id is null then raise exception 'العميل غير موجود.'; end if;
  end if;
  perform cafe_private.audit(case when p_id is null then 'إضافة عميل' else 'تعديل عميل' end, btrim(p_c ->> 'name'), '');
  return jsonb_build_object('id', v_id);
exception when check_violation then raise exception 'بيانات العميل غير صالحة.';
end $$;

create or replace function cafe.credit_move(p_ref uuid, p_customer bigint, p_kind text, p_amount bigint, p_note text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_c cafe.credit_customers; v_bal bigint; v_id bigint;
begin
  perform cafe_private.require_till();
  if p_ref is null then raise exception 'طلب غير صالح.'; end if;
  select id into v_id from cafe.credit_moves where client_ref = p_ref;
  if v_id is not null then return jsonb_build_object('id', v_id, 'repeated', true); end if;
  select * into v_c from cafe.credit_customers where id = p_customer for update;
  if v_c.id is null then raise exception 'العميل غير موجود.'; end if;
  if p_kind not in ('debt', 'payment') then raise exception 'نوع الحركة غير صالح.'; end if;
  if p_amount is null or p_amount < 1 or p_amount > 1000000000000 then raise exception 'اكتب المبلغ.'; end if;
  select coalesce(sum(case when kind = 'debt' then amount else -amount end), 0) into v_bal
    from cafe.credit_moves where customer_id = p_customer and voided_at is null;
  if p_kind = 'debt' and not v_c.active then raise exception 'هذا العميل موقوف عن الدَّين.'; end if;
  if p_kind = 'debt' and v_c.credit_limit is not null and v_bal + p_amount > v_c.credit_limit then
    raise exception 'يتجاوز سقف الدَّين لهذا العميل (الرصيد الحالي %).', v_bal;
  end if;
  if p_kind = 'payment' and p_amount > v_bal then raise exception 'المبلغ أكبر من الدَّين المتبقي (%).', v_bal; end if;
  insert into cafe.credit_moves (customer_id, kind, amount, note, by_user, by_name, client_ref)
  values (p_customer, p_kind, p_amount, left(btrim(coalesce(p_note, '')), 200), auth.uid(), coalesce(cafe_private.my_name(), ''), p_ref)
  returning id into v_id;
  perform cafe_private.audit(case when p_kind = 'debt' then 'دَين على عميل' else 'تسديد من عميل' end, v_c.name, p_amount::text);
  return jsonb_build_object('id', v_id);
end $$;

create or replace function cafe.credit_void(p_id bigint, p_reason text)
returns void language plpgsql security definer set search_path to '' as $$
declare v_n text;
begin
  perform cafe_private.require_perm('credit');
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'اكتب سبب الإلغاء.'; end if;
  update cafe.credit_moves m set voided_at = now(), void_reason = left(btrim(p_reason), 200)
  where m.id = p_id and m.voided_at is null returning (select name from cafe.credit_customers where id = m.customer_id) into v_n;
  if v_n is null then raise exception 'الحركة غير موجودة أو ملغاة.'; end if;
  perform cafe_private.audit('إلغاء حركة دَين', v_n, btrim(p_reason));
end $$;

-- ---------- الموردون والمشتريات ----------
create table if not exists cafe.suppliers (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 2 and 80),
  phone text not null default '' check (char_length(phone) <= 30),
  note text not null default '' check (char_length(note) <= 200),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists cafe.supplier_moves (
  id bigint generated always as identity primary key,
  supplier_id bigint not null references cafe.suppliers(id),
  kind text not null check (kind in ('purchase', 'payment')),
  amount bigint not null check (amount between 1 and 1000000000000),
  note text not null default '' check (char_length(note) <= 200),
  invoice_no text not null default '' check (char_length(invoice_no) <= 40),
  expense_id bigint references cafe.expenses(id),
  at timestamptz not null default now(),
  by_user uuid references cafe.profiles(id) on delete set null,
  by_name text not null default '',
  client_ref uuid unique,
  voided_at timestamptz, void_reason text
);
create index if not exists supplier_moves_s_idx on cafe.supplier_moves (supplier_id, at desc);
create index if not exists supplier_moves_exp_idx on cafe.supplier_moves (expense_id);
create index if not exists supplier_moves_by_idx on cafe.supplier_moves (by_user);
alter table cafe.suppliers enable row level security;
alter table cafe.supplier_moves enable row level security;
revoke all on cafe.suppliers, cafe.supplier_moves from anon, authenticated;

create or replace function cafe.suppliers_list()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform cafe_private.require_perm('suppliers');
  return jsonb_build_object('shift_open', exists (select 1 from cafe.shifts where status = 'open'),
    'suppliers', coalesce((select jsonb_agg(x order by x.balance desc, x.name) from (
      select s.id, s.name, s.phone, s.note, s.active,
        coalesce(sum(case when m.kind = 'purchase' then m.amount else -m.amount end) filter (where m.voided_at is null), 0)::bigint as balance,
        coalesce(sum(m.amount) filter (where m.kind = 'purchase' and m.voided_at is null and m.at > now() - interval '30 days'), 0)::bigint as bought_30,
        max(m.at) filter (where m.voided_at is null) as last_at
      from cafe.suppliers s left join cafe.supplier_moves m on m.supplier_id = s.id
      group by s.id) x), '[]'::jsonb));
end $$;

create or replace function cafe.supplier_moves_of(p_supplier bigint)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform cafe_private.require_perm('suppliers');
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'amount', m.amount, 'note', m.note, 'invoice_no', m.invoice_no,
                     'at', m.at, 'by_name', m.by_name, 'expense_id', m.expense_id, 'voided_at', m.voided_at, 'void_reason', m.void_reason) order by m.at desc)
    from (select * from cafe.supplier_moves where supplier_id = p_supplier order by at desc limit 300) m), '[]'::jsonb);
end $$;

create or replace function cafe.supplier_save(p_id bigint, p_s jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_id bigint;
begin
  perform cafe_private.require_perm('suppliers');
  if char_length(btrim(coalesce(p_s ->> 'name', ''))) < 2 then raise exception 'اكتب اسم المورد.'; end if;
  if p_id is null then
    insert into cafe.suppliers (name, phone, note)
    values (btrim(p_s ->> 'name'), btrim(coalesce(p_s ->> 'phone', '')), btrim(coalesce(p_s ->> 'note', ''))) returning id into v_id;
  else
    update cafe.suppliers set name = btrim(p_s ->> 'name'), phone = btrim(coalesce(p_s ->> 'phone', '')),
      note = btrim(coalesce(p_s ->> 'note', '')), active = coalesce((p_s ->> 'active')::boolean, active)
    where id = p_id returning id into v_id;
    if v_id is null then raise exception 'المورد غير موجود.'; end if;
  end if;
  perform cafe_private.audit(case when p_id is null then 'إضافة مورد' else 'تعديل مورد' end, btrim(p_s ->> 'name'), '');
  return jsonb_build_object('id', v_id);
exception when check_violation then raise exception 'بيانات المورد غير صالحة.';
end $$;

-- الدفعة للمورد تُسجَّل مصروفاً «مستلزمات» (من درج الصندوق أو من خارجه)
create or replace function cafe.supplier_move(p_ref uuid, p_supplier bigint, p_kind text, p_amount bigint, p_note text, p_invoice text, p_from_drawer boolean)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_s cafe.suppliers; v_id bigint; v_exp bigint;
begin
  perform cafe_private.require_perm('suppliers');
  if p_ref is null then raise exception 'طلب غير صالح.'; end if;
  select id into v_id from cafe.supplier_moves where client_ref = p_ref;
  if v_id is not null then return jsonb_build_object('id', v_id, 'repeated', true); end if;
  select * into v_s from cafe.suppliers where id = p_supplier;
  if v_s.id is null then raise exception 'المورد غير موجود.'; end if;
  if p_kind not in ('purchase', 'payment') then raise exception 'نوع الحركة غير صالح.'; end if;
  if p_amount is null or p_amount < 1 or p_amount > 1000000000000 then raise exception 'اكتب المبلغ.'; end if;
  if p_kind = 'payment' then
    v_exp := cafe.add_expense('supplies', p_amount,
      left('دفعة للمورد ' || v_s.name || coalesce(nullif(' · ' || btrim(coalesce(p_note, '')), ' · '), ''), 200), coalesce(p_from_drawer, false), null);
  end if;
  insert into cafe.supplier_moves (supplier_id, kind, amount, note, invoice_no, expense_id, by_user, by_name, client_ref)
  values (p_supplier, p_kind, p_amount, left(btrim(coalesce(p_note, '')), 200), left(btrim(coalesce(p_invoice, '')), 40), v_exp, auth.uid(), coalesce(cafe_private.my_name(), ''), p_ref)
  returning id into v_id;
  perform cafe_private.audit(case when p_kind = 'purchase' then 'فاتورة شراء' else 'دفعة لمورد' end, v_s.name, p_amount::text);
  return jsonb_build_object('id', v_id);
end $$;

create or replace function cafe.supplier_void(p_id bigint, p_reason text)
returns void language plpgsql security definer set search_path to '' as $$
declare v_m cafe.supplier_moves;
begin
  perform cafe_private.require_perm('suppliers');
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'اكتب سبب الإلغاء.'; end if;
  update cafe.supplier_moves set voided_at = now(), void_reason = left(btrim(p_reason), 200)
  where id = p_id and voided_at is null returning * into v_m;
  if v_m.id is null then raise exception 'الحركة غير موجودة أو ملغاة.'; end if;
  if v_m.expense_id is not null then
    perform cafe_private.apply_expense_change(v_m.expense_id, '{"void": true}'::jsonb, 'إلغاء دفعة مورد: ' || btrim(p_reason));
  end if;
  perform cafe_private.audit('إلغاء حركة مورد', (select name from cafe.suppliers where id = v_m.supplier_id), btrim(p_reason));
end $$;

revoke execute on function cafe_private.my_name(), cafe.credit_list(), cafe.credit_moves_of(bigint), cafe.credit_save_customer(bigint, jsonb),
  cafe.credit_move(uuid, bigint, text, bigint, text), cafe.credit_void(bigint, text),
  cafe.suppliers_list(), cafe.supplier_moves_of(bigint), cafe.supplier_save(bigint, jsonb),
  cafe.supplier_move(uuid, bigint, text, bigint, text, text, boolean), cafe.supplier_void(bigint, text) from public, anon;
grant execute on function cafe.credit_list(), cafe.credit_moves_of(bigint), cafe.credit_save_customer(bigint, jsonb),
  cafe.credit_move(uuid, bigint, text, bigint, text), cafe.credit_void(bigint, text),
  cafe.suppliers_list(), cafe.supplier_moves_of(bigint), cafe.supplier_save(bigint, jsonb),
  cafe.supplier_move(uuid, bigint, text, bigint, text, text, boolean), cafe.supplier_void(bigint, text) to authenticated;
