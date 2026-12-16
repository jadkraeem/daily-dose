-- dd_0040: رفع صور أصناف المنيو من معرض الجهاز
-- الصور تُحفظ في المخزن العام menu-assets داخل مجلد items/.
-- الرفع للكاشير والمدير فقط (is_till)، بحجم أقصى 3 ميغابايت، وصور فقط.
-- القراءة عامة عبر رابط الصورة (المخزن عام)، ولا تعديل ولا حذف من المتصفح.

update storage.buckets
   set file_size_limit = 3145728,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
 where id = 'menu-assets';

drop policy if exists "menu photos: till upload" on storage.objects;
create policy "menu photos: till upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'menu-assets'
    and (storage.foldername(name))[1] = 'items'
    and (select cafe_private.is_till())
  );
