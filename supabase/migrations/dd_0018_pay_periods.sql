-- dd_0018: رواتب يومية / أسبوعية / شهرية، وتسجيل قبض الموظف من الكاشير
-- «الفترة» هي اليوم، أو الأسبوع (بيبدأ السبت)، أو الشهر. السيرفر ما بيقبل قبض أكتر من الباقي لهالفترة.
begin;

alter table cafe.employees add column if not exists pay_period text not null default 'monthly'
  check (pay_period in ('daily', 'weekly', 'monthly'));
grant insert (pay_period), update (pay_period) on cafe.employees to authenticated;
alter table cafe.salary_payments add column if not exists period_start date;

create or replace function cafe_private.today() returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce((select timezone from cafe.settings where id = 1), 'Asia/Damascus'))::date
$$;

create or replace function cafe_private.period_start(p_period text, p_date date) returns date
language sql immutable set search_path = '' as $$
  select case p_period
    when 'daily' then p_date
    when 'weekly' then p_date - ((extract(dow from p_date)::int + 1) % 7)   -- الأسبوع بيبدأ السبت
    else date_trunc('month', p_date)::date end
$$;

create or replace function cafe_private.pay_state(p_emp cafe.employees, p_date date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with s as (select cafe_private.period_start(p_emp.pay_period, p_date) as start),
  x as (
    select coalesce(sum(amount) filter (where kind in ('salary', 'advance')), 0) as paid,
           coalesce(sum(amount) filter (where kind = 'bonus'), 0) as bonus,
           coalesce(sum(amount) filter (where kind = 'deduction'), 0) as deduction
      from cafe.salary_payments p, s
     where p.employee_id = p_emp.id and p.voided_at is null
       and cafe_private.period_start(p_emp.pay_period, coalesce(p.period_start, (p.month || '-01')::date)) = s.start)
  select jsonb_build_object('id', p_emp.id, 'name', p_emp.name, 'job', p_emp.job, 'pay_period', p_emp.pay_period, 'pay_day', p_emp.pay_day,
    'salary', p_emp.salary, 'period_start', s.start, 'paid', x.paid, 'left', greatest(p_emp.salary + x.bonus - x.deduction - x.paid, 0))
  from s, x
$$;

-- قائمة القبض: للكاشير وصاحب المحل (الاسم والأجر والباقي للفترة الحالية بس، بلا أي بيانات تانية)
create or replace function cafe.pay_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform cafe_private.require_till();
  return coalesce((select jsonb_agg(cafe_private.pay_state(e, cafe_private.today()) order by e.name)
                     from cafe.employees e where e.active and e.deleted_at is null), '[]');
end $$;

create or replace function cafe.pay_employee(p_employee_id bigint, p_kind text, p_amount bigint, p_from_drawer boolean default false, p_note text default null, p_date date default null)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare emp cafe.employees; v_manager boolean := cafe_private.is_manager(); v_date date; v_state jsonb; v_kind text; v_period text;
        v_shift bigint; v_expense bigint; v_id bigint; v_label text;
begin
  perform cafe_private.require_till();
  select * into emp from cafe.employees where id = p_employee_id for update;
  if not found or emp.deleted_at is not null then raise exception 'الموظف غير موجود.'; end if;
  if not emp.active then raise exception 'الموظف متوقف.'; end if;
  v_kind := case p_kind when 'salary' then 'راتب' when 'advance' then 'سلفة' when 'bonus' then 'مكافأة' when 'deduction' then 'خصم' end;
  if v_kind is null then raise exception 'نوع الدفعة غير صالح.'; end if;
  if not v_manager and p_kind not in ('salary', 'advance') then raise exception 'المكافأة والخصم لصاحب المحل فقط.' using errcode = '42501'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 10000000000 then raise exception 'المبلغ غير صالح.'; end if;
  if char_length(p_note) > 200 then raise exception 'الملاحظة طويلة جداً.'; end if;
  v_date := case when v_manager then coalesce(p_date, cafe_private.today()) else cafe_private.today() end;   -- الكاشير: الفترة الحالية بس
  if v_date > cafe_private.today() + 31 or v_date < cafe_private.today() - 400 then raise exception 'التاريخ غير صالح.'; end if;
  v_state := cafe_private.pay_state(emp, v_date);
  if p_kind in ('salary', 'advance') and p_amount > (v_state->>'left')::bigint then
    raise exception 'المبلغ أكبر من الباقي لهالفترة (%).', v_state->>'left';
  end if;
  v_period := case emp.pay_period when 'daily' then 'يوم ' || (v_state->>'period_start') when 'weekly' then 'أسبوع ' || (v_state->>'period_start')
              else 'شهر ' || to_char(v_date, 'YYYY-MM') end;
  v_label := format('%s %s — %s', v_kind, emp.name, v_period);
  if p_kind <> 'deduction' then
    if coalesce(p_from_drawer, false) then v_shift := cafe_private.drawer_spend(p_amount); end if;
    insert into cafe.expenses (category, amount, description, from_drawer, shift_id, created_by)
    values ('salaries', p_amount, left(concat_ws(' · ', v_label, nullif(btrim(p_note), '')), 200), coalesce(p_from_drawer, false), v_shift, auth.uid())
    returning id into v_expense;
  end if;
  insert into cafe.salary_payments (employee_id, month, period_start, kind, amount, from_drawer, expense_id, note, paid_by)
  values (emp.id, to_char(v_date, 'YYYY-MM'), (v_state->>'period_start')::date, p_kind, p_amount,
          coalesce(p_from_drawer, false) and v_expense is not null, v_expense, nullif(btrim(p_note), ''), auth.uid())
  returning id into v_id;
  perform cafe_private.audit('تسجيل ' || v_kind, emp.name, format('%s · %s', p_amount, v_period));
  return cafe_private.pay_state(emp, v_date) || jsonb_build_object('payment_id', v_id);
end $$;

revoke all on function cafe_private.today(), cafe_private.period_start(text, date), cafe_private.pay_state(cafe.employees, date) from public, anon, authenticated;
revoke all on function cafe.pay_list(), cafe.pay_employee(bigint, text, bigint, boolean, text, date) from public, anon;
grant execute on function cafe.pay_list(), cafe.pay_employee(bigint, text, bigint, boolean, text, date) to authenticated;

notify pgrst, 'reload schema';
commit;
