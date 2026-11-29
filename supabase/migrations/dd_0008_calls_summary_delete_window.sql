-- =============================================================
-- Daily Dose — dd_0008: نداء الكرسون/الفحم، ملخّص الواتساب (اختياري)، ومهلة ١٥ دقيقة للحذف
-- =============================================================

-- ---------- نداءات الزبون من الطاولة ----------
create table cafe.service_calls (
  id            bigint generated always as identity primary key,
  table_number  int not null,
  kind          text not null check (kind in ('waiter', 'charcoal')),
  created_at    timestamptz not null default now(),
  done_at       timestamptz,
  done_by       uuid references auth.users(id) on delete set null
);
create index service_calls_open_idx on cafe.service_calls(created_at desc) where done_at is null;
create index service_calls_done_by_idx on cafe.service_calls(done_by);
alter table cafe.service_calls enable row level security;
revoke all on cafe.service_calls from public, anon, authenticated;
grant all on cafe.service_calls to service_role;
grant select on cafe.service_calls to authenticated;
create policy staff_read on cafe.service_calls for select to authenticated using ((select cafe_private.is_staff()));

create function cafe.call_service(p_table int, p_kind text) returns text
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not cafe_private.network_ok() then raise exception 'هالخدمة متاحة من شبكة واي فاي الكافيه.'; end if;
  if p_kind is null or p_kind not in ('waiter', 'charcoal') then raise exception 'طلب غير صالح.'; end if;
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

create function cafe.resolve_call(p_id bigint) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not cafe_private.is_staff() then raise exception 'غير مصرّح.' using errcode = '42501'; end if;
  update cafe.service_calls set done_at = now(), done_by = auth.uid() where id = p_id and done_at is null;
end $$;

revoke all on function cafe.call_service(int, text), cafe.resolve_call(bigint) from public, anon, authenticated;
grant execute on function cafe.call_service(int, text) to anon, authenticated;
grant execute on function cafe.resolve_call(bigint) to authenticated;
alter publication supabase_realtime add table cafe.service_calls;

-- ---------- ملخّص اليوم عالواتساب (اختياري) ----------
alter table cafe.settings
  add column wa_summary boolean not null default false,
  add column owner_whatsapp text check (owner_whatsapp is null or owner_whatsapp ~ '^[0-9]{7,15}$');
grant update (wa_summary, owner_whatsapp) on cafe.settings to authenticated;

-- ---------- الحذف المباشر للكاشير: خلال ١٥ دقيقة فقط ----------
create or replace function cafe.delete_order(p_order_id bigint, p_reason text default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare o cafe.orders; v_reason text := 'حذف خلال ربع ساعة، قبل الجاهزية وقبل الفاتورة';
begin
  perform cafe_private.require_till();
  select * into o from cafe.orders where id = p_order_id for update;
  if not found or o.status = 'cancelled' then raise exception 'الطلب غير موجود أو محذوف من قبل.'; end if;
  if cafe_private.is_manager() then
    v_reason := cafe_private.need_reason(p_reason);
  else
    if o.status in ('ready', 'served') then raise exception 'الطلب صار جاهز: حذفه بدو موافقة صاحب المحل.' using errcode = '42501'; end if;
    if o.paid_at is not null then raise exception 'ممنوع حذف طلب مدفوع.' using errcode = '42501'; end if;
    if o.printed_at is not null then raise exception 'انطبعتله فاتورة: حذفه بدو موافقة صاحب المحل.' using errcode = '42501'; end if;
    if o.created_at < now() - interval '15 minutes' then
      raise exception 'مرّ أكتر من ربع ساعة: حذفه بدو موافقة صاحب المحل مع السبب.' using errcode = '42501';
    end if;
  end if;
  perform cafe_private.cancel_now(p_order_id, v_reason,
    case when cafe_private.is_manager() then (case when o.paid_at is null then 'حذف طلب (غير مدفوع)' else 'حذف طلب (مدفوع)' end) else 'حذف طلب' end, true);
  update cafe.cancel_requests set status = 'approved', decided_by = auth.uid(), decided_at = now() where order_id = p_order_id and status = 'pending';
end $$;
