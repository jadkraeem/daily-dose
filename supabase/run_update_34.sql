-- dd_0034: شكل فاتورة الزبون وعبارة النهاية (بيتحكم فيها صاحب المحل، وبتوصل لكل الأجهزة)
begin;
alter table cafe.settings add column if not exists receipt jsonb not null default '{}'::jsonb;
alter table cafe.settings drop constraint if exists settings_receipt_check;
alter table cafe.settings add constraint settings_receipt_check check (jsonb_typeof(receipt) = 'object' and char_length(receipt::text) <= 3000);
-- التعديل محمي بسياسة owner_update (صاحب المحل بس)
grant select (receipt), update (receipt) on cafe.settings to authenticated;
notify pgrst, 'reload schema';
commit;
