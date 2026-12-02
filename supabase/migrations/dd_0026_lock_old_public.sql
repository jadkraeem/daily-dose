-- dd_0026: قفل النظام القديم (مخطط public)
-- النظام الشغّال كلّه بمخطط cafe. القديم ما حدا بيستعمله، فمنسحب صلاحيات الزوار والموظفين عليه.
-- ما بينحذف شي: الجداول والبيانات القديمة بتضل محفوظة، وبترجع بأمر grant إذا لزم.
begin;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from anon, authenticated, public;

-- أي جدول أو دالة جديدة بـpublic ما بتنفتح لحالها
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated, public;

notify pgrst, 'reload schema';
commit;
