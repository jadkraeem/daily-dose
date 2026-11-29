-- =============================================================
-- Daily Dose — dd_0007: نقل بيانات الموقع الحالي إلى النظام الجديد
-- قابلة لإعادة التشغيل (بتضيف الجديد وبتحدّث الأسعار والتوفر). ما بتحذف ولا بتعدّل شي بالجداول القديمة.
-- ترتيب الأصناف: نفس ترتيب المنيو المعتمد.
-- =============================================================
create or replace function cafe_private.menu_key(p text) returns text language sql immutable set search_path = '' as $$
  select lower(regexp_replace(replace(coalesce(p, ''), '&', 'و'), '\s+', '', 'g'))
$$;

create or replace function cafe_private.import_old() returns jsonb
language plpgsql volatile security definer set search_path = '' as $fn$
declare r record; v_cat bigint; v_item bigint; v_rank int; v_ar text; v_en text; v_n int := 0;
begin
  -- الأقسام بترتيبها
  for r in select name, row_number() over (order by id::text) as n from public.categories order by id::text loop
    if not exists (select 1 from cafe.categories where name = btrim(r.name)) then
      insert into cafe.categories (name, sort) values (btrim(r.name), r.n);
    end if;
  end loop;

  for r in select p.*, c.name as cat from public.products p join public.categories c on c.id = p.category_id order by p.created_at, p.name loop
    if position('/' in r.name) > 0 then
      v_en := nullif(btrim(split_part(r.name, '/', 1)), '');
      v_ar := coalesce(nullif(btrim(substr(r.name, position('/' in r.name) + 1)), ''), btrim(r.name));
    else v_ar := btrim(r.name); v_en := null; end if;
    select id into v_cat from cafe.categories where name = btrim(r.cat);
    select m.rank into v_rank from (values
    ('قهوةتركية', 1),
    ('turkishcoffee', 1),
    ('ميلو', 2),
    ('milo', 2),
    ('نسكافيهجولدوكافيميت', 3),
    ('nescafegoldوcoffeemate', 3),
    ('نسكافيه3في1', 4),
    ('nescafe3in1', 4),
    ('نسكافيهجولدوحليب', 5),
    ('nescafegoldwithmilk', 5),
    ('اسبريسونسله', 6),
    ('nescafeespresso', 6),
    ('ميكاتو', 7),
    ('macchiato', 7),
    ('أمريكانو', 8),
    ('americano', 8),
    ('اسبريسودبل', 9),
    ('espressodoppio', 9),
    ('اسبريسولونقو', 10),
    ('espressolungo', 10),
    ('اسبريسوسنقل', 11),
    ('espressosingle', 11),
    ('زنجبيلوعسلمعبرتقال', 12),
    ('gingerوhoneywithorange', 12),
    ('زنجبيلوعسل', 13),
    ('gingerوhoney', 13),
    ('شايكرك', 14),
    ('karaktea', 14),
    ('شايأخضر', 15),
    ('greentea', 15),
    ('شايمعقرفة', 16),
    ('cinnamontea', 16),
    ('شايمعنعناع', 17),
    ('minttea', 17),
    ('شاي', 18),
    ('blacktea', 18),
    ('بابونج', 19),
    ('chamomile', 19),
    ('كمونوليمون', 20),
    ('cuminوlemon', 20),
    ('زهوراتشامية', 21),
    ('chamomileflowers', 21),
    ('كابتشينوكراميل', 22),
    ('cappuccinocaramel', 22),
    ('كابتشينوبندق', 23),
    ('cappuccinohazelnut', 23),
    ('كابتشينوفانيلا', 24),
    ('cappuccinovanilla', 24),
    ('كابتشينو', 25),
    ('cappuccino', 25),
    ('هوتشوكلتأفترإيت', 26),
    ('hotchocolateaftereight', 26),
    ('هوتشوكلتسبايسي', 27),
    ('hotchocolatespicy', 27),
    ('هوتشوكلتلوتس', 28),
    ('hotchocolatelotus', 28),
    ('هوتشوكلت', 29),
    ('hotchocolate', 29),
    ('جيلاتوكافي', 30),
    ('gelatocoffee', 30),
    ('بيستاشيولاتيه', 31),
    ('pistachiolatte', 31),
    ('موكالاتيه', 32),
    ('mochalatte', 32),
    ('لوتسلاتيه', 33),
    ('lotuslatte', 33),
    ('بندقلاتيه', 34),
    ('hazelnutlatte', 34),
    ('كراميللاتيه', 35),
    ('caramellatte', 35),
    ('سبانشلاتيه', 36),
    ('spanishlatte', 36),
    ('سنيكرزلاتيه', 37),
    ('snickerslatte', 37),
    ('كلاسيكلاتيه', 38),
    ('classiclatte', 38),
    ('ايسامريكانو', 39),
    ('icedamericano', 39),
    ('ايسكافيسنيكرز', 40),
    ('icedcoffeesnickers', 40),
    ('آيسبندق', 41),
    ('icedhazelnut', 41),
    ('ايسسبانشلاتيه', 42),
    ('icedspanishlatte', 42),
    ('أيسكراميل', 43),
    ('icedcaramel', 43),
    ('آيسموكالاتيه', 44),
    ('icedmochalatte', 44),
    ('آيسكلاسيك', 45),
    ('icedclassic', 45),
    ('فرابأوريو', 46),
    ('frappeoreo', 46),
    ('فرابكراميل', 47),
    ('frappecaramel', 47),
    ('فرابموكا', 48),
    ('frappemocha', 48),
    ('فرابديليدوز', 49),
    ('frappedailydose', 49),
    ('موهيتومسكه', 50),
    ('mohitomusk', 50),
    ('موهيتوديليدوز', 51),
    ('mohitodailydose', 51),
    ('موهيتوكلاسيك', 52),
    ('mohitoclassic', 52),
    ('موهيتوبلوبيري', 53),
    ('mohitoblueberry', 53),
    ('موهيتوستروبيري', 54),
    ('mohitostrawberry', 54),
    ('آيستيستروبيري', 55),
    ('iceteastrawberry', 55),
    ('آيستيدراق', 56),
    ('iceteapeach', 56),
    ('اينيرجيباشنفروت', 57),
    ('energypassionfruit', 57),
    ('اينيرجيبلو', 58),
    ('energyblue', 58),
    ('اينيرجيميكسبيري', 59),
    ('energymixberry', 59),
    ('سموذيهاشتاقبلو', 60),
    ('smoothiehashtagblue', 60),
    ('سموذيبلوليمون', 61),
    ('smoothiebluelemon', 61),
    ('ميلكشيكسنيكرز', 62),
    ('milkshakesnickers', 62),
    ('شيكديليدوز', 63),
    ('dailydoseshake', 63),
    ('ميلكشيكلوتس', 64),
    ('milkshakelotus', 64),
    ('ميلكشيكأوريو', 65),
    ('milkshakeoreo', 65),
    ('ميلكشيكفريز', 66),
    ('milkshakestrawberry', 66),
    ('ميلكشيكفانيلا', 67),
    ('milkshakevanilla', 67),
    ('ميلكشيكنوتيلا', 68),
    ('milkshakenutella', 68),
    ('ميلكشيكشوكولا', 69),
    ('milkshakechocolate', 69),
    ('بلوبينا', 70),
    ('bluepina', 70),
    ('بيناكولادادوز', 71),
    ('pinacoladadose', 71),
    ('بلوكلادا', 72),
    ('bluecolada', 72),
    ('بيناكولادافراولة', 73),
    ('pinacoladastrawberry', 73),
    ('موزوحليبمانغا', 74),
    ('bananamilkmango', 74),
    ('تانغومانغو', 75),
    ('tangomango', 75),
    ('فواكه', 76),
    ('fruitscocktail', 76),
    ('فريزمانغا', 77),
    ('frazsوmango', 77),
    ('كوكتيلفريزوأناناس', 78),
    ('cocktailfrazsوpineapple', 78),
    ('كوكتيلمانغا', 79),
    ('cocktailmango', 79),
    ('كوكتيلفريز', 80),
    ('cocktailfrazs', 80),
    ('كوكتيلديليدوز', 81),
    ('cocktaildailydose', 81),
    ('موزوحليب', 82),
    ('bananamilk', 82),
    ('أفوكادو', 83),
    ('avocado', 83),
    ('موزوحليبشوكولا', 84),
    ('bananamilkchocolate', 84),
    ('موزوحليبوفريز', 85),
    ('bananamilkstrawberry', 85),
    ('عصيركيويوأناناس', 86),
    ('kiwiوpineapplejuice', 86),
    ('عصيركيوي', 87),
    ('kiwijuice', 87),
    ('عصيرليمونوبرتقال', 88),
    ('lemonوorangejuice', 88),
    ('عصيرليمون', 89),
    ('lemonjuice', 89),
    ('عصيربرتقال', 90),
    ('orangejuice', 90),
    ('عصيربولو', 91),
    ('polojuice', 91),
    ('عصيرتوتوكرز', 92),
    ('berryوcherryjuice', 92),
    ('عصيرفريزوأناناس', 93),
    ('strawberryوpineapplejuice', 93),
    ('عصيرفريزومنغا', 94),
    ('strawberryوmangojuice', 94),
    ('عصيرأناناس', 95),
    ('pineapplejuice', 95),
    ('عصيرمانغا', 96),
    ('mangojuice', 96),
    ('عصيرتوت', 97),
    ('berryjuice', 97),
    ('عصيرفريز', 98),
    ('strawberryjuice', 98),
    ('بانكيك', 99),
    ('pancake', 99),
    ('بانكيكفواكه', 100),
    ('pancakefruits', 100),
    ('بانكيكميكس', 101),
    ('pancakemix', 101),
    ('بانكيكلوتس', 102),
    ('pancakelotus', 102),
    ('وافلبستاشيو', 103),
    ('wafflepistachio', 103),
    ('وافلفواكه', 104),
    ('wafflefruits', 104),
    ('وافلميكس', 105),
    ('wafflemix', 105),
    ('وافللوتس', 106),
    ('wafflelotus', 106),
    ('وافلشوكلا', 107),
    ('wafflechocolate', 107),
    ('براونيز', 108),
    ('brownies', 108),
    ('براونيزفوتشيني', 109),
    ('browniesfettuccine', 109),
    ('كريبفوتشينيبستاشيو', 110),
    ('crepefettuccinepistachio', 110),
    ('كريبميكس', 111),
    ('crepemix', 111),
    ('كريببستاشيو', 112),
    ('crepepistachio', 112),
    ('كريبفواكه', 113),
    ('crepefruits', 113),
    ('كريباوريو', 114),
    ('crepeoreo', 114),
    ('كريبلوتس', 115),
    ('crepelotus', 115),
    ('كريبشوكولا', 116),
    ('crepechocolate', 116),
    ('أركيلةلوف', 117),
    ('shishalove', 117),
    ('أركيلةعنبونعنع', 118),
    ('shishagrapeوmint', 118),
    ('أركيلةبولو', 119),
    ('shishabolu', 119),
    ('أركيلةكاندي', 120),
    ('shishacandy', 120),
    ('أركيلةبلوبيري', 121),
    ('shishablueberry', 121),
    ('أركيلةمسكهوقرفه', 122),
    ('shishamuskوcinnamon', 122),
    ('أركيلةمسكهونعنع', 123),
    ('shishamuskوmint', 123),
    ('أركيلةنخله', 124),
    ('shishanakhla', 124),
    ('أركيلةفاخر', 125),
    ('shishafakher', 125)
    ) m(k, rank) where m.k in (cafe_private.menu_key(v_ar), cafe_private.menu_key(v_en))
      order by (m.k = cafe_private.menu_key(v_ar)) desc limit 1;
    select id into v_item from cafe.menu_items where category_id = v_cat and name = left(v_ar, 80);
    if v_item is null then
      insert into cafe.menu_items (category_id, name, name_en, price, image_url, available, sort)
      values (v_cat, left(v_ar, 80), left(v_en, 80), greatest(0, round(r.price))::bigint,
              case when r.image_url ~ '^https://[^\s"''<>]+$' and char_length(r.image_url) <= 500 then r.image_url end,
              coalesce(r.is_available, true), coalesce(v_rank, 100000));
    else
      update cafe.menu_items set price = greatest(0, round(r.price))::bigint, available = coalesce(r.is_available, true), name_en = left(v_en, 80) where id = v_item;
    end if;
    v_n := v_n + 1;
  end loop;

  insert into cafe.cafe_tables (number)
    select distinct table_number from public.tables where table_number between 1 and 999
    on conflict (number) do nothing;

  insert into cafe.offers (title, discount_type, active)
    select left(btrim(p.title), 200), 'none', coalesce(p.is_active, false) from public.promotions p
    where btrim(coalesce(p.title, '')) <> '' and not exists (select 1 from cafe.offers o where o.title = left(btrim(p.title), 200));

  insert into cafe.events (title, description, starts_at)
    select left(btrim(e.event_title), 80), left(e.description, 300), (e.event_date + time '12:00') at time zone 'Asia/Damascus'
    from public.events e where btrim(coalesce(e.event_title, '')) <> ''
      and not exists (select 1 from cafe.events x where x.title = left(btrim(e.event_title), 80));

  update cafe.menu_style c set tape_speed = m.tape_speed, tape_color = lower(m.tape_color), tape_bright = m.tape_bright, tape_glow = m.tape_glow
    from public.menu_style m where c.id = 1;

  update cafe.settings c set wifi_lock = coalesce(s.wifi_tracking_enabled, false),
      allowed_networks = case when s.allowed_ip ~ '^[0-9]{1,3}(\.[0-9]{1,3}){3}$' then array[(s.allowed_ip || '/32')::cidr] else '{}'::cidr[] end
    from public.restaurant_settings s where c.id = 1;
  update cafe.settings set phone = coalesce(phone, '0962375457'), opening_hours = coalesce(opening_hours, '9 صباحًا – 12 منتصف الليل'),
    about = coalesce(about, 'مشروبات مميزة، حلويات طازجة، وأجواء مريحة.') where id = 1;

  update cafe.loyalty_settings c set stamps_needed = l.stamps_needed, reward = l.reward, active = l.active, welcome_stamps = l.welcome_stamps,
      daily_limit = l.daily_limit, allow_signup = l.allow_signup, card_note = l.card_note
    from public.loyalty_settings l where c.id = 1;
  insert into cafe.loyalty_cards (code, name, phone, stamps, rewards_redeemed, last_stamp_at, created_at)
    select code, name, phone, stamps, rewards_redeemed, last_stamp_at, created_at from public.loyalty_cards
    on conflict do nothing;

  -- حساب الإدارة الحالي يصير «صاحب المحل» بنفس البريد وكلمة السر
  insert into cafe.profiles (id, full_name, role, email)
    select p.id, left(coalesce(nullif(btrim(p.full_name), ''), 'صاحب المحل'), 80), 'manager', u.email
    from public.profiles p join auth.users u on u.id = p.id where p.role = 'admin'
    on conflict (id) do nothing;

  return jsonb_build_object('products_read', v_n,
    'categories', (select count(*) from cafe.categories), 'items', (select count(*) from cafe.menu_items),
    'tables', (select count(*) from cafe.cafe_tables), 'offers', (select count(*) from cafe.offers),
    'owners', (select count(*) from cafe.profiles where role = 'manager'), 'unranked', (select count(*) from cafe.menu_items where sort = 100000));
end $fn$;
revoke all on function cafe_private.import_old(), cafe_private.menu_key(text) from public, anon, authenticated;
