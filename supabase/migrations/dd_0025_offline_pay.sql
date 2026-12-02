-- dd_0025: التحصيل وقت انقطاع النت
-- الكاشير بيحصّل على الجهاز، والدفعة بترتفع لحالها لما يرجع النت.
-- كل دفعة إلها رقم فريد (pay_ref) فإعادة إرسالها ما بتسجّلها مرتين.
begin;

alter table cafe.orders add column if not exists pay_ref uuid;
create unique index if not exists orders_pay_ref_once on cafe.orders(pay_ref) where pay_ref is not null;

create or replace function cafe.pos_pay_offline(p_ref uuid, p_order_id bigint, p_order_ref uuid, p_method text, p_received bigint, p_paid_at timestamptz)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare o cafe.orders; v_at timestamptz; v_shift bigint; v_recv bigint; v_short bigint := 0;
begin
  perform cafe_private.require_till();
  if p_ref is null then raise exception 'رقم الدفعة من الجهاز ناقص.'; end if;
  perform pg_advisory_xact_lock(hashtext('cafe.pos_pay:' || p_ref::text));

  select * into o from cafe.orders where pay_ref = p_ref;
  if found then   -- وصلت من قبل
    return jsonb_build_object('order_id', o.id, 'total', o.total, 'received', o.amount_received, 'change', o.change_due,
      'method', o.payment_method, 'duplicate', true);
  end if;

  if p_order_id is not null then select * into o from cafe.orders where id = p_order_id for update;
  else select * into o from cafe.orders where client_ref = p_order_ref for update; end if;
  if not found then raise exception 'الطلب لسا ما ارتفع أو مو موجود.'; end if;
  if o.merged_into is not null then raise exception 'الطلب انضم للطلب #% — حصّله من هناك.', o.merged_into; end if;
  if o.status = 'cancelled' then raise exception 'الطلب #% انحذف قبل ما يرتفع التحصيل.', o.id; end if;
  if o.paid_at is not null then raise exception 'الطلب #% مدفوع من قبل.', o.id; end if;
  if p_method is null or p_method not in ('cash', 'card') then raise exception 'طريقة الدفع غير صالحة.'; end if;
  if p_received is not null and (p_received < 0 or p_received > 1000000000000) then raise exception 'المبلغ غير صالح.'; end if;

  -- وقت الدفع الحقيقي بشرط يكون منطقي (آخر ٧ أيام)
  v_at := case when p_paid_at between now() - interval '7 days' and now() + interval '5 minutes' then least(p_paid_at, now()) else now() end;

  -- الوردية اللي كانت مفتوحة وقت الدفع، وإذا تسكّرت: المفتوحة هلق
  select id into v_shift from cafe.shifts where status = 'open' and opened_at <= v_at order by opened_at desc limit 1;
  if v_shift is null then select id into v_shift from cafe.shifts where status = 'open' order by opened_at desc limit 1; end if;
  if v_shift is null then raise exception 'لا توجد وردية مفتوحة. افتح وردية لترتفع الدفعات الناطرة.'; end if;

  if p_method = 'cash' then
    v_recv := coalesce(p_received, o.total);
    if v_recv < o.total then v_short := o.total - v_recv; v_recv := o.total; end if;   -- المبلغ تغيّر على السيرفر: منسجّل الفرق
  else v_recv := o.total; end if;

  update cafe.orders set paid_at = v_at, payment_method = p_method, amount_received = v_recv, change_due = v_recv - o.total,
    paid_by = auth.uid(), shift_id = v_shift, pay_ref = p_ref where id = o.id;
  perform cafe_private.audit('تحصيل بدون نت', format('طلب #%s (%s)', o.id, o.total),
    concat_ws(' · ', case when p_method = 'cash' then 'نقدي' else 'بطاقة' end,
      'وقت الدفع ' || to_char(v_at at time zone 'Asia/Damascus', 'YYYY-MM-DD HH24:MI'),
      case when v_short > 0 then format('المبلغ على الجهاز كان أقل بـ %s', v_short) end));
  return jsonb_build_object('order_id', o.id, 'total', o.total, 'received', v_recv, 'change', v_recv - o.total, 'method', p_method, 'short', v_short);
end $$;

revoke all on function cafe.pos_pay_offline(uuid, bigint, uuid, text, bigint, timestamptz) from public, anon;
grant execute on function cafe.pos_pay_offline(uuid, bigint, uuid, text, bigint, timestamptz) to authenticated;

notify pgrst, 'reload schema';
commit;
