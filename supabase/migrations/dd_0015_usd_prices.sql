-- dd_0015: أسعار بالدولار وسعر الصرف (لصاحب المحل فقط)
-- سعر البيع بيضل بالليرة بجدول الأصناف، فالمنيو والكاشير والفواتير ما بيتغيّر عليهم شي.
-- الدولار وسعر الصرف بجداول منفصلة ما بيقراها غير صاحب المحل. التقريب دايمًا لأقرب ٥ لفوق.
begin;

create table if not exists cafe.fx_settings (
  id          int primary key default 1 check (id = 1),
  usd_rate    numeric(14,4) check (usd_rate > 0 and usd_rate <= 100000000),
  updated_at  timestamptz not null default now()
);
insert into cafe.fx_settings (id) values (1) on conflict (id) do nothing;

create table if not exists cafe.item_usd (
  item_id     bigint primary key references cafe.menu_items(id) on delete cascade,
  usd         numeric(10,2) not null check (usd > 0 and usd <= 100000),
  updated_at  timestamptz not null default now()
);

alter table cafe.fx_settings enable row level security;
alter table cafe.item_usd enable row level security;
revoke all on cafe.fx_settings, cafe.item_usd from public, anon, authenticated;
grant select on cafe.fx_settings, cafe.item_usd to authenticated;   -- والكتابة عبر الدوال فقط
drop policy if exists owner_read on cafe.fx_settings;
drop policy if exists owner_read on cafe.item_usd;
create policy owner_read on cafe.fx_settings for select to authenticated using ((select cafe_private.is_manager()));
create policy owner_read on cafe.item_usd    for select to authenticated using ((select cafe_private.is_manager()));

create or replace function cafe_private.syp_price(p_usd numeric, p_rate numeric) returns bigint
language sql immutable set search_path = '' as $$ select (ceil(p_usd * p_rate / 5) * 5)::bigint $$;

-- سعر الصنف المربوط بالدولار ما بيتعدّل باليد: الليرة دايمًا محسوبة من الدولار
create or replace function cafe_private.guard_usd_price() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  select cafe_private.syp_price(u.usd, f.usd_rate) into v
    from cafe.item_usd u cross join cafe.fx_settings f where u.item_id = new.id and f.id = 1 and f.usd_rate is not null;
  if v is not null and new.price <> v then
    raise exception 'سعر هالصنف بيحدده صاحب المحل.' using errcode = '42501';
  end if;
  return new;
end $$;
create or replace trigger menu_items_guard_usd before update of price on cafe.menu_items
  for each row when (old.price is distinct from new.price) execute function cafe_private.guard_usd_price();

-- وقت تغيير سعر الصرف بتتغيّر كل الأسعار: سطر واحد بالسجل وإشعار واحد للمنيو، مو واحد لكل صنف
create or replace trigger a_audit after insert or update or delete on cafe.menu_items for each row
  when (coalesce(current_setting('cafe.fx', true), '') <> '1') execute function cafe_private.audit_row();
create or replace trigger z_notify_upd after update on cafe.menu_items for each row when (
     coalesce(current_setting('cafe.fx', true), '') <> '1' and (
     old.sold_out is distinct from new.sold_out or old.price is distinct from new.price or old.name is distinct from new.name
  or old.name_en is distinct from new.name_en or old.category_id is distinct from new.category_id or old.sort is distinct from new.sort))
  execute function cafe_private.notify_menu();

create or replace function cafe.set_usd_rate(p_rate numeric) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare v_old numeric; v_count int;
begin
  if not cafe_private.is_manager() then raise exception 'سعر الصرف لصاحب المحل فقط.' using errcode = '42501'; end if;
  if p_rate is null or p_rate <= 0 or p_rate > 100000000 then raise exception 'سعر الصرف غير صالح.'; end if;
  select usd_rate into v_old from cafe.fx_settings where id = 1 for update;
  if exists (select 1 from cafe.item_usd where cafe_private.syp_price(usd, p_rate) > 100000000) then
    raise exception 'سعر الصرف كبير: في أصناف بيطلع سعرها غير معقول.';
  end if;
  update cafe.fx_settings set usd_rate = p_rate, updated_at = now() where id = 1;
  perform set_config('cafe.fx', '1', true);
  update cafe.menu_items m set price = cafe_private.syp_price(u.usd, p_rate)
    from cafe.item_usd u where u.item_id = m.id and m.price <> cafe_private.syp_price(u.usd, p_rate);
  get diagnostics v_count = row_count;
  perform set_config('cafe.fx', '', true);
  perform cafe_private.audit('تغيير سعر الصرف', format('%s ← %s', coalesce(trim_scale(v_old)::text, '—'), trim_scale(p_rate)::text), format('تغيّر سعر %s صنف', v_count));
  begin
    perform realtime.send(jsonb_build_object('table', 'menu_items'), 'changed', 'menu-updates', false);
  exception when others then null;
  end;
  return v_count;
end $$;

-- p_usd فاضي = فك ربط الصنف بالدولار (بيضل سعره بالليرة متل ما هو)
create or replace function cafe.set_item_usd(p_item bigint, p_usd numeric) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare v_rate numeric; v_name text; v_price bigint; v_new bigint;
begin
  if not cafe_private.is_manager() then raise exception 'هذه العملية لصاحب المحل فقط.' using errcode = '42501'; end if;
  select usd_rate into v_rate from cafe.fx_settings where id = 1 for share;
  select name, price into v_name, v_price from cafe.menu_items where id = p_item for update;
  if not found then raise exception 'الصنف غير موجود.'; end if;
  if p_usd is null then
    delete from cafe.item_usd where item_id = p_item;
    if found then perform cafe_private.audit('إلغاء السعر بالدولار', v_name); end if;
    return v_price;
  end if;
  if v_rate is null then raise exception 'حدد سعر الصرف أولاً.'; end if;
  if p_usd < 0.01 or p_usd > 100000 then raise exception 'السعر بالدولار غير صالح.'; end if;
  v_new := cafe_private.syp_price(round(p_usd, 2), v_rate);
  if v_new > 100000000 then raise exception 'السعر بالليرة طالع غير معقول.'; end if;
  insert into cafe.item_usd (item_id, usd) values (p_item, round(p_usd, 2))
    on conflict (item_id) do update set usd = excluded.usd, updated_at = now();
  update cafe.menu_items set price = v_new where id = p_item;
  perform cafe_private.audit('سعر بالدولار', v_name, format('%s $', round(p_usd, 2)));
  return v_new;
end $$;

revoke all on function cafe_private.syp_price(numeric, numeric), cafe_private.guard_usd_price() from public, anon, authenticated;
revoke all on function cafe.set_usd_rate(numeric), cafe.set_item_usd(bigint, numeric) from public, anon;
grant execute on function cafe.set_usd_rate(numeric), cafe.set_item_usd(bigint, numeric) to authenticated;

notify pgrst, 'reload schema';
commit;
