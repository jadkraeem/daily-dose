-- =========================================================
-- Daily Dose — dd_0004: مظهر شريط الإعلانات بالمنيو (السرعة، اللون، الإضاءة، التوهّج)
-- جدول جديد صغير: الكل بيقراه (المنيو)، والموظف المسجّل بس بيعدّله.
-- لا حذف لأي شي. آمن إذا تشغّل مرتين.
-- =========================================================
create table if not exists public.menu_style (
  restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
  tape_speed  int  not null default 4         check (tape_speed between 1 and 10),
  tape_color  text not null default '#064e3b' check (tape_color ~ '^#[0-9a-fA-F]{6}$'),
  tape_bright int  not null default 0         check (tape_bright between -30 and 30),
  tape_glow   int  not null default 0         check (tape_glow between 0 and 100),
  updated_at  timestamptz not null default now()
);

alter table public.menu_style enable row level security;
revoke all on public.menu_style from anon, authenticated;
grant select on public.menu_style to anon, authenticated;
grant insert, update on public.menu_style to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'menu_style' and policyname = 'menu_read') then
    create policy menu_read on public.menu_style for select to anon, authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'menu_style' and policyname = 'staff_insert') then
    create policy staff_insert on public.menu_style for insert to authenticated
      with check (restaurant_id = (select private.dd_staff_restaurant()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'menu_style' and policyname = 'staff_update') then
    create policy staff_update on public.menu_style for update to authenticated
      using (restaurant_id = (select private.dd_staff_restaurant()))
      with check (restaurant_id = (select private.dd_staff_restaurant()));
  end if;
  -- تحديث لحظي للمنيو
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'menu_style') then
    alter publication supabase_realtime add table public.menu_style;
  end if;
end $$;

insert into public.menu_style (restaurant_id) values ('eb399736-4a86-4109-86c5-798720f6d242')
on conflict (restaurant_id) do nothing;

-- تحقق: لازم يطلع سطر واحد بالقيم الافتراضية
select tape_speed, tape_color, tape_bright, tape_glow from public.menu_style;
