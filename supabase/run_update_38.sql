-- dd_0038: الشغل البيتي (بشاميل، مايونيز…): مكوّنات كل خلطة، وسعرها بينحسب لحاله من أسعار مكوّناتها.
--   pack_size للخلطة = قديش بتطلع، pack_price = تكلفة الطبخة. إذا مكوّن واحد بلا سعر، سعر الخلطة بيضل صفر (يعني «ناقص»).
begin;

create table if not exists cafe.ingredient_mix (
  mix_id   bigint not null references cafe.ingredients(id) on delete cascade,
  part_id  bigint not null references cafe.ingredients(id) on delete restrict,
  qty      numeric(12,2) not null check (qty > 0),
  primary key (mix_id, part_id),
  check (mix_id <> part_id)
);
create index if not exists ingredient_mix_part_idx on cafe.ingredient_mix(part_id);
alter table cafe.ingredient_mix enable row level security;
revoke all on cafe.ingredient_mix from public, anon, authenticated;

create or replace function cafe_private.recalc_mix(p_mix bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  select case when count(*) = 0 then null
              when bool_or(i.pack_price = 0) then 0
              else round(sum(i.pack_price / i.pack_size * x.qty))::bigint end
    into v
    from cafe.ingredient_mix x join cafe.ingredients i on i.id = x.part_id
   where x.mix_id = p_mix;
  if v is not null then
    update cafe.ingredients set pack_price = v where id = p_mix and pack_price is distinct from v;
  end if;
end $$;

create or replace function cafe_private.mix_on_price() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if new.pack_size is distinct from old.pack_size then perform cafe_private.recalc_mix(new.id); end if;
  if new.pack_price is distinct from old.pack_price or new.pack_size is distinct from old.pack_size then
    for r in select mix_id from cafe.ingredient_mix where part_id = new.id loop
      perform cafe_private.recalc_mix(r.mix_id);
    end loop;
  end if;
  return new;
end $$;

create or replace trigger z_mix after update of pack_price, pack_size on cafe.ingredients
  for each row execute function cafe_private.mix_on_price();

revoke all on function cafe_private.recalc_mix(bigint) from public, anon, authenticated;
revoke all on function cafe_private.mix_on_price() from public, anon, authenticated;

-- النسخة الاحتياطية بتشمل مكوّنات الخلطات
do $$
declare d text := pg_get_functiondef('cafe.backup_export()'::regprocedure);
begin
  if position('ingredient_mix' in d) = 0 then
    execute replace(d, '''print_log'',', '''ingredient_mix'', (select coalesce(jsonb_agg(to_jsonb(t)), ''[]'') from cafe.ingredient_mix t), ''print_log'',');
  end if;
end $$;

notify pgrst, 'reload schema';
commit;

-- بيانات الكافتريا: المواد، الشغل البيتي، ومقادير ٤٨ صنف. السعر صفر = «ناقص».
-- لو انشغّل مرتين ما بيتكرر شي، وما بيغيّر أي سعر أو مقادير انت عدّلتها.
begin;
create temp table _m (no int, name text, unit text, size numeric, price bigint, stock numeric, low numeric) on commit drop;
insert into _m values
(1,'دجاج','g',10000,5200,10000,2000),
(2,'لحمة برغر','g',1000,1100,1000,500),
(3,'لية خاروف','g',250,200,250,0),
(4,'بيبروني','g',150,360,150,0),
(5,'سلامي','g',150,340,150,50),
(6,'حبش مدخن','g',150,300,150,50),
(7,'موزاريلا / قشقوان','g',250,420,1250,500),
(8,'شيدر شرائح','pc',12,310,12,4),
(9,'حليب','ml',1000,160,4000,1000),
(10,'كريمة طبخ','ml',1000,270,3000,1000),
(11,'زبدة','g',200,410,400,200),
(12,'بيض','pc',30,400,30,10),
(13,'بطاطا مفرزة','g',900,325,1800,900),
(14,'بطاطا طازجة','g',1000,100,5000,1000),
(15,'خس','g',1000,80,0,0),
(16,'بندورة','g',1000,95,0,0),
(17,'خيار','g',1000,80,2000,500),
(18,'بصل','g',1000,100,0,0),
(19,'ثوم فريش','g',1000,270,0,0),
(20,'كوسا','g',1000,170,0,0),
(21,'جزر','g',1000,70,0,0),
(22,'ملفوف','g',1000,30,0,0),
(23,'ليمون','g',1000,90,0,0),
(24,'فليفلة خضرا','g',1000,135,0,0),
(25,'فليفلة حمرا','g',1000,250,0,0),
(26,'فطر','g',1000,600,0,0),
(27,'بقلة وزعتر ونعنع','g',1000,20,0,0),
(28,'بقدونس (جرزة)','pc',1,17,0,0),
(29,'جرجير','g',100,17,0,0),
(30,'كاتشب','g',4500,720,4500,500),
(31,'صوص باربكيو','g',450,240,450,150),
(32,'خردل','g',3250,1150,3250,500),
(33,'صوص صويا','g',455,290,455,100),
(34,'صلصة حارة','g',500,175,500,150),
(35,'شطة دوليز','g',250,150,250,0),
(36,'دبس بندورة','g',1375,390,1375,0),
(37,'دبس رمان','g',1000,0,0,0),
(38,'خل ابيض','g',750,110,750,150),
(39,'خل تفاح','g',750,150,750,150),
(40,'زيت قلي','g',16000,5200,16000,3000),
(41,'زيت زيتون','g',1000,850,1000,250),
(42,'مخلل','g',1000,180,0,0),
(43,'هلبينو','g',370,190,740,200),
(44,'زيتون أسود','g',1000,0,0,0),
(45,'ذرة','g',330,100,330,100),
(46,'خبز برغر','pc',5,185,15,5),
(47,'خبز صندويش','pc',5,185,15,5),
(48,'خبز سياحي','pc',7,75,0,0),
(49,'باستا','g',1000,150,0,0),
(50,'رز','g',1000,320,2000,500),
(51,'برغل','g',1000,160,1000,250),
(52,'طحين','g',1000,80,10000,1000),
(53,'نشاء','g',1000,150,750,0),
(54,'بانكو / كعك','g',1000,510,1000,250),
(55,'سكر','g',1000,0,0,0),
(56,'أناناس','g',1000,0,0,0),
(57,'بهار كاري','g',300,300,0,0),
(58,'صوص شيدر','g',1000,0,0,0),
(59,'صوص سيزر','g',1000,0,0,0),
(60,'توست','g',1000,0,0,0),
(61,'ملح','g',800,30,800,0),
(62,'فلفل أسود','g',200,310,200,0),
(63,'فلفل أبيض','g',200,360,200,0),
(64,'بابريكا','g',200,200,200,0),
(65,'ثوم ناعم','g',200,130,200,0),
(66,'بصل ناعم','g',200,136,200,0),
(67,'زنجبيل','g',200,150,400,0),
(68,'قرفة','g',200,200,200,0),
(69,'هيل حب','g',200,1500,200,0),
(70,'هيل أخضر ناعم','g',200,780,200,0),
(71,'قرنفل','g',200,300,200,0),
(72,'بهار مشكل','g',200,200,200,0),
(73,'ماجي (مكعب)','pc',48,350,48,0),
(74,'زيت وغاز وبهار (ثابت)','pc',1,70,0,0),
(75,'مخلل ومايونيز (ثابت)','pc',1,50,0,0),
(76,'أعشاب (ثابت)','pc',1,100,0,0),
(77,'مايونيز بيتي','g',1030,0,0,0),
(78,'بشاميل','g',7000,0,0,0),
(79,'كريم ثوم','g',1005,0,0,0),
(80,'سلطة روسية','g',1000,0,0,0);

with added as (
  insert into cafe.ingredients (name, unit, pack_size, pack_price, stock_qty, low_threshold)
  select name, unit, size, price, stock, low from _m order by no
  on conflict (name) do nothing returning id, stock_qty)
insert into cafe.ingredient_movements (ingredient_id, change, reason, note)
select id, stock_qty, 'restock', 'رصيد افتتاحي (جرد المطبخ)' from added where stock_qty > 0;

-- مكوّنات الشغل البيتي (رقم المادة:الكمية)
create temp table _x (mix int, parts text) on commit drop;
insert into _x values
(77,'12:4 40:750 32:50 39:20 61:10'),
(78,'11:200 18:75 19:50 52:400 40:150 9:3000 10:3000 73:6'),
(79,'12:3 40:750 19:75 61:10 38:20'),
(80,'22:1000 21:100 77:200 55:30');
insert into cafe.ingredient_mix (mix_id, part_id, qty)
select a.id, b.id, split_part(t, ':', 2)::numeric from _x x
  cross join lateral regexp_split_to_table(x.parts, ' ') t
  join _m ma on ma.no = x.mix join cafe.ingredients a on a.name = ma.name
  join _m mb on mb.no = split_part(t, ':', 1)::int join cafe.ingredients b on b.name = mb.name
on conflict (mix_id, part_id) do nothing;

-- المايونيز أول، لأنو داخل بالسلطة الروسية
select cafe_private.recalc_mix(i.id) from _x x join _m m on m.no = x.mix join cafe.ingredients i on i.name = m.name order by x.mix;

-- المقادير (الصنف بينعرف برقمو واسمو سوا، واللي إلو مقادير من قبل ما بينلمس)
create temp table _r (item bigint, item_name text, parts text) on commit drop;
insert into _r values
(146,'زنجر','1:200 13:150 80:50 75:1 74:1'),
(145,'كريسبي','1:200 13:150 80:50 75:1 74:1'),
(144,'اسكالوب','1:200 13:150 80:50 75:1 74:1'),
(143,'كوردون بلو','1:170 7:30 26:10 78:75 20:25 21:25 14:75 74:1'),
(151,'شرحات مطفاية بالحمض والثوم','1:200 50:50 20:25 21:25 23:50 74:1'),
(147,'توموهوك','1:200 13:150 21:25 20:25 49:33 7:50 78:50 74:1'),
(148,'تشيكن تشيز فرايز','1:200 13:150 80:50 79:50 74:1'),
(149,'تشيكن باربكيو فرايز','1:200 13:150 80:50 79:50 74:1'),
(150,'تشيكن سبايسي فرايز','1:200 13:150 80:50 79:50 74:1'),
(152,'مكسيكي','1:200 24:37.5 25:37.5 18:75 26:50 45:20 74:1'),
(153,'كاري','1:200 24:25 25:25 57:50 56:30 74:1'),
(154,'شيش','1:200 13:150 79:75 80:75 48:2 74:1'),
(155,'شيش بالبشاميل والموزريلا','1:200 78:150 7:75 50:67 74:1'),
(156,'بيكاتا','1:200 50:67 21:75 78:250 20:75 74:1'),
(157,'دجاج دايت','1:200 76:1 74:1'),
(158,'دجاج دوز','1:200 78:200 31:50 50:67 20:75 21:75 74:1'),
(161,'زنجر','1:100 13:150 15:30 75:1 74:1'),
(160,'كريسبي','1:100 13:150 15:30 75:1 74:1'),
(159,'اسكالوب','1:100 13:150 15:30 75:1 74:1'),
(162,'كرانشي','1:100 13:200 79:75 80:75 7:75 47:1 74:1'),
(163,'دراغون','1:100 13:200 77:50 58:50 43:75 45:20 47:1 74:1 7:50'),
(164,'بطاطا قشقوان','13:200 47:1 7:80 77:50 80:75 74:1'),
(165,'ماغنوم','1:100 13:200 26:50 24:30 25:30 6:50 5:50 31:60 47:1 74:1 7:50'),
(166,'فرانشيسكو','1:100 13:200 26:60 45:30 33:30 47:1 7:50 74:1'),
(167,'باربكيو','1:100 13:200 18:50 31:70 47:1 26:50 74:1'),
(168,'شيش','1:100 13:200 80:75 79:75 47:1 42:50 74:1'),
(169,'فاهيتا','1:100 18:30 24:25 25:25 26:30 45:20 77:50 47:1 74:1'),
(170,'ماكسيكانو حار','1:100 18:30 25:30 26:30 45:20 34:50 7:50 47:1 74:1'),
(171,'دجاج مدخّن','1:100 13:200 6:50 8:1 46:1 15:30 45:20 74:1'),
(173,'جبنة','2:120 13:150 46:1 31:50 8:1 75:1 15:30 16:30 80:75 79:75 74:1'),
(175,'هلبينو','2:120 13:150 46:1 31:50 43:75 15:30 75:1 8:1 80:75 79:75 74:1'),
(178,'فاير سبايسي','2:120 13:150 46:1 31:50 24:25 25:25 34:50 75:1 43:30 8:1 80:75 79:75 74:1'),
(177,'اولد','2:120 13:150 46:1 31:50 12:1 15:50 16:30 75:1 80:75 79:75 74:1'),
(179,'كلاسيك','2:120 13:150 46:1 31:50 16:30 15:50 75:1 18:50 80:75 79:75 74:1'),
(174,'ماشروم & سويس','2:120 13:150 46:1 31:50 26:75 7:50 18:30 74:1'),
(176,'ماك دبل','2:240 13:200 46:2 77:50 8:2 42:30 15:30 74:1'),
(180,'كريسبي','1:120 13:200 46:1 77:50 42:30 15:30 8:1 74:1'),
(181,'موزاريلا','1:120 13:200 46:1 77:50 42:30 15:30 7:50 74:1'),
(182,'كلاسيك','1:120 13:200 46:1 77:50 42:30 15:30 74:1'),
(184,'كوانتري','49:110 78:175 1:100 7:50 74:1'),
(183,'الفريدو','49:110 1:100 7:50 78:175 26:60 74:1'),
(185,'اربياتا','49:110 24:50 25:50 30:75 34:50 44:50 74:1'),
(186,'فتوش','16:200 17:150 15:100 27:75 37:50 38:20 41:50 23:50 44:50 18:50 74:1'),
(191,'تبولة','28:3 51:60 16:100 18:20 23:50 74:1'),
(190,'تبولة جرجير','28:1.5 29:150 51:60 16:100 18:20 23:50 74:1'),
(187,'سلطة شرقية','16:200 17:100 15:75 41:30 23:50 27:20 74:1'),
(188,'سلطة سيزر','1:100 15:150 59:100 60:30 45:25 74:1'),
(189,'سلطة جرجير','29:100 16:75 23:50 18:30 41:30 74:1');
insert into cafe.recipe_lines (item_id, ingredient_id, qty)
select r.item, i.id, split_part(t, ':', 2)::numeric from _r r
  join cafe.menu_items mi on mi.id = r.item and btrim(mi.name) = r.item_name
  cross join lateral regexp_split_to_table(r.parts, ' ') t
  join _m m on m.no = split_part(t, ':', 1)::int join cafe.ingredients i on i.name = m.name
 where not exists (select 1 from cafe.recipe_lines z where z.item_id = r.item);
commit;

select (select count(*) from cafe.ingredients) as "المواد",
       (select count(distinct item_id) from cafe.recipe_lines) as "أصناف إلها مقادير",
       (select string_agg(name, '، ') from cafe.ingredients where pack_price = 0) as "ناقص سعرها";
