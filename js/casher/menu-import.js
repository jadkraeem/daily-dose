// استيراد أصناف المنيو من ملف Excel أو CSV: ملف ← معاينة (جديد / موجود / خطأ) ← استيراد.
// «تنزيل ملف الأصناف» يعطي المنيو الحالي ملفاً، فيُعدَّل في Excel ثم يُستورد. الموجود لا يتكرر.
import { sb, html, setHTML, $, money, toast, errMsg, openModal } from '../common.js?v=188';
import { readSheet, writeXlsx } from './sheet.js?v=188';
import { familyOf } from '../menu-order.js?v=188';

const BATCH = 200;
const HEADS = [['category', 'القسم'], ['name', 'اسم الصنف'], ['price', 'السعر'], ['price_out', 'سعر السفري'], ['description', 'الوصف'], ['name_en', 'الاسم بالإنكليزية']];
const ALIASES = [
  ['price_out', ['سعر السفري', 'السفري', 'takeaway']],
  ['name_en', ['الاسم بالإنكليزية', 'الاسم الانكليزي', 'الانجليزية', 'english', 'name en']],
  ['category', ['القسم', 'قسم', 'الفئة', 'التصنيف', 'category', 'section']],
  ['description', ['الوصف', 'وصف', 'description']],
  ['price', ['السعر', 'سعر', 'سعر الطاولة', 'price']],
  ['name', ['اسم الصنف', 'الصنف', 'الاسم', 'اسم', 'المنتج', 'name', 'item']],
];
// تطبيع للمقارنة: بلا تشكيل، والهمزات ألف، والتاء المربوطة هاء
const norm = (s) => String(s ?? '').toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();

/** رقم صحيح من نص الخلية: أرقام عربية أو فواصل آلاف. null = فارغ، NaN = غير صالح */
export function toPrice(raw) {
  const s = String(raw ?? '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s/g, '').replace(/ل\.?س\.?$/, '').replace(/[,٬](?=\d{3}(\D|$))/g, '').replace(/\.0+$/, '');
  if (!s) return null;
  return /^\d{1,9}$/.test(s) && Number(s) <= 100000000 ? Number(s) : NaN;
}

function mapHeader(cells) {
  const map = {};
  Array.from(cells).forEach((c, i) => {
    const n = norm(c);
    if (!n) return;
    const hit = ALIASES.find(([f, al]) => map[f] === undefined && al.some((a) => n === norm(a)))
      || ALIASES.find(([f, al]) => map[f] === undefined && al.some((a) => norm(a).length > 3 && n.includes(norm(a))));
    if (hit) map[hit[0]] = i;
  });
  return map;
}

/** صفوف الملف ← أسطر مفحوصة. linked: أصناف سعرها مربوط بالدولار (يحسبها السيرفر) */
export function parseRows(grid, cats, items, linked) {
  let start = 0, map = {};
  for (let i = 0; i < Math.min(5, grid.length); i++) {
    const m = mapHeader(grid[i]);
    if (m.name !== undefined && m.price !== undefined) { map = m; start = i + 1; break; }
  }
  if (!start) HEADS.forEach(([f], i) => { map[f] = i; });
  const byCat = new Map(cats.map((c) => [norm(c.name), c]));
  const seen = new Set();
  let lastCat = '';
  const out = [];
  for (let i = start; i < grid.length; i++) {
    const get = (f) => (map[f] === undefined ? '' : String(grid[i][map[f]] ?? '').trim());
    const category = get('category') || lastCat;   // خلية القسم الفارغة = قسم السطر السابق
    if (category) lastCat = category;
    const name = get('name'), price = toPrice(get('price')), price_out = toPrice(get('price_out'));
    if (!name && price === null) continue;
    const cat = byCat.get(norm(category));
    const key = `${norm(category)}|${norm(name)}`;
    const item = cat && items.find((x) => x.category_id === cat.id && norm(x.name) === norm(name));
    const description = get('description'), name_en = get('name_en');
    const error = !category ? 'القسم فارغ' : category.length > 60 ? 'اسم القسم طويل' : !name ? 'الاسم فارغ' : name.length > 80 ? 'الاسم طويل (80 حرفاً كحد أعلى)'
      : price === null || Number.isNaN(price) ? 'السعر غير صالح' : Number.isNaN(price_out) ? 'سعر السفري غير صالح'
        : description.length > 300 ? 'الوصف طويل (300 حرف كحد أعلى)' : name_en.length > 80 ? 'الاسم بالإنكليزية طويل'
          : seen.has(key) ? 'مكرر في الملف' : '';
    seen.add(key);
    // ما يتغيّر في الصنف الموجود: الخلية الفارغة تُبقي القديم، والسعر المربوط بالدولار لا يُلمس
    let change = null, usd = false;
    if (item && !error) {
      change = {};
      if (price !== Number(item.price)) { if (linked.price.has(item.id)) usd = true; else change.price = price; }
      if (price_out !== null && price_out !== (item.price_out == null ? null : Number(item.price_out))) { if (linked.out.has(item.id)) usd = true; else change.price_out = price_out; }
      if (description && description !== item.description) change.description = description;
      if (name_en && name_en !== item.name_en) change.name_en = name_en;
      if (!Object.keys(change).length) change = null;
    }
    out.push({ row: i + 1, category, name, price, price_out, description, name_en, error, cat, item, change, usd });
  }
  return out;
}

export function importModal({ cats, items, linked, onDone }) {
  const m = openModal('استيراد الأصناف من Excel', html`<div class="bulk-out">
    <ol class="imp-steps muted small">
      <li>نزّل ملف الأصناف، وفيه المنيو الحالي، أو استعمل ملفك.</li>
      <li>الأعمدة: ${HEADS.map(([, l]) => l).join('، ')}. القسم والاسم والسعر مطلوبة، والباقي اختياري.</li>
      <li>اختر الملف وراجع المعاينة. لا يتغيّر شيء قبل ضغط «استيراد».</li>
    </ol>
    <div class="row"><button class="btn" type="button" data-tpl>تنزيل ملف الأصناف</button>
      <label class="btn btn-gold photo-btn">اختيار ملف<input type="file" accept=".xlsx,.csv" data-file hidden></label></div>
    <p class="form-error" role="alert"></p>
    <div data-out aria-live="polite"></div></div>`, { wide: true });
  const out = $('[data-out]', m.body), err = $('.form-error', m.body);
  let rows = [], update = true, busy = false;

  $('[data-tpl]', m.body).onclick = () => {
    const names = new Map(cats.map((c) => [c.id, c.name]));
    const data = items.map((it) => HEADS.map(([f]) => String((f === 'category' ? names.get(it.category_id) : it[f]) ?? '')));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(writeXlsx([HEADS.map(([, l]) => l), ...data], 'الأصناف'));
    a.download = 'daily-dose-menu.xlsx';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const adds = () => rows.filter((r) => !r.error && !r.item);
  const ups = () => rows.filter((r) => !r.error && r.change);
  function paint() {
    const bad = rows.filter((r) => r.error).length, usd = rows.filter((r) => r.usd).length;
    const newCats = new Set(adds().filter((r) => !r.cat).map((r) => norm(r.category))).size;
    const n = adds().length + (update ? ups().length : 0);
    const state = (r) => (r.error ? html`<span class="badge badge-danger">${r.error}</span>` : !r.item ? html`<span class="badge badge-ok">جديد</span>`
      : r.change ? html`<span class="badge badge-gold">${update ? 'سيُحدَّث' : 'موجود، يُتخطّى'}</span>` : html`<span class="muted small">${r.usd ? 'سعره بالدولار، لا يتغيّر' : 'دون تغيير'}</span>`);
    const order = [...rows].sort((a, b) => !!b.error - !!a.error || (!b.item || !!b.change) - (!a.item || !!a.change));
    setHTML(out, html`<div class="bulk-out">
      <div class="row"><span class="badge badge-ok">جديد: ${adds().length}</span><span class="badge badge-gold">يتغيّر: ${ups().length}</span>
        ${newCats ? html`<span class="badge">أقسام جديدة: ${newCats}</span>` : ''}${bad ? html`<span class="badge badge-danger">فيه خطأ: ${bad}</span>` : ''}</div>
      ${usd ? html`<small class="muted">${usd} صنف سعره مربوط بالدولار: يبقى سعره محسوباً من سعر الصرف.</small>` : ''}
      ${ups().length ? html`<label class="imp-up"><input type="checkbox" data-up ${update ? 'checked' : ''}> <span>حدّث الأصناف الموجودة (السعر والوصف والاسم بالإنكليزية فقط)</span></label>` : ''}
      <div class="table-wrap imp-table"><table class="data"><thead><tr><th>السطر</th><th>الصنف</th><th>الحالة</th><th>السعر</th><th>القسم</th></tr></thead>
        <tbody>${order.slice(0, 200).map((r) => html`<tr><td class="num">${r.row}</td><td>${r.name || '—'}</td><td>${state(r)}</td>
          <td class="num">${r.change?.price !== undefined ? html`${money(r.item.price)} ← ` : ''}${Number.isInteger(r.price) ? money(r.price) : '—'}</td><td>${r.category || '—'}</td></tr>`)}</tbody></table></div>
      ${rows.length > 200 ? html`<small class="muted">تظهر أول 200 سطر فقط، ويُستورد الملف كله.</small>` : ''}
      <button class="btn btn-gold" type="button" data-run ${n ? '' : 'disabled'}>${n ? `استيراد (${n})` : 'لا يوجد ما يُستورد'}</button></div>`);
  }

  $('[data-file]', m.body).addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || busy) return;
    err.textContent = ''; setHTML(out, ''); rows = [];
    if (file.size > 5 * 1024 * 1024) { err.textContent = 'الملف كبير جداً (5 ميغابايت كحد أعلى).'; return; }
    try {
      rows = parseRows(await readSheet(file), cats, items, linked);
      if (!rows.length) { err.textContent = 'لم نجد أسطراً فيها أسماء وأسعار.'; return; }
      paint();
    } catch (x) { err.textContent = /[؀-ۿ]/.test(x?.message) ? x.message : 'تعذّرت قراءة الملف. احفظه من Excel بصيغة xlsx وجرّب مرة أخرى.'; }
  });

  out.addEventListener('change', (e) => { if (e.target.matches('[data-up]')) { update = e.target.checked; paint(); } });
  out.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-run]');
    if (!btn || busy) return;
    busy = true; btn.disabled = true; err.textContent = '';
    const fileIn = $('[data-file]', m.body); fileIn.disabled = true;
    let added = 0, changed = 0;
    const fail = (error) => { throw new Error(errMsg(error)); };
    try {
      const ids = new Map(cats.map((c) => [norm(c.name), c.id]));
      const fresh = [...new Map(adds().filter((r) => !r.cat).map((r) => [norm(r.category), r.category])).values()];
      if (fresh.length) {
        const last = Math.max(0, ...cats.map((c) => c.sort));
        const { data, error } = await sb.from('categories').insert(fresh.map((name, i) => ({ name, sort: last + 1 + i }))).select('id, name');
        if (error) fail(error);
        data.forEach((c) => ids.set(norm(c.name), c.id));
      }
      // الترتيب كما في الإضافة اليدوية: بعد أشباهه في القسم، وإلا في آخره
      const known = items.map((x) => ({ category_id: x.category_id, name: x.name, sort: x.sort }));
      const list = adds().map((r) => {
        const category_id = ids.get(norm(r.category));
        const inCat = known.filter((x) => x.category_id === category_id);
        const kin = inCat.filter((x) => familyOf(x.name) === familyOf(r.name));
        const sort = kin.length ? Math.max(...kin.map((x) => x.sort)) + 1 : Math.max(0, ...inCat.map((x) => x.sort)) + 10;
        known.push({ category_id, name: r.name, sort });
        return { category_id, name: r.name, name_en: r.name_en || null, description: r.description || null, price: r.price, price_out: r.price_out, sort };
      });
      for (let i = 0; i < list.length; i += BATCH) {
        const { error } = await sb.from('menu_items').insert(list.slice(i, i + BATCH));
        if (error) fail(error);
        added += Math.min(BATCH, list.length - i);
        btn.textContent = `جارٍ الاستيراد… ${added}`;
      }
      for (const r of update ? ups() : []) {
        const { data, error } = await sb.from('menu_items').update(r.change).eq('id', r.item.id).select('id');
        if (error) fail(error);
        if (data?.length) changed += 1;
        btn.textContent = `جارٍ الاستيراد… ${added + changed}`;
      }
      m.close();
      toast(`أُضيف ${added} صنف، وحُدّث ${changed}`, 'success');
    } catch (x) {
      // الأقسام والأصناف المحفوظة صارت موجودة، فإعادة اختيار الملف بعد التحديث لا تكررها
      setHTML(out, '');
      err.textContent = `${x.message} حُفظ ${added + changed} صنف قبل التوقف. أغلق النافذة وافتحها ثم اختر الملف من جديد: الموجود لا يتكرر.`;
    } finally { busy = false; onDone(); }
  });
}
