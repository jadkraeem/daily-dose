-- تصفير المشروع (٣) — بداية من الصفر. بيشغّله صاحب المحل بإيده من SQL Editor
-- بيضل: بطاقات الأختام وحركاتها، الموظفين، حسابات الدخول ورموز PIN، المنيو وأسعاره، الطاولات، العروض والفعاليات، الإعدادات.
-- بينمسح: الطلبات، الورديات، المصاريف، الرواتب، المواد الخام والمقادير، حركات المخزون، النداءات، طلبات الموافقة، سجل التتبع والطباعة.
--         وكميات مخزون المنيو بتصير صفر وبيتوقف تتبّعها (حتى ما يطلع شي «نفد» عالزبون).
-- قبل المسح بتنحفظ نسخة من كل اللي رح ينمسح بمخطط dd_backup_3. وإذا انشغّل مرة تانية بيتوقف وما بيمسح شي.
begin;

create schema dd_backup_3;
revoke all on schema dd_backup_3 from public;

create table dd_backup_3.orders               as table cafe.orders;
create table dd_backup_3.order_items          as table cafe.order_items;
create table dd_backup_3.cancel_requests      as table cafe.cancel_requests;
create table dd_backup_3.edit_requests        as table cafe.edit_requests;
create table dd_backup_3.expense_requests     as table cafe.expense_requests;
create table dd_backup_3.stock_movements      as table cafe.stock_movements;
create table dd_backup_3.ingredients          as table cafe.ingredients;
create table dd_backup_3.recipe_lines         as table cafe.recipe_lines;
create table dd_backup_3.ingredient_movements as table cafe.ingredient_movements;
create table dd_backup_3.salary_payments      as table cafe.salary_payments;
create table dd_backup_3.expenses             as table cafe.expenses;
create table dd_backup_3.shifts               as table cafe.shifts;
create table dd_backup_3.service_calls        as table cafe.service_calls;
create table dd_backup_3.audit_log            as table cafe.audit_log;
create table dd_backup_3.print_log            as table cafe.print_log;
create table dd_backup_3.stock_levels         as select id, name, track_stock, stock_qty from cafe.menu_items;

-- مخزون المنيو (بلا سطر بسجل التتبع لكل صنف)
select set_config('cafe.fx', '1', true);
update cafe.menu_items set stock_qty = 0, track_stock = false where stock_qty <> 0 or track_stock;
select set_config('cafe.fx', '', true);

alter table cafe.audit_log disable trigger audit_log_no_truncate;
-- بلا cascade: إذا في جدول تاني مربوط بهدول، بيطلع خطأ وما بينمسح شي
truncate cafe.order_items, cafe.cancel_requests, cafe.edit_requests, cafe.expense_requests, cafe.stock_movements,
         cafe.recipe_lines, cafe.ingredient_movements, cafe.ingredients, cafe.salary_payments, cafe.orders,
         cafe.expenses, cafe.shifts, cafe.service_calls, cafe.audit_log, cafe.print_log, cafe_private.request_keys
         restart identity;
alter table cafe.audit_log enable trigger audit_log_no_truncate;

insert into cafe.audit_log (by_name, action, subject, details)
values ('صاحب المحل', 'تصفير المشروع', 'بداية من الصفر', 'النسخة السابقة محفوظة بمخطط dd_backup_3');

commit;

select (select count(*) from cafe.orders) as orders, (select count(*) from cafe.ingredients) as ingredients,
       (select count(*) from cafe.loyalty_cards) as loyalty_cards, (select count(*) from cafe.employees) as employees,
       (select count(*) from cafe.menu_items) as menu_items, (select count(*) from dd_backup_3.ingredients) as saved_ingredients;
