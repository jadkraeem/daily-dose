-- dd_0047: إشعارات تطبيق أندرويد «ديلي دوز» دون Google (الاتصال الدائم بخادمنا).
-- خدمة Firebase غير متاحة في سوريا، فالتطبيق يبقى متصلاً بقناة سرية خاصة بالجهاز (Supabase Realtime)،
-- ودالة notify-waiters ترسل إليها مباشرة. وما يصل والجوال بلا إنترنت يُحفظ في صندوق يوماً، ويسحبه التطبيق عند عودة الاتصال.
-- الجهاز في cafe.push_subscriptions نفسه: endpoint = 'rt:' || سرّ عشوائي يولّده التطبيق، والقناة = 'ddl-' || السر.

create table if not exists cafe_private.push_inbox (
  id bigserial primary key,
  sub_id bigint not null references cafe.push_subscriptions(id) on delete cascade,
  msg jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists push_inbox_sub_idx on cafe_private.push_inbox (sub_id, id);
revoke all on cafe_private.push_inbox from public, anon, authenticated;

-- تسجيل الجهاز (موظف الصالة الداخل): مثل save_push لكن بسرّ القناة
create or replace function cafe.save_push_live(p_secret text)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not cafe_private.is_floor() then raise exception 'غير مصرّح.' using errcode = '42501'; end if;
  if coalesce(p_secret, '') !~ '^[A-Za-z0-9_-]{40,64}$' then raise exception 'رمز الجهاز غير صالح.'; end if;
  insert into cafe.push_subscriptions (user_id, endpoint, p256dh, auth) values (auth.uid(), 'rt:' || p_secret, '', '')
  on conflict (endpoint) do update set user_id = auth.uid(), created_at = now();
  delete from cafe.push_subscriptions where user_id = auth.uid()
    and id not in (select id from cafe.push_subscriptions where user_id = auth.uid() order by created_at desc, id desc limit 5);
end $$;
revoke all on function cafe.save_push_live(text) from public, anon;
grant execute on function cafe.save_push_live(text) to authenticated;

-- الإرسال (من دالة notify-waiters فقط، بمفتاح الخدمة): صندوق + بثّ فوري على قناة كل جهاز
create or replace function cafe.push_live(p_ids bigint[], p_msg jsonb)
returns int language plpgsql security definer set search_path to '' as $$
declare d record; v_iid bigint; n int := 0;
begin
  delete from cafe_private.push_inbox where created_at < now() - interval '1 day';
  for d in select id, substr(endpoint, 4) as secret from cafe.push_subscriptions where id = any(p_ids) and endpoint like 'rt:%' loop
    insert into cafe_private.push_inbox (sub_id, msg) values (d.id, p_msg) returning id into v_iid;
    perform realtime.send(p_msg || jsonb_build_object('iid', v_iid), 'push', 'ddl-' || d.secret, false);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function cafe.push_live(bigint[], jsonb) from public, anon, authenticated;
grant execute on function cafe.push_live(bigint[], jsonb) to service_role;

-- ما فات الجهاز (يستدعيه التطبيق عند عودة الاتصال). السرّ نفسه هو الإثبات.
create or replace function cafe.push_inbox_fetch(p_secret text, p_after bigint default 0)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_sub bigint;
begin
  if coalesce(p_secret, '') !~ '^[A-Za-z0-9_-]{40,64}$' then return '[]'::jsonb; end if;
  select id into v_sub from cafe.push_subscriptions where endpoint = 'rt:' || p_secret;
  if v_sub is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(i.msg || jsonb_build_object('iid', i.id) order by i.id)
    from (select id, msg from cafe_private.push_inbox
          where sub_id = v_sub and id > coalesce(p_after, 0) and created_at > now() - interval '1 day'
          order by id limit 50) i), '[]'::jsonb);
end $$;
revoke all on function cafe.push_inbox_fetch(text, bigint) from public;
grant execute on function cafe.push_inbox_fetch(text, bigint) to anon, authenticated;
