-- صلاحيات أوسع لكل حسابات الفريق + طلبات أقسام محددة تصل لمن يحضّرها (مثل الأراكيل لمسؤول الأراكيل)
--   user_perms.tabs : أقسام إضافية فتحها صاحب المحل لعامل (مطبخ، كرسون، أراكيل) أو شاشات لأي حساب
--   user_perms.cats : أقسام المنيو التي تصله طلباتها (null = التلقائي حسب دوره)
-- الكاشير وصاحب المحل: لا يتغيّر شيء في عملهما.
alter table cafe_private.user_perms add column if not exists tabs text[] not null default '{}', add column if not exists cats bigint[];

-- ---------- الفحص ----------
create or replace function cafe_private.tab_keys() returns text[] language sql immutable set search_path to '' as $$
  select array['alerts','orders','pos','shifts','print-log','loyalty','menu','inventory','tables','reservations','preorders','credit',
    'offers','events','wifi','expenses','printer','dashboard','kitchen','calls']::text[] $$;

-- الكاشير أو صاحب المحل، أو عامل فُتح له أحد هذه الأقسام. المفتاح الذي يبدأ بنجمة يعني صلاحية إضافية (perms)
create or replace function cafe_private.sec(variadic p_keys text[]) returns boolean language sql stable security definer set search_path to '' as $$
  select cafe_private.is_till() or exists (
    select 1 from cafe_private.user_perms u join cafe.profiles p on p.id = u.user_id and p.active
     where u.user_id = auth.uid() and (u.tabs && p_keys or exists (select 1 from unnest(u.perms) x where '*' || x = any (p_keys)))) $$;

create or replace function cafe_private.require_sec(variadic p_keys text[]) returns void language plpgsql stable security definer set search_path to '' as $$
begin
  if not cafe_private.sec(variadic p_keys) then raise exception 'هذا القسم غير مفتوح لحسابك.' using errcode = '42501'; end if;
end $$;

-- قراءة المنيو والطاولات والإعدادات: كما كانت، ومعها من فُتح له أي قسم
create or replace function cafe_private.sees_shop() returns boolean language sql stable security definer set search_path to '' as $$
  select cafe_private.is_staff() or exists (
    select 1 from cafe_private.user_perms u join cafe.profiles p on p.id = u.user_id and p.active
     where u.user_id = auth.uid() and (cardinality(u.tabs) > 0 or cardinality(u.perms) > 0)) $$;

-- الصلاحيات الإضافية صارت لأي حساب في الفريق
create or replace function cafe_private.can(p_perm text) returns boolean language sql stable security definer set search_path to '' as $$
  select cafe_private.is_manager()
      or (coalesce(cafe_private.role() = 'cashier', false) and exists (select 1 from cafe_private.cashier_perms c where c.id = 1 and p_perm = any (c.perms)))
      or (cafe_private.role() is not null and exists (select 1 from cafe_private.user_perms u where u.user_id = auth.uid() and p_perm = any (u.perms))) $$;

create or replace function cafe.my_perms() returns text[] language sql stable security definer set search_path to '' as $$
  select case when cafe_private.is_manager() then cafe_private.perm_keys()
              when cafe_private.role() is null then '{}'::text[]
              else array(select distinct k from unnest(
                case when cafe_private.role() = 'cashier' then coalesce((select perms from cafe_private.cashier_perms where id = 1), '{}') else '{}'::text[] end
                || coalesce((select perms from cafe_private.user_perms where user_id = auth.uid()), '{}')) k order by 1) end $$;

-- أجهزة تطبيق أندرويد (rt:) بلا مفاتيح متصفح، وكان القيد القديم يرفض تسجيلها
alter table cafe.push_subscriptions drop constraint if exists push_subscriptions_p256dh_check, drop constraint if exists push_subscriptions_auth_check;
alter table cafe.push_subscriptions
  add constraint push_subscriptions_p256dh_check check (endpoint like 'rt:%' or char_length(p256dh) between 20 and 200),
  add constraint push_subscriptions_auth_check check (endpoint like 'rt:%' or char_length(auth) between 8 and 100);

-- الدالة كما هي في القاعدة (لم تكن محفوظة في ملفات المشروع)
create or replace function cafe.set_order_discount(p_order_id bigint, p_pct integer, p_reason text default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare o cafe.orders; v_reason text := btrim(coalesce(p_reason, '')); v_tot jsonb;
begin
  perform cafe_private.require_till();
  if coalesce(p_pct, -1) not between 0 and 90 then raise exception 'نسبة الخصم بين 1 و90.'; end if;
  if p_pct > 0 and char_length(v_reason) not between 3 and 120 then raise exception 'اكتب سبب الخصم (3 أحرف على الأقل).'; end if;
  select * into o from cafe.orders where id = p_order_id for update;
  if not found or o.status = 'cancelled' or o.merged_into is not null then raise exception 'الطلب غير موجود أو محذوف.'; end if;
  if o.paid_at is not null then raise exception 'الطلب مدفوع: عدّل الخصم من «السجل».'; end if;
  update cafe.orders set pay_discount_pct = nullif(p_pct, 0), pay_discount_reason = case when p_pct > 0 then v_reason end,
         pay_discount = case when p_pct > 0 then pay_discount else 0 end
   where id = o.id;
  v_tot := cafe_private.retotal(o.id);
  perform cafe_private.audit(case when p_pct > 0 then 'خصم على الفاتورة' else 'إلغاء خصم الفاتورة' end,
    format('طلب #%s: %s%%', o.id, p_pct), coalesce(nullif(v_reason, ''), '—'));
  begin
    perform realtime.send(jsonb_build_object('id', o.id), 'changed', 'orders', false);
  exception when others then null;
  end;
  return v_tot;
end $$;
revoke all on function cafe.set_order_discount(bigint, integer, text) from public, anon;
grant execute on function cafe.set_order_discount(bigint, integer, text) to authenticated;

-- ---------- الدوال: كل دالة لقسمها ----------
do $do$
declare r record; f record; v text; w text; n int;
begin
  for r in select * from (values
    ('set_menu_order', array['menu']), ('set_category_order', array['menu']),
    ('pos_send_order_base', array['pos','preorders']), ('pos_send_order', array['pos','preorders']), ('pos_create_order', array['pos','preorders']), ('pos_set_customer', array['pos','preorders']),
    ('log_print', array['pos','orders','alerts','shifts','print-log','preorders']), ('mark_printed', array['pos','orders','alerts','preorders']), ('mark_ticket', array['pos','orders','alerts','preorders']),
    ('pay_order', array['orders','pos','preorders']), ('pos_pay_offline', array['orders','pos','preorders']), ('set_order_discount', array['orders','pos']),
    ('editable_order', array['orders','pos']), ('request_order_edit', array['orders']), ('request_cancel', array['orders']), ('delete_order', array['orders']), ('move_table', array['orders']),
    ('ingredients_stock', array['inventory','alerts','*inventory']), ('adjust_stock', array['inventory','*inventory']), ('move_ingredient', array['inventory','*inventory']),
    ('pay_list', array['expenses','*employees']), ('pay_employee', array['expenses','*employees']), ('pay_employee_once', array['expenses','*employees']),
    ('add_expense', array['expenses','*expenses']), ('add_expense_once', array['expenses','*expenses']), ('add_expense_offline', array['expenses','*expenses']), ('request_expense_edit', array['expenses','*expenses']),
    ('staff_card', array['loyalty','*loyalty']), ('loyalty_find', array['loyalty','*loyalty']), ('loyalty_staff_create', array['loyalty','*loyalty']), ('wheel_get', array['loyalty','*loyalty']), ('wheel_spin', array['loyalty','*loyalty']),
    ('set_wifi_lock', array['wifi']), ('set_wifi_message', array['wifi']),
    ('open_shift', array['shifts']), ('close_shift', array['shifts']), ('shift_summary', array['shifts','pos','orders','expenses','preorders','dashboard']),
    ('credit_list', array['credit','*credit']), ('credit_moves_of', array['credit','*credit']), ('credit_save_customer', array['credit','*credit']), ('credit_move', array['credit','*credit']),
    ('preorders_list', array['preorders']), ('preorder_save', array['preorders']), ('preorder_status', array['preorders'])
  ) x(name, keys) loop
    n := 0;
    select string_agg(quote_literal(k), ', ') into w from unnest(r.keys) k;
    for f in select p.oid from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname in ('cafe', 'cafe_private') and p.proname = r.name loop
      v := pg_get_functiondef(f.oid);
      if v ~ 'cafe_private\.require_till\(\)' then
        execute replace(v, 'cafe_private.require_till()', 'cafe_private.require_sec(' || w || ')'); n := n + 1;
      elsif v ~ 'cafe_private\.require_sec\(' then n := n + 1; end if;
    end loop;
    if n = 0 then raise exception 'لم يُعثر على الفحص في %', r.name; end if;
  end loop;

  -- حجوزات الطاولات: فحص الدور مكتوب داخلها
  for f in select p.oid, p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'cafe' and p.proname in ('reservations_list', 'reservation_set_status') loop
    v := pg_get_functiondef(f.oid);
    w := replace(v, $x$coalesce(cafe_private.role() not in ('manager', 'cashier'), true)$x$, $x$not cafe_private.sec('reservations')$x$);
    if w !~ 'cafe_private\.sec\(' then raise exception 'فحص الحجوزات في %', f.proname; end if;
    execute w;
  end loop;
  for r in select * from (values ('quote_order', $x$(cafe_private.is_staff() or cafe_private.sec('pos','orders','preorders'))$x$), ('set_item_available', $x$(cafe_private.is_staff() or cafe_private.sec('menu','inventory'))$x$),
      ('my_network_ip', $x$(cafe_private.is_staff() or cafe_private.sec('wifi','*settings'))$x$)) x(name, chk) loop
    for f in select p.oid from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'cafe' and p.proname = r.name loop
      v := pg_get_functiondef(f.oid);
      continue when v !~ 'cafe_private\.is_staff\(\)' or v ~ 'cafe_private\.sec\(';
      execute replace(v, 'cafe_private.is_staff()', r.chk);
    end loop;
  end loop;

  -- حالة الطلب: العامل يجهّز فقط، إلا من فُتحت له الطلبات أو البيع
  v := pg_get_functiondef('cafe.set_order_status(bigint, cafe.order_status, text)'::regprocedure);
  w := replace(v, $x$if v_role = 'kitchen' and p_status$x$, $x$if not cafe_private.sec('orders','pos') and p_status$x$);
  if w !~ 'cafe_private\.sec\(' then raise exception 'فحص حالة الطلب'; end if;
  execute replace(w, 'حساب المطبخ يمكنه فقط', 'حسابك يمكنه فقط');
end $do$;

create or replace function cafe_private.guard_waiter_orders() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if cafe_private.role()::text in ('waiter', 'shisha') and not cafe_private.sec('kitchen', 'orders', 'pos', 'alerts', 'preorders') then
    raise exception 'هذا الحساب للنداءات فقط.' using errcode = '42501';
  end if;
  return new;
end $$;

-- من فُتحت له شاشة النداءات وليس من الصالة: تصله كل النداءات
create or replace function cafe_private.call_kinds(p_user uuid) returns text[] language sql stable security definer set search_path to '' as $$
  select coalesce(
    (select array_remove(array[case when e.recv_waiter then 'waiter' end, case when e.recv_charcoal then 'charcoal' end], null)
       from cafe.employees e where e.account_id = p.id and e.active and not (p.role::text = 'kitchen' and x.calls)),
    case p.role::text when 'waiter' then array['waiter'] when 'shisha' then array['charcoal']
                      when 'manager' then array['waiter', 'charcoal'] when 'cashier' then array['waiter', 'charcoal']
                      else case when x.calls then array['waiter', 'charcoal'] else array[]::text[] end end)
    || case when p.role::text in ('manager', 'cashier', 'waiter', 'shisha') or x.calls then array['bill'] else array[]::text[] end
  from cafe.profiles p
  cross join lateral (select exists (select 1 from cafe_private.user_perms u where u.user_id = p.id and 'calls' = any (u.tabs)) as calls) x
  where p.id = p_user and p.active $$;

-- ---------- سياسات الجداول ----------
do $do$
declare r record;
begin
  for r in select * from (values
    ('settings'), ('cafe_tables'), ('events'), ('menu_style'), ('offers'), ('categories'), ('menu_items')) x(t) loop
    execute format('alter policy staff_read on cafe.%I using ((select cafe_private.sees_shop()))', r.t);
  end loop;
  for r in select * from (values ('orders'), ('order_items')) x(t) loop
    execute format($x$alter policy staff_read on cafe.%I using ((select cafe_private.is_staff() or cafe_private.sec('kitchen','alerts','orders','pos','shifts','print-log','preorders','dashboard','*orders','*reports')))$x$, r.t);
  end loop;
  for r in select * from (values
    ('edit_requests', $x$'orders','alerts','*orders'$x$), ('cancel_requests', $x$'orders','alerts','*orders'$x$), ('expense_requests', $x$'expenses','alerts','*expenses'$x$),
    ('expenses', $x$'expenses','shifts','dashboard','*expenses','*reports'$x$), ('shifts', $x$'shifts','expenses','dashboard'$x$), ('stock_movements', $x$'inventory','*inventory'$x$),
    ('loyalty_settings', $x$'loyalty','*loyalty'$x$), ('loyalty_events', $x$'loyalty','*loyalty'$x$), ('loyalty_cards', $x$'loyalty','*loyalty'$x$)) x(t, k) loop
    execute format('alter policy till_read on cafe.%I using ((select cafe_private.sec(%s)))', r.t, r.k);
  end loop;
  for r in select * from (values ('cafe_tables','till',$x$'tables'$x$), ('events','till',$x$'events'$x$), ('offers','offers',$x$'offers'$x$), ('categories','till',$x$'menu'$x$)) x(t, p, k) loop
    execute format('alter policy %I on cafe.%I with check ((select cafe_private.sec(%s)))', r.p || '_insert', r.t, r.k);
    execute format('alter policy %I on cafe.%I using ((select cafe_private.sec(%s))) with check ((select cafe_private.sec(%s)))', r.p || '_update', r.t, r.k, r.k);
    execute format('alter policy %I on cafe.%I using ((select cafe_private.sec(%s)))', r.p || '_delete', r.t, r.k);
  end loop;
end $do$;
alter policy till_update on cafe.menu_style using ((select cafe_private.sec('offers','events'))) with check ((select cafe_private.sec('offers','events')));
alter policy till_insert on cafe.menu_items with check ((select cafe_private.sec('menu')));
alter policy till_delete on cafe.menu_items using ((select cafe_private.sec('menu')));
alter policy till_update on cafe.menu_items using ((select cafe_private.sec('menu','inventory'))) with check ((select cafe_private.sec('menu','inventory')));
alter policy till_read on cafe.print_log using ((select cafe_private.sec('print-log')) and ((select cafe_private.is_manager()) or kind <> 'shift' or (snapshot ->> 'status') is distinct from 'open'));

-- من فُتح له المخزون فقط: يعدّل تتبّع الكمية وحد التنبيه، لا الاسم ولا السعر
create or replace function cafe_private.guard_stock_only() returns trigger language plpgsql set search_path to '' as $$
begin
  if current_user = 'authenticated' and not cafe_private.sec('menu')
     and to_jsonb(new) - array['track_stock', 'low_stock_threshold', 'updated_at', 'sold_out'] is distinct from to_jsonb(old) - array['track_stock', 'low_stock_threshold', 'updated_at', 'sold_out'] then
    raise exception 'تعديل الصنف لمن فُتح له قسم «إدارة المنيو».' using errcode = '42501';
  end if;
  return new;
end $$;
create or replace trigger a_stock_only before update on cafe.menu_items for each row execute function cafe_private.guard_stock_only();

-- ---------- طلبات أقسامي (مثل الأراكيل لمسؤول الأراكيل) ----------
create table if not exists cafe_private.part_lines (
  order_item bigint primary key, at timestamptz not null default now(), done_at timestamptz, done_by uuid);
alter table cafe_private.part_lines enable row level security;

create or replace function cafe_private.recv_cats(p_user uuid) returns bigint[] language sql stable security definer set search_path to '' as $$
  select coalesce((select u.cats from cafe_private.user_perms u where u.user_id = p.id),
    case when p.role::text = 'shisha' then array(select c.id from cafe.categories c where c.name ~ '(راكيل|ركيل|رجيل|شيش|معسل)' order by c.id) else array[]::bigint[] end)
  from cafe.profiles p where p.id = p_user and p.active $$;

-- سطور جديدة (أو كمية زادت): تُسجَّل، ويصل إشعار لكل من يستلم قسمها. أي خطأ هنا لا يوقف الطلب أبداً
create or replace function cafe_private.part_push(p_lines jsonb) returns void language plpgsql security definer set search_path to '' as $$
declare r record; v_msg jsonb; v_web boolean := false;
begin
  delete from cafe_private.part_lines where at < now() - interval '2 days';
  insert into cafe_private.part_lines (order_item)
    select i.id from jsonb_to_recordset(p_lines) l(id bigint, qty int) join cafe.order_items i on i.id = l.id join cafe.orders o on o.id = i.order_id
     where o.status <> 'cancelled' and o.created_at > now() - interval '12 hours'
    on conflict (order_item) do update set at = now(), done_at = null, done_by = null;
  if not found then return; end if;
  perform realtime.send('{}'::jsonb, 'changed', 'part-lines', false);   -- إشارة فارغة للشاشات المفتوحة
  for r in
    select p.id as user_id, o.id as order_id, min(i.id) as line, case when o.order_type = 'takeaway' then 'سفري' || coalesce(' · ' || o.customer_name, '') else 'طاولة ' || o.table_number end as place,
           string_agg(l.qty || '× ' || i.item_name || coalesce(' (' || i.note || ')', ''), '، ' order by i.id) as items
      from cafe.profiles p cross join lateral (select cafe_private.recv_cats(p.id) as cats) c
      cross join jsonb_to_recordset(p_lines) l(id bigint, qty int)
      join cafe.order_items i on i.id = l.id join cafe.orders o on o.id = i.order_id left join cafe.menu_items m on m.id = i.item_id
     where p.active and cardinality(c.cats) > 0 and m.category_id = any (c.cats) and p.id is distinct from auth.uid()
       and exists (select 1 from cafe.push_subscriptions s where s.user_id = p.id and s.calls)
       and o.status <> 'cancelled' and o.created_at > now() - interval '12 hours'
     group by p.id, o.id
  loop
    v_msg := jsonb_build_object('title', r.place || ' · طلب جديد', 'body', left(r.items, 300), 'path', '', 'cafe', '', 'tag', 'part-' || r.line, 'id', 'part-' || r.line, 'part', true);
    perform cafe.push_live(array(select id from cafe.push_subscriptions where user_id = r.user_id and calls and endpoint like 'rt:%'), v_msg);
    if exists (select 1 from cafe.push_subscriptions where user_id = r.user_id and calls and endpoint not like 'rt:%') then
      insert into cafe_private.report_queue (user_id, msg) values (r.user_id, v_msg); v_web := true;
    end if;
  end loop;
  if v_web then
    perform net.http_post(url := 'https://zvwhiqjmydyyswwqmcwy.supabase.co/functions/v1/daily-report', body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-report-secret', (select secret from cafe_private.report_secret where id = 1)), timeout_milliseconds := 15000);
  end if;
exception when others then raise log 'part_push: %', sqlerrm;
end $$;

create or replace function cafe_private.part_on_insert() returns trigger language plpgsql security definer set search_path to '' as $$
declare v jsonb;
begin
  select jsonb_agg(jsonb_build_object('id', n.id, 'qty', n.qty)) into v from new_rows n where n.item_id is not null;
  if v is not null then perform cafe_private.part_push(v); end if;
  return null;
end $$;
create or replace function cafe_private.part_on_update() returns trigger language plpgsql security definer set search_path to '' as $$
declare v jsonb;
begin
  select jsonb_agg(jsonb_build_object('id', n.id, 'qty', n.qty - o.qty)) into v from new_rows n join old_rows o on o.id = n.id where n.item_id is not null and n.qty > o.qty;
  if v is not null then perform cafe_private.part_push(v); end if;
  return null;
end $$;
create or replace trigger z_part_insert after insert on cafe.order_items referencing new table as new_rows for each statement execute function cafe_private.part_on_insert();
create or replace trigger z_part_update after update on cafe.order_items referencing new table as new_rows old table as old_rows for each statement execute function cafe_private.part_on_update();

create or replace function cafe.my_part_lines() returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'order_id', o.id, 'order_type', o.order_type, 'table_number', o.table_number, 'customer_name', o.customer_name,
      'name', i.item_name, 'qty', i.qty, 'note', i.note, 'at', l.at) order by l.at, i.id), '[]'::jsonb)
    from cafe_private.part_lines l join cafe.order_items i on i.id = l.order_item join cafe.orders o on o.id = i.order_id join cafe.menu_items m on m.id = i.item_id
   where l.done_at is null and l.at > now() - interval '12 hours' and o.status <> 'cancelled' and o.deleted_at is null
     and (o.status <> 'served' or l.at > now() - interval '45 minutes')
     and m.category_id = any (coalesce(cafe_private.recv_cats(auth.uid()), array[]::bigint[])) $$;

create or replace function cafe.part_lines_done(p_ids bigint[]) returns void language plpgsql security definer set search_path to '' as $$
begin
  if not cafe_private.is_floor() then raise exception 'غير مصرّح.' using errcode = '42501'; end if;
  if p_ids is null or cardinality(p_ids) not between 1 and 60 then raise exception 'القائمة غير صالحة.'; end if;
  update cafe_private.part_lines l set done_at = now(), done_by = auth.uid()
    from cafe.order_items i join cafe.menu_items m on m.id = i.item_id
   where l.order_item = any (p_ids) and l.done_at is null and i.id = l.order_item and m.category_id = any (coalesce(cafe_private.recv_cats(auth.uid()), array[]::bigint[]));
  if found then perform realtime.send('{}'::jsonb, 'changed', 'part-lines', false); end if;
end $$;

-- إشعار الطلب على المتصفح والآيفون: الطابور نفسه للتقرير، لكن لأي عامل فعّال
do $do$
declare v text := pg_get_functiondef('cafe.report_claim(text)'::regprocedure); w text;
begin
  w := replace(v, $x$p.active and p.role = 'manager'$x$, $x$p.active and (p.role = 'manager' or q.msg ? 'part')$x$);
  if w !~ 'q\.msg \?' then raise exception 'report_claim'; end if;
  execute w;
end $do$;

-- ---------- صفحة الصلاحيات ----------
create or replace function cafe.my_access() returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('tabs', to_jsonb(coalesce(u.tabs, '{}')), 'off', to_jsonb(coalesce(u.off, '{}')), 'perms', to_jsonb(cafe.my_perms()),
      'cats', to_jsonb(coalesce(cafe_private.recv_cats(p.id), array[]::bigint[])))
    from cafe.profiles p left join cafe_private.user_perms u on u.user_id = p.id where p.id = auth.uid() and p.active $$;

create or replace function cafe.perms_users() returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform cafe_private.require_manager();
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'role', p.role, 'name', coalesce(nullif(p.full_name, ''), 'موظف'),
                     'perms', to_jsonb(coalesce(u.perms, '{}')), 'off', to_jsonb(coalesce(u.off, '{}')), 'tabs', to_jsonb(coalesce(u.tabs, '{}')),
                     'cats', to_jsonb(coalesce(cafe_private.recv_cats(p.id), array[]::bigint[])))
                   order by array_position(array['cashier','kitchen','waiter','shisha'], p.role::text), p.full_name)
                   from cafe.profiles p left join cafe_private.user_perms u on u.user_id = p.id
                  where p.active and p.role <> 'manager'), '[]'::jsonb);
end $$;

create or replace function cafe.perms_user_put(p_user uuid, p_perms text[], p_off text[], p_tabs text[], p_cats bigint[]) returns void
language plpgsql security definer set search_path to '' as $$
declare v_name text; v_old cafe_private.user_perms; v_new text[]; v_off text[]; v_tabs text[]; v_cats bigint[]; v_was bigint[]; v_names text;
begin
  perform cafe_private.require_manager();
  select coalesce(nullif(full_name, ''), 'موظف') into v_name from cafe.profiles where id = p_user and active and role <> 'manager';
  if not found then raise exception 'الحساب غير موجود أو غير فعّال.'; end if;
  if p_perms is null or cardinality(p_perms) > 20 or not (p_perms <@ cafe_private.perm_keys()) then raise exception 'قائمة الصلاحيات غير صالحة.'; end if;
  if p_tabs is null or cardinality(p_tabs) > 40 or not (p_tabs <@ cafe_private.tab_keys()) then raise exception 'قائمة الأقسام غير صالحة.'; end if;
  if p_off is null or cardinality(p_off) > 40 or exists (select 1 from unnest(p_off) k where k is null or k !~ '^[a-z-]{2,30}$') then raise exception 'قائمة الأقسام غير صالحة.'; end if;
  if p_cats is null or cardinality(p_cats) > 200 then raise exception 'أقسام المنيو غير صالحة.'; end if;
  select * into v_old from cafe_private.user_perms where user_id = p_user;
  v_was := array(select x from unnest(coalesce(cafe_private.recv_cats(p_user), array[]::bigint[])) x order by 1);
  v_new := array(select distinct k from unnest(p_perms) k order by 1);
  v_off := array(select distinct k from unnest(p_off) k order by 1);
  v_tabs := array(select distinct k from unnest(p_tabs) k where k <> all (p_off) order by 1);
  v_cats := array(select c.id from cafe.categories c where c.id = any (p_cats) order by c.id);
  insert into cafe_private.user_perms (user_id, perms, off, tabs, updated_at, updated_by) values (p_user, v_new, v_off, v_tabs, now(), auth.uid())
    on conflict (user_id) do update set perms = excluded.perms, off = excluded.off, tabs = excluded.tabs, updated_at = now(), updated_by = auth.uid();
  -- لم تتغيّر الأقسام التي تصله: يبقى التلقائي تلقائياً
  if v_cats is distinct from v_was then update cafe_private.user_perms set cats = v_cats where user_id = p_user; end if;
  if coalesce(v_old.perms, '{}') is distinct from v_new or coalesce(v_old.off, '{}') is distinct from v_off or coalesce(v_old.tabs, '{}') is distinct from v_tabs
     or v_cats is distinct from v_was then
    select string_agg(name, '، ' order by id) into v_names from cafe.categories where id = any (v_cats);
    perform cafe_private.audit('صلاحيات ' || v_name, concat_ws(' · ', 'إضافية: ' || coalesce(nullif(array_to_string(v_new, '، '), ''), 'لا شيء'),
      'أقسام مفتوحة: ' || coalesce(nullif(array_to_string(v_tabs, '، '), ''), 'لا شيء'), 'أقسام مطفأة: ' || coalesce(nullif(array_to_string(v_off, '، '), ''), 'لا شيء'),
      'طلبات تصله: ' || coalesce(v_names, 'لا شيء')), null);
  end if;
end $$;

-- رمز دخول عامل لديه صلاحيات إضافية لا يغيّره إلا صاحب المحل (حتى لا يدخل الكاشير مكانه)
create or replace function cafe.account_extra(p_account uuid) returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from cafe_private.user_perms u where u.user_id = p_account and (cardinality(u.perms) > 0 or cardinality(array_remove(array_remove(u.tabs, 'calls'), 'kitchen')) > 0)) $$;

revoke all on function cafe_private.tab_keys(), cafe_private.sec(text[]), cafe_private.require_sec(text[]), cafe_private.sees_shop(), cafe_private.guard_stock_only(), cafe_private.recv_cats(uuid),
  cafe_private.part_push(jsonb), cafe_private.part_on_insert(), cafe_private.part_on_update(), cafe.my_part_lines(), cafe.part_lines_done(bigint[]), cafe.my_access(),
  cafe.perms_user_put(uuid, text[], text[], text[], bigint[]), cafe.account_extra(uuid) from public, anon, authenticated;
revoke all on cafe_private.part_lines from public, anon, authenticated;
grant execute on function cafe_private.sec(text[]), cafe_private.sees_shop(), cafe.my_part_lines(), cafe.part_lines_done(bigint[]), cafe.my_access(),
  cafe.perms_user_put(uuid, text[], text[], text[], bigint[]) to authenticated;
grant execute on function cafe.account_extra(uuid) to service_role;
notify pgrst, 'reload schema';
