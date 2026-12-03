// بحث متسامح بالعربي: بيتجاهل الهمزات والتاء المربوطة والتشكيل والمسافات، وبيسمح بغلطة حرف أو حرفين،
// وبيعتبر الحروف المتشابهة باللفظ وحدة (متل ما الناس بتكتب بالعامية): س/ص/ث، ت/ط، ز/ذ/ظ، د/ض، ك/ق، ه/ح

export const norm = (s) => String(s || '').toLowerCase()
  .replace(/[ً-ْٰـ]/g, '')          // التشكيل والتطويل
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و').replace(/ء/g, '').replace(/ک/g, 'ك').replace(/[غگ]/g, 'ج')       // «مانجا» و«مانغا» نفس الشي
  .replace(/[صث]/g, 'س').replace(/ط/g, 'ت').replace(/[ذظ]/g, 'ز').replace(/ض/g, 'د').replace(/ق/g, 'ك').replace(/ح/g, 'ه')   // «سبانش/صبانش»، «قهوة/كهوة»، «شوكولا/شوكلا»
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .replace(/(\p{L})\1+/gu, '$1')   // حرف مكرر بالغلط («كابتشيينو»)
  .trim();

/** أقل عدد تعديلات ليصير a بداية من b (حذف/إضافة/تبديل/قلب حرفين) */
function prefixDistance(a, b) {
  const n = b.length;
  let prev2 = null;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= n; j += 1) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (prev2 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
    }
    prev2 = prev; prev = cur;
  }
  return Math.min(...prev);
}

/** درجة تطابق كلمة البحث مع الاسم: 0 تطابق تام، رقم أكبر أبعد، null ما بيطابق */
function tokenScore(t, words, joined) {
  if (words.some((w) => w.startsWith(t))) return 0;
  if (joined.includes(t)) return 1;                       // «بانكيك» ← «بان كيك»
  const bare = t.startsWith('ال') && t.length > 3 ? t.slice(2) : null;
  if (bare && joined.includes(bare)) return 1;
  if (t.length < 3) return null;
  if (t.length === 3) {   // كلمة قصيرة: بنسمح بحرف ناقص بس («وفل» ← «وافل»)، بلا تبديل حروف
    const missing = (w) => w.length >= 4 && [0, 1, 2, 3].some((i) => w.slice(0, i) + w.slice(i + 1, 4) === t);
    return words.some(missing) ? 2 : null;
  }
  const allowed = t.length >= 6 ? 2 : 1;
  const best = Math.min(...words.map((w) => prefixDistance(t, w)), prefixDistance(t, joined));
  return best <= allowed ? 1 + best : null;
}

/** يرجع الأصناف المطابقة مرتّبة: الأقرب أولاً، مع الحفاظ على ترتيب المنيو عند التساوي */
export function search(items, query, textsOf) {
  const q = norm(query);
  if (!q) return items;
  const tokens = q.split(' ');
  const scored = [];
  items.forEach((it, i) => {
    const text = norm(textsOf(it).filter(Boolean).join(' '));
    const words = text.split(' ');
    const joined = words.join('');
    let total = 0;
    for (const t of tokens) {
      const s = tokenScore(t, words, joined);
      if (s === null) return;
      total += s;
    }
    scored.push({ it, i, total });
  });
  const best = Math.min(...scored.map((x) => x.total));
  // إذا في تطابق واضح ما منعرض التخمينات البعيدة
  return scored.filter((x) => x.total <= (best === 0 ? 1 : best + 1)).sort((a, b) => a.total - b.total || a.i - b.i).map((x) => x.it);
}

// ---------- اقتراح صنف من نص الملاحظة ----------
// الزبون كتب بالملاحظة «قهوة دبل بلا سكر»: إذا عنا صنف اسمه قريب («قهوة تركية دبل») منقترحه.
const NOTE_FILLER = new Set(['مع', 'بلا', 'بدون', 'من', 'على', 'او', 'و', 'شوي', 'كتير', 'زياده', 'قليل', 'خفيف', 'تقيل', 'سكر', 'ثلج', 'سخن', 'بارد', 'كبير', 'صغير', 'وسط', 'لو', 'سمحت', 'بدي', 'اذا', 'ممكن', 'كمان', 'تاني', 'وحده', 'واحد', 'حطلي', 'زيدلي'].map(norm));
const sameWord = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a) || prefixDistance(a, b) <= 1));

/** بيرجّع لحد صنفين مقترحين من نص الملاحظة (الأقرب أولاً) */
export function suggestFromNote(note, items, nameOf) {
  const words = norm(note).split(' ').filter((w) => w.length >= 2 && !NOTE_FILLER.has(w));
  if (!words.length) return [];
  const out = [];
  items.forEach((it) => {
    const name = norm(nameOf(it)).split(' ').filter((w) => w.length >= 2 && !NOTE_FILLER.has(w));
    if (!name.length) return;
    const hit = name.filter((n) => words.some((w) => (name.length === 1 ? w === n || (n.length >= 4 && prefixDistance(n, w) <= 1 && w.length >= n.length - 1) : sameWord(w, n)))).length;
    const ratio = hit / name.length;
    // الاسم كلّه موجود، أو أغلبه (كلمتين ع الأقل)
    if (hit === name.length || (hit >= 2 && ratio >= 0.6)) out.push({ it, score: ratio + hit * 0.01 - name.length * 0.001 });
  });
  if (out.length) return out.sort((a, b) => b.score - a.score).slice(0, 2).map((x) => x.it);
  // كلمات عامّة بالعامية: «قهوة» (حتى «قهوة سادة» أو «قهوة بلا سكر») يعني قهوة تركية، مو اسبريسو
  const alias = ALIASES.find(([keys]) => keys.some((k) => words.includes(k)));
  if (!alias) return [];
  const want = words.includes(norm('دبل')) ? [`${alias[1]} دبل`, alias[1]] : [alias[1]];
  for (const name of want) {
    const it = items.find((x) => norm(nameOf(x)) === norm(name));
    if (it) return [it];
  }
  return [];
}

/** [كلمات الزبون، اسم الصنف المقصود] */
const ALIASES = [
  [['قهوه', 'قهوة', 'تركي', 'تركيه', 'سادة', 'سادا'].map(norm), 'قهوة تركية'],
  [['نسكافيه', 'نسكافي', 'نسكفيه'].map(norm), 'نسكافيه بحليب'],
];
