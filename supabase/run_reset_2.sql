-- تصفير المشروع (مرة تانية) — بيشغّله صاحب المحل بإيده من SQL Editor
-- بيضل: الأختام (بطاقات الولاء وحركاتها وإعداداتها)، الموظفين وحسابات الدخول ورموز PIN، المنيو (الأقسام والأصناف والأسعار والدولار)،
--       وإعدادات التشغيل: الطاولات (الأكواد المطبوعة بتضل شغّالة)، العروض والفعاليات، الشريط، الإعدادات.
-- بينمسح: الطلبات، الورديات، المصاريف، دفعات الرواتب، نداءات الطاولات، طلبات الحذف والتعديل، حركات المخزون، سجل التتبع،
--         وكميات المخزون كلّها بتصير صفر (التتبّع وحدّ التنبيه بيضلّوا).
-- قبل المسح بتنحفظ نسخة كاملة من اللي رح ينمسح بمخطط dd_backup_2 (ما بيوصله حدا من الموقع).
begin;

create schema dd_backup_2;   -- إذا انشغّل الملف مرة تانية بيتوقف هون وما بيمسح شي
revoke all on schema dd_backup_2 from public;

create table dd_backup_2.orders          as table cafe.orders;
create table dd_backup_2.order_items     as table cafe.order_items;
create table dd_backup_2.cancel_requests as table cafe.cancel_requests;
create table dd_backup_2.stock_movements as table cafe.stock_movements;
create table dd_backup_2.salary_payments as table cafe.salary_payments;
create table dd_backup_2.expenses        as table cafe.expenses;
create table dd_backup_2.shifts          as table cafe.shifts;
create table dd_backup_2.service_calls   as table cafe.service_calls;
create table dd_backup_2.audit_log       as table cafe.audit_log;
create table dd_backup_2.stock_levels    as select id, name, track_stock, stock_qty from cafe.menu_items;
do $$ begin
  if to_regclass('cafe.edit_requests') is not null then
    execute 'create table dd_backup_2.edit_requests as table cafe.edit_requests';
  end if;
end $$;

-- المخزون: كل الكميات صفر (بلا سطر بسجل التتبع لكل صنف)
select set_config('cafe.fx', '1', true);
update cafe.menu_items set stock_qty = 0 where stock_qty <> 0;
-- المواد الخام (إذا موجودة): بتضل بأسعارها ومقاديرها، والكمية بتصير صفر
do $$ begin if to_regclass('cafe.ingredients') is not null then execute 'update cafe.ingredients set stock_qty = 0 where stock_qty <> 0'; end if; end $$;
select set_config('cafe.fx', '', true);

alter table cafe.audit_log disable trigger audit_log_no_truncate;
-- بلا cascade: إذا في جدول تاني مربوط بهدول، بيطلع خطأ وما بينمسح شي
do $$ begin
  execute 'truncate cafe.order_items, cafe.cancel_requests, cafe.stock_movements, cafe.salary_payments, cafe.orders, '
       || 'cafe.expenses, cafe.shifts, cafe.service_calls, cafe.audit_log'
       || case when to_regclass('cafe.edit_requests') is not null then ', cafe.edit_requests' else '' end
       || case when to_regclass('cafe.ingredient_movements') is not null then ', cafe.ingredient_movements' else '' end
       || case when to_regclass('cafe.expense_requests') is not null then ', cafe.expense_requests' else '' end
       || case when to_regclass('cafe.print_log') is not null then ', cafe.print_log' else '' end
       || ' restart identity';
end $$;
alter table cafe.audit_log enable trigger audit_log_no_truncate;

insert into cafe.audit_log (by_name, action, subject, details)
values ('صاحب المحل', 'تصفير المشروع', 'بداية جديدة', 'النسخة السابقة محفوظة بمخطط dd_backup_2؛ الأختام والموظفين والمنيو ما انمسحوا، والمخزون صار صفر');

commit;

select (select count(*) from cafe.orders) as orders, (select count(*) from cafe.shifts) as shifts,
       (select count(*) from cafe.loyalty_cards) as loyalty_cards, (select count(*) from cafe.employees) as employees,
       (select count(*) from cafe.menu_items) as menu_items, (select count(*) from cafe.menu_items where stock_qty <> 0) as items_with_stock,
       (select count(*) from dd_backup_2.orders) as backed_up_orders;
