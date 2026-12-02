-- تحديث 30: ترتيب المنيو + عروض الخصم للكاشير

-- dd_0030: ترتيب المنيو مرة وحدة (الأصناف المتشابهة جنب بعض) + عروض الخصم للكاشير
-- الكاشير بيبعت أرقام الأصناف بالترتيب الجديد، والسيرفر بيرقّمهن 10، 20، 30…
-- بسطر واحد بسجل التتبع وتحديث واحد للمنيو (مو سطر لكل صنف).
begin;

create or replace function cafe.set_menu_order(p_ids bigint[]) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare v_count int;
begin
  perform cafe_private.require_till();
  if p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 2000 then raise exception 'قائمة الأصناف غير صالحة.'; end if;
  if (select count(distinct x) from unnest(p_ids) x) <> cardinality(p_ids) then raise exception 'في صنف مكرر بالقائمة.'; end if;
  perform set_config('cafe.fx', '1', true);   -- بلا سطر بسجل التتبع لكل صنف
  update cafe.menu_items m set sort = (v.n * 10)::int
    from unnest(p_ids) with ordinality v(id, n) where m.id = v.id and m.sort is distinct from (v.n * 10)::int;
  get diagnostics v_count = row_count;
  perform set_config('cafe.fx', '', true);
  perform cafe_private.audit('ترتيب المنيو', 'الأصناف المتشابهة جنب بعض', format('تغيّر مكان %s صنف', v_count));
  begin
    perform realtime.send(jsonb_build_object('table', 'menu_items'), 'changed', 'menu-updates', false);
  exception when others then null;
  end;
  return v_count;
end $$;

revoke all on function cafe.set_menu_order(bigint[]) from public, anon;
grant execute on function cafe.set_menu_order(bigint[]) to authenticated;

-- عروض الخصم صارت للكاشير كمان (مو بس صاحب المحل)
alter policy offers_insert on cafe.offers with check ((select cafe_private.is_till()));
alter policy offers_update on cafe.offers using ((select cafe_private.is_till())) with check ((select cafe_private.is_till()));
alter policy offers_delete on cafe.offers using ((select cafe_private.is_till()));

notify pgrst, 'reload schema';
commit;

-- ترتيب منيو ديلي دوز الحالي: المتشابه جنب بعض (نفس اللي بيعمله زر «🔀 رتّب المتشابه»)
begin;
select set_config('cafe.fx', '1', true);
update cafe.menu_items m set sort = v.s from (values
  (120,10), (129,20), (81,30), (130,40), (92,50), (91,60), (89,70), (90,80), (39,90), (40,100), (41,110), (72,120),
  (1,130), (49,140), (50,150), (9,160), (66,170), (51,180), (21,190), (82,200), (19,210), (127,220), (34,230), (20,240),
  (14,250), (15,260), (16,270), (17,280), (132,290), (55,300), (53,310), (56,320), (131,330), (54,340), (48,350), (101,360),
  (83,370), (52,380), (18,390), (115,400), (114,410), (22,420), (59,430), (61,440), (62,450), (63,460), (60,470), (64,480),
  (133,490), (45,500), (42,510), (44,520), (43,530), (87,540), (85,550), (88,560), (86,570), (84,580), (58,590), (57,600),
  (134,610), (36,620), (38,630), (37,640), (113,650), (112,660), (78,670), (35,680), (75,690), (77,700), (79,710), (80,720),
  (76,730), (74,740), (136,750), (140,760), (135,770), (139,780), (137,790), (10,800), (98,810), (99,820), (11,830), (3,840),
  (5,850), (4,860), (6,870), (119,880), (47,890), (46,900), (26,910), (24,920), (25,930), (23,940), (2,950), (68,960),
  (70,970), (93,980), (102,990), (100,1000), (73,1010), (8,1020), (118,1030), (67,1040), (69,1050), (117,1060), (116,1070), (126,1080),
  (141,1090), (142,1100), (94,1110), (95,1120), (97,1130), (96,1140), (125,1150), (122,1160), (124,1170), (123,1180), (121,1190), (12,1200),
  (13,1210), (31,1220), (33,1230), (29,1240), (32,1250), (30,1260), (27,1270), (138,1280), (28,1290), (108,1300), (104,1310), (105,1320),
  (111,1330), (106,1340), (128,1350), (107,1360), (103,1370), (109,1380), (110,1390), (143,1400), (144,1410), (145,1420), (146,1430), (147,1440),
  (148,1450), (149,1460), (150,1470), (151,1480), (152,1490), (153,1500), (154,1510), (155,1520), (156,1530), (157,1540), (158,1550), (159,1560),
  (160,1570), (161,1580), (162,1590), (163,1600), (164,1610), (165,1620), (166,1630), (167,1640), (168,1650), (169,1660), (170,1670), (171,1680),
  (173,1690), (175,1700), (176,1710), (177,1720), (178,1730), (179,1740), (174,1750), (180,1760), (181,1770), (182,1780), (183,1790), (184,1800),
  (185,1810), (186,1820), (187,1830), (188,1840), (189,1850), (191,1860), (190,1870)
) v(id, s) where m.id = v.id and m.sort is distinct from v.s;
select set_config('cafe.fx', '', true);
select realtime.send(jsonb_build_object('table', 'menu_items'), 'changed', 'menu-updates', false);
commit;
