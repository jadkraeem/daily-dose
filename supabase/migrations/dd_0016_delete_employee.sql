-- dd_0016: حذف موظف (لصاحب المحل فقط)
-- بلا دفعات رواتب: بينحذف نهائيًا. إله دفعات: بينخفى من القائمة وبتضل دفعاته بالسجلات المالية.
begin;

alter table cafe.employees add column if not exists deleted_at timestamptz;

create or replace function cafe.delete_employee(p_id bigint) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare e cafe.employees; v_result text;
begin
  if not cafe_private.is_manager() then raise exception 'حذف الموظف لصاحب المحل فقط.' using errcode = '42501'; end if;
  select * into e from cafe.employees where id = p_id for update;
  if not found or e.deleted_at is not null then raise exception 'الموظف غير موجود.'; end if;
  if exists (select 1 from cafe.salary_payments where employee_id = p_id) then
    update cafe.employees set active = false, deleted_at = now() where id = p_id;
    v_result := 'hidden';
  else
    delete from cafe.employees where id = p_id;
    v_result := 'deleted';
  end if;
  perform cafe_private.audit('حذف موظف', e.name, case when v_result = 'hidden' then 'دفعات رواتبه محفوظة' else '' end);
  return v_result;
end $$;

revoke all on function cafe.delete_employee(bigint) from public, anon;
grant execute on function cafe.delete_employee(bigint) to authenticated;

notify pgrst, 'reload schema';
commit;
