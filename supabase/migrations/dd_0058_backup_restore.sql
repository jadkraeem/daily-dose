-- استرجاع النسخة الاحتياطية (لصاحب المحل فقط).
-- ما ليس في الملف يُحذف، والموجود يُحدَّث، والناقص يُضاف، في عملية واحدة: إما كلها أو لا شيء.
-- قبل كل استرجاع تُحفظ نسخة كاملة من الوضع الحالي على الخادم (آخر 3 نسخ) للتراجع.
-- لا يمسّ: الحسابات والصلاحيات، سجل الطباعة، سجل المراقبة.

create table if not exists cafe_private.restore_points (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  by_name text not null default '',
  counts jsonb not null,
  data jsonb not null
);
alter table cafe_private.restore_points enable row level security;
revoke all on cafe_private.restore_points from anon, authenticated;

-- الجداول المشمولة: الأصل قبل الفرع. جدول جديد يحتاج نسخاً يُضاف هنا وفي backup_export معاً
create or replace function cafe_private.restore_tables() returns text[] language sql immutable set search_path to '' as $$
  select array['settings', 'categories', 'menu_items', 'item_usd', 'fx_settings', 'offers', 'events', 'menu_style', 'cafe_tables', 'reserve_cfg',
    'loyalty_settings', 'loyalty_wheel', 'loyalty_cards', 'loyalty_events', 'shifts', 'orders', 'order_items',
    'cancel_requests', 'edit_requests', 'service_calls', 'expenses', 'expense_requests', 'employees', 'salary_payments',
    'ingredients', 'ingredient_mix', 'recipe_lines', 'ingredient_movements', 'stock_movements',
    'preorders', 'drawer_moves', 'table_reservations', 'credit_customers', 'credit_moves', 'suppliers', 'supplier_moves'] $$;

create or replace function cafe_private.restore_rel(p_table text) returns regclass language sql stable set search_path to '' as $$
  select (case when p_table = 'reserve_cfg' then 'cafe_private.' else 'cafe.' end || quote_ident(p_table))::regclass $$;

create or replace function cafe_private.restore_run(p_tables jsonb, p_label text)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
  v_list text[] := cafe_private.restore_tables(); t text; v_rel regclass; v_rows jsonb; v_pk text[]; v_cols text[]; v_exprs text[];
  v_now jsonb := '{}'; v_old jsonb := '{}'; v_new jsonb := '{}'; v jsonb; v_seq text; v_max bigint; v_msg text;
begin
  if jsonb_typeof(p_tables) is distinct from 'object' then raise exception 'ملف النسخة غير سليم.'; end if;
  foreach t in array v_list loop
    if jsonb_typeof(p_tables -> t) is distinct from 'array' then
      raise exception 'هذه النسخة قديمة ولا تشمل كل البيانات، فلا يمكن استرجاعها تلقائياً. تواصل مع فريق برايم فيو.';
    end if;
  end loop;

  -- إيقاف المشغّلات يقفل الجداول أيضاً: لا كتابة من أي جهاز حتى تنتهي العملية، ولا خصم مواد أو إشعارات مكررة
  foreach t in array v_list loop execute format('alter table %s disable trigger user', cafe_private.restore_rel(t)); end loop;

  foreach t in array v_list loop
    execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from %s t', cafe_private.restore_rel(t)) into v;
    v_now := v_now || jsonb_build_object(t, v);
    v_old := v_old || jsonb_build_object(t, jsonb_array_length(v));
  end loop;

  -- 1) حذف ما ليس في النسخة (الفرع قبل الأصل)
  for i in reverse array_length(v_list, 1) .. 1 loop
    t := v_list[i]; v_rel := cafe_private.restore_rel(t);
    select array_agg(a.attname::text) into v_pk from pg_catalog.pg_index x
      join pg_catalog.pg_attribute a on a.attrelid = x.indrelid and a.attnum = any (x.indkey) where x.indrelid = v_rel and x.indisprimary;
    execute format('delete from %1$s t where not exists (select 1 from jsonb_populate_recordset(null::%1$s, $1) r where %2$s)',
      v_rel, (select string_agg(format('r.%1$I = t.%1$I', c), ' and ') from unnest(v_pk) c)) using p_tables -> t;
  end loop;

  -- 2) تحديث الموجود وإضافة الناقص (الأصل قبل الفرع)
  foreach t in array v_list loop
    v_rows := p_tables -> t; v_rel := cafe_private.restore_rel(t);
    v_new := v_new || jsonb_build_object(t, jsonb_array_length(v_rows));
    continue when jsonb_array_length(v_rows) = 0;
    select array_agg(a.attname::text) into v_pk from pg_catalog.pg_index x
      join pg_catalog.pg_attribute a on a.attrelid = x.indrelid and a.attnum = any (x.indkey) where x.indrelid = v_rel and x.indisprimary;
    -- الأعمدة الموجودة في الملف فقط؛ عمود أُضيف بعد النسخة يأخذ قيمته الافتراضية
    select array_agg(a.attname::text order by a.attnum),
           array_agg(coalesce((select format('(select u.id from %s u where u.id = r.%I)', k.confrelid::regclass, a.attname)   -- حساب حُذف بعد النسخة
               from pg_catalog.pg_constraint k where k.conrelid = v_rel and k.contype = 'f' and k.conkey = array[a.attnum]
                and k.confrelid in ('auth.users'::regclass, 'cafe.profiles'::regclass) limit 1), format('r.%I', a.attname)) order by a.attnum)
      into v_cols, v_exprs
      from pg_catalog.pg_attribute a
     where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and v_rows -> 0 ? a.attname::text;
    -- رقم لم يصدره الخادم أصلاً = ملف معدّل باليد
    v_seq := case when 'id' = any (v_pk) then pg_get_serial_sequence(v_rel::text, 'id') end;
    if v_seq is not null then
      execute format('select max(r.id) from jsonb_populate_recordset(null::%s, $1) r', v_rel) into v_max using v_rows;
      if v_max > coalesce(pg_catalog.pg_sequence_last_value(v_seq::regclass), 0) then raise exception 'ملف النسخة غير سليم.'; end if;
    end if;
    execute format('insert into %1$s as t (%2$s) overriding system value select %3$s from jsonb_populate_recordset(null::%1$s, $1) r on conflict (%4$s) do update set %5$s',
      v_rel, (select string_agg(quote_ident(c), ', ' order by n) from unnest(v_cols) with ordinality x(c, n)), array_to_string(v_exprs, ', '),
      (select string_agg(quote_ident(c), ', ') from unnest(v_pk) c),
      (select string_agg(format('%1$I = excluded.%1$I', c), ', ') from unnest(v_cols) c where c <> all (v_pk))) using v_rows;
  end loop;

  foreach t in array v_list loop execute format('alter table %s enable trigger user', cafe_private.restore_rel(t)); end loop;

  insert into cafe_private.restore_points (by_name, counts, data) values (coalesce(cafe_private.my_name(), ''), v_old, v_now);
  delete from cafe_private.restore_points p where p.id not in (select x.id from cafe_private.restore_points x order by x.id desc limit 3);
  perform cafe_private.audit('استرجاع نسخة', p_label, format('الطلبات %s ← %s، الأصناف %s ← %s',
    v_old ->> 'orders', v_new ->> 'orders', v_old ->> 'menu_items', v_new ->> 'menu_items'));
  begin perform realtime.send('{"table":"menu_items"}'::jsonb, 'changed', 'menu-updates', false); exception when others then null; end;
  return v_new;
exception
  when lock_not_available or deadlock_detected or query_canceled then raise exception 'النظام مشغول الآن، ولم يتغيّر شيء. حاول بعد دقيقة.';
  when integrity_constraint_violation or data_exception or cardinality_violation then
    get stacked diagnostics v_msg = message_text; raise log 'backup_restore: %', v_msg;
    raise exception 'تعذّر استرجاع هذا الملف، ولم يتغيّر شيء من بياناتك. تواصل مع فريق برايم فيو.';
end $function$;

create or replace function cafe.backup_restore(p_data jsonb)
returns jsonb language plpgsql security definer set search_path to '' set statement_timeout to '60s' set lock_timeout to '4s' as $function$
begin
  perform cafe_private.require_manager();
  if p_data ->> 'format' is distinct from 'dailydose-backup' then raise exception 'هذا ليس ملف نسخة احتياطية من هذا النظام.'; end if;
  return cafe_private.restore_run(p_data -> 'tables', 'من ملف بتاريخ ' || coalesce(to_char((p_data ->> 'created_at')::timestamptz at time zone 'Asia/Damascus', 'YYYY-MM-DD HH24:MI'), ''));
end $function$;

create or replace function cafe.backup_points()
returns jsonb language plpgsql stable security definer set search_path to '' as $function$
begin
  perform cafe_private.require_manager();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'at', p.at, 'by_name', p.by_name, 'counts', p.counts) order by p.id desc), '[]'::jsonb)
    from cafe_private.restore_points p);
end $function$;

create or replace function cafe.backup_undo(p_point bigint)
returns jsonb language plpgsql security definer set search_path to '' set statement_timeout to '60s' set lock_timeout to '4s' as $function$
declare v jsonb; v_at timestamptz;
begin
  perform cafe_private.require_manager();
  select p.data, p.at into v, v_at from cafe_private.restore_points p where p.id = p_point;
  if v is null then raise exception 'هذه النسخة لم تعد موجودة.'; end if;
  return cafe_private.restore_run(v, 'تراجع إلى وضع ' || to_char(v_at at time zone 'Asia/Damascus', 'YYYY-MM-DD HH24:MI'));
end $function$;

revoke all on function cafe_private.restore_tables(), cafe_private.restore_rel(text), cafe_private.restore_run(jsonb, text) from public, anon, authenticated;
revoke all on function cafe.backup_restore(jsonb), cafe.backup_points(), cafe.backup_undo(bigint) from public, anon;
grant execute on function cafe.backup_restore(jsonb), cafe.backup_points(), cafe.backup_undo(bigint) to authenticated;
