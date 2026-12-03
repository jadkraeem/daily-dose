// ترتيب المنيو: الأصناف المتشابهة جنب بعض داخل كل قسم
// (كل الكابتشينو سوا، كل الآيس سوا، كل الموهيتو سوا…). العائلات بتضل بترتيبها الحالي تقريبًا،
// وجوّا العائلة الصنف الأساسي (أقصر اسم) أولاً.
import { norm } from './search.js?v=152';

// كلمات بتجمع العائلة. الترتيب مهم: «آيس تي» قبل «آيس»، و«آيس» قبل «لاتيه» (حتى الآيس لاتيه يروح مع الآيس).
const FAMILIES = [
  ['قهوه تركيه', 'تركيه'], ['اسبريسو', 'اسبرسو'], ['امريكانو'], ['نسكافيه'], ['كابتشينو'], ['ميكاتو'],
  ['هوت'], ['شاي'], ['زنجبيل'], ['ميلو'], ['بابونج', 'زهورات', 'كمون', 'مته', 'متيه', 'سحلب'],
  ['ايس تي'], ['ايس'], ['لاتيه'], ['فراب'], ['ميلك شيك', 'شيك'], ['موهيتو'], ['سموذي'], ['اينيرجي', 'انرجي'],
  ['بيناكولادا', 'بينا', 'كلادا'], ['كوكتيل'], ['موز'], ['عصير'], ['مياه', 'ماء'], ['بيبسي', 'سفن', 'كولا', 'ميرندا', 'ريد بول', 'جاك', 'ريد'],
  ['كريب'], ['وافل'], ['بان كيك', 'بانكيك'], ['براونيز'], ['تشيز كيك', 'كيك'],
  ['اركيله'],
  ['برغر', 'برجر'], ['زنجر'], ['كريسبي', 'كرسبي'], ['اسكالوب'], ['شيش'], ['تشيكن'], ['دجاج'], ['فاهيتا'], ['بطاطا', 'فرايز'],
];

const FAMILY_KEYS = FAMILIES.map((keys) => keys.map(norm));   // نفس تطبيع البحث (ق=ك، ط=ت…)

/** اسم العائلة للصنف (أو أول كلمة إذا ما انعرف) */
export function familyOf(name) {
  const n = ` ${norm(name)} `;
  for (const keys of FAMILY_KEYS) if (keys.some((k) => n.includes(` ${k} `) || n.includes(` ${k}`))) return keys[0];
  return norm(name).split(' ')[0] || '';
}

/**
 * بيرتّب أصناف قسم واحد (مرتبة حسب ترتيبها الحالي) وبيرجّعها بالترتيب الجديد.
 * العائلة بتاخد مكان أول صنف منها، وجوّاها الأقصر اسمًا أولاً ثم الترتيب الحالي.
 */
export function arrange(list) {
  const groups = new Map();
  list.forEach((it, i) => {
    const f = familyOf(it.name);
    if (!groups.has(f)) groups.set(f, { first: i, items: [] });
    groups.get(f).items.push({ it, i });
  });
  return [...groups.values()].sort((a, b) => a.first - b.first)
    .flatMap((g) => g.items.sort((a, b) => norm(a.it.name).split(' ').length - norm(b.it.name).split(' ').length || a.i - b.i).map((x) => x.it));
}

/**
 * كل المنيو: بيرجّع [{id, sort}] بالترتيب الجديد. الأقسام بترتيبها (catOrder = أرقام الأقسام بالترتيب)،
 * والترقيم متسلسل على كل المنيو (10، 20، 30…) حتى «الكل» بالكاشير ما يخلط الأقسام.
 */
export function arrangeMenu(items, catOrder = []) {
  const byCat = new Map(catOrder.map((id) => [id, []]));
  [...items].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.id - b.id).forEach((it) => {
    if (!byCat.has(it.category_id)) byCat.set(it.category_id, []);
    byCat.get(it.category_id).push(it);
  });
  const out = [];
  byCat.forEach((list) => arrange(list).forEach((it) => out.push({ id: it.id, sort: (out.length + 1) * 10 })));
  return out;
}
