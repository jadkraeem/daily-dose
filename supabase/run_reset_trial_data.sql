-- تصفير بيانات التجربة قبل فتح المحل (بيتشغّل مرة وحدة بإيد صاحب المحل من SQL Editor)
-- بينمسح: الطلبات، الورديات، المصاريف، دفعات الرواتب، نداءات الطاولات، طلبات الحذف والتعديل، حركات المخزون، سجل التتبع.
-- بيضل: المنيو والأسعار، العروض والفعاليات، الطاولات، الإعدادات، حسابات الدخول، الموظفين، بطاقات الولاء.
-- قبل المسح بتنحفظ نسخة كاملة من اللي رح ينمسح بمخطط dd_backup (ما بيوصله حدا من الموقع).
begin;

create schema dd_backup;   -- إذا انشغّل الملف مرة تانية بيتوقف هون وما بيمسح شي
revoke all on schema dd_backup from public;

create table dd_backup.orders          as table cafe.orders;
create table dd_backup.order_items     as table cafe.order_items;
create table dd_backup.cancel_requests as table cafe.cancel_requests;
create table dd_backup.edit_requests   as table cafe.edit_requests;
create table dd_backup.stock_movements as table cafe.stock_movements;
create table dd_backup.salary_payments as table cafe.salary_payments;
create table dd_backup.expenses        as table cafe.expenses;
create table dd_backup.shifts          as table cafe.shifts;
create table dd_backup.service_calls   as table cafe.service_calls;
create table dd_backup.audit_log       as table cafe.audit_log;

alter table cafe.audit_log disable trigger audit_log_no_truncate;
-- بلا cascade: إذا في جدول تاني مربوط بهدول، بيطلع خطأ وما بينمسح شي
truncate cafe.order_items, cafe.cancel_requests, cafe.edit_requests, cafe.stock_movements, cafe.ingredient_movements, cafe.expense_requests, cafe.print_log, cafe.salary_payments, cafe.orders,
         cafe.expenses, cafe.shifts, cafe.service_calls, cafe.audit_log restart identity;
alter table cafe.audit_log enable trigger audit_log_no_truncate;

insert into cafe.audit_log (by_name, action, subject, details)
values ('صاحب المحل', 'تصفير بيانات التجربة', 'بداية تشغيل المحل', 'النسخة السابقة محفوظة بمخطط dd_backup');

commit;

select (select count(*) from cafe.orders) as orders, (select count(*) from cafe.loyalty_cards) as loyalty_cards,
       (select count(*) from cafe.employees) as employees, (select count(*) from cafe.menu_items) as menu_items,
       (select count(*) from dd_backup.orders) as backed_up_orders;
