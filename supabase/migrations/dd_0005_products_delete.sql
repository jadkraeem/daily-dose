-- =========================================================
-- Daily Dose — dd_0005: السماح بحذف صنف انطلب قبل هيك
-- سجل الطلبات بيحتفظ باسم الصنف وسعره، وبس بيفضى الرابط (product_id = null).
-- ما بيحذف أي بيانات.
-- =========================================================
alter table public.order_items alter column product_id drop not null;
alter table public.order_items
  drop constraint if exists order_items_product_id_fkey,
  add constraint order_items_product_id_fkey foreign key (product_id) references public.products(id) on delete set null;
