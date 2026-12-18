// إدارة المنيو والمخزون (بترتيب الكاشير المعتاد): فورم الإضافة فوق، والأصناف بطاقات تحتها
import { sb, html, raw, setHTML, $, money, toast, errMsg, withBusy, confirmDialog, openModal, formData, safeUrl } from '../common.js?v=189';
import { loadingTpl, errorTpl, emptyTpl, intOr } from './util.js?v=189';
import { search as fuzzy } from '../search.js?v=189';
import { sypPrice, parseMoney, setRoundStep, roundStep } from './fx.js?v=189';
import { arrangeMenu, familyOf } from '../menu-order.js?v=189';
import { ic } from '../icons.js?v=189';
import { setRoundStep as setStoreStep } from '../price-round.js?v=189';
import { AI_WORKER_URL } from '../config.js?v=189';
import { importModal } from './menu-import.js?v=189';

export function mount(el, ctx) {
  let cats = [];
  let items = [];
  let filterCat = 'all';
  let search = '';
  let editing = null;
  let usd = new Map();   // لصاحب المحل فقط
  let usdOut = new Map(); // سعر السفري بالدولار
  let rate = 0;          // 0 = ميزة الدولار مو متاحة

  setHTML(el, html`
    <div class="page-head"><h2>إضافة / تعديل عنصر في المنيو</h2>
      <span class="row"><button class="btn" data-order type="button">ترتيب المنيو</button>
      <button class="btn" data-cats type="button">الأقسام</button>
      ${ctx.can('prices') ? html`<button class="btn" data-bulkout type="button" title="ضبط سعر السفري والكاونتر لكل المنيو أو لقسم دفعة واحدة">سعر السفري دفعة واحدة</button>
      <button class="btn" data-round type="button" title="تقريب كل أسعار المنيو لأقرب 5 أو 10">تقريب الأسعار</button>
      <button class="btn" data-import type="button" title="إضافة الأصناف أو تعديل أسعارها من ملف Excel">استيراد من Excel</button>` : ''}</span></div>
    <div class="edit-bar hidden" data-editbar role="status"><span>تعديل الصنف: <strong data-editname></strong></span>
      <button type="button" class="btn btn-sm" data-cancel>إلغاء التعديل</button></div>
    <form class="panel item-form" data-form novalidate>
      <section class="if-sec" aria-labelledby="if-h1">
        <h3 class="if-h" id="if-h1">البيانات الأساسية</h3>
        <div class="if-grid">
          <div class="field"><label for="mi-name">اسم الصنف</label><input class="input" id="mi-name" name="name" maxlength="80" placeholder="مثال: سبانيش لاتيه" autocomplete="off"></div>
          <div class="field"><label for="mi-en">الاسم بالإنكليزية</label><input class="input" id="mi-en" name="name_en" maxlength="80" dir="ltr" lang="en" placeholder="Spanish Latte" autocomplete="off">
            <div data-sug aria-live="polite"></div></div>
        </div>
        <div class="field"><label for="mi-cat">القسم</label><select class="input" id="mi-cat" name="category_id"></select></div>
        <div class="field"><label for="mi-desc">وصف قصير (اختياري)</label>
          <textarea class="input if-desc" id="mi-desc" name="description" rows="2" maxlength="300" placeholder="مثال: إسبريسو دبل مع حليب مكثف محلى"></textarea>
          <small class="muted">يظهر للزبون تحت اسم الصنف. <span class="num" data-desc-count>0/300</span></small></div>
      </section>
      <section class="if-sec" aria-labelledby="if-h2">
        <h3 class="if-h" id="if-h2">السعر</h3>
        <div class="if-grid">
          <div class="field"><label for="mi-price">سعر الطاولة</label><input class="input num" id="mi-price" name="price" type="number" min="0" step="1" inputmode="numeric" placeholder="مثال: 250"></div>
          <div class="field"><label for="mi-out">السفري والكاونتر (اختياري)</label><input class="input num" id="mi-out" name="price_out" type="number" min="0" step="1" inputmode="numeric" placeholder="نفس سعر الطاولة"></div>
          <div class="field hidden" data-usdfield><label for="mi-usd">سعر الطاولة بالدولار (اختياري)</label><input class="input num" id="mi-usd" name="usd" inputmode="decimal" dir="ltr" autocomplete="off" placeholder="2.5"></div>
          <div class="field hidden" data-usdfield><label for="mi-usd-out">السفري بالدولار (اختياري)</label><input class="input num" id="mi-usd-out" name="usd_out" inputmode="decimal" dir="ltr" autocomplete="off" placeholder="2"></div>
        </div>
        <small class="muted">سعر السفري يُطبَّق على طلبات السفري من الكاشير ومن رمز السفري، واتركه فارغاً ليبقى السعر نفسه. السعر بالدولار يحسب سعر الليرة وحده ويتحدّث مع سعر الصرف.</small>
      </section>
      <section class="if-sec" aria-labelledby="if-h3">
        <h3 class="if-h" id="if-h3">الصورة</h3>
        <div class="photo-pick">
          <img class="photo-prev hidden" data-photo-prev alt="صورة الصنف">
          <div class="photo-actions">
            <label class="btn btn-soft photo-btn">اختر صورة من المعرض<input type="file" accept="image/*" data-photo hidden></label>
            <button class="btn btn-sm hidden" type="button" data-photo-clear>إزالة الصورة</button>
            <small class="muted" data-photo-msg role="status"></small>
          </div>
        </div>
        <label class="sr-only" for="mi-img">رابط الصورة</label>
        <input class="input photo-url" id="mi-img" name="image_url" type="url" dir="ltr" maxlength="500" placeholder="أو ألصق رابط صورة https://...">
      </section>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-add" type="submit" data-save>إضافة إلى المنيو</button>
    </form>
    <div class="page-head"><h2>عناصر المنيو الحالية والمخزون</h2>
      <div class="row">
        <input class="input" type="search" data-search placeholder="ابحث عن صنف…" aria-label="بحث عن صنف" style="width:200px">
        <select class="input" data-filter aria-label="القسم" style="width:auto"></select>
        <button class="btn hidden" data-cat-status type="button">حالة القسم كامل</button>
      </div></div>
    <div data-list>${loadingTpl()}</div>`);

  const form = $('[data-form]', el);
  const err = $('.form-error', form);
  const list = $('[data-list]', el);
  const field = (n) => form.elements.namedItem(n);
  let uploading = false;

  // ===== صورة الصنف: من معرض الجهاز (تُصغَّر ثم تُرفع) أو رابط =====
  const prev = $('[data-photo-prev]', el);
  const photoMsg = $('[data-photo-msg]', el);
  function paintPhoto() {
    const u = safeUrl(field('image_url').value.trim());
    prev.classList.toggle('hidden', !u);
    if (u) prev.src = u; else prev.removeAttribute('src');
    $('[data-photo-clear]', el).classList.toggle('hidden', !u);
  }
  /** تصغير الصورة إلى 1200 بكسل كحد أقصى وحفظها JPEG، فيكون الرفع والمنيو أسرع */
  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
      const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);   // خلفية للصور الشفافة (لون ثابت داخل الصورة نفسها، ليس من الواجهة)
      g.drawImage(img, 0, 0, c.width, c.height);
      // WebP أصغر حجماً بكثير؛ وإن لم يدعمه المتصفح نرجع إلى JPEG
      const webp = await new Promise((ok) => c.toBlob(ok, 'image/webp', 0.82));
      return webp?.type === 'image/webp' ? webp : await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
    } finally { URL.revokeObjectURL(url); }
  }
  $('[data-photo]', el).addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { photoMsg.textContent = 'اختر ملف صورة.'; return; }
    uploading = true; $('[data-save]', el).disabled = true;
    photoMsg.textContent = 'جارٍ رفع الصورة…';
    try {
      const blob = await shrink(file).catch(() => null);
      if (!blob) { photoMsg.textContent = 'تعذّر قراءة الصورة. جرّب صورة أخرى.'; return; }
      const name = `items/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
      const up = await sb.storage.from('menu-assets').upload(name, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
      if (up.error) { photoMsg.textContent = /row-level|policy|403|Unauthorized/i.test(up.error.message) ? 'لا تملك صلاحية رفع الصور.' : 'تعذّر رفع الصورة. تأكد من الإنترنت وجرّب مرة أخرى.'; return; }
      field('image_url').value = sb.storage.from('menu-assets').getPublicUrl(name).data.publicUrl;
      paintPhoto();
      photoMsg.textContent = 'رُفعت الصورة. اضغط حفظ لتظهر في المنيو.';
    } finally { uploading = false; $('[data-save]', el).disabled = false; }
  });
  $('[data-photo-clear]', el).addEventListener('click', () => { field('image_url').value = ''; photoMsg.textContent = ''; paintPhoto(); });
  field('image_url').addEventListener('input', () => { photoMsg.textContent = ''; paintPhoto(); });

  async function load() {
    const [c, i] = await Promise.all([
      sb.from('categories').select('*').order('sort').order('id'),
      sb.from('menu_items').select('*').order('sort').order('id'),
    ]);
    if (c.error || i.error) { setHTML(list, errorTpl(c.error || i.error)); return; }
    cats = c.data;
    if (ctx.can('prices')) {
      const [f, u] = await Promise.all([sb.from('fx_settings').select('*').maybeSingle(), sb.from('item_usd').select('item_id, usd, usd_out')]);
      rate = f.error || u.error ? 0 : Number(f.data?.usd_rate || 0);
      setRoundStep(f.data?.price_round);
      usd = new Map((u.data || []).filter((x) => x.usd != null).map((x) => [x.item_id, Number(x.usd)]));
      usdOut = new Map((u.data || []).filter((x) => x.usd_out != null).map((x) => [x.item_id, Number(x.usd_out)]));
      el.querySelectorAll('[data-usdfield]').forEach((x) => x.classList.toggle('hidden', !rate));
    }
    const rank = new Map(cats.map((x, n) => [x.id, n]));
    // الترتيب كما يحدده المدير (sort)، وهو نفسه في المنيو والكاشير
    items = i.data.sort((a, b) => (rank.get(a.category_id) ?? 1e9) - (rank.get(b.category_id) ?? 1e9) || a.sort - b.sort || a.id - b.id);
    fillCats();
    render();
  }

  function fillCats() {
    const keep = field('category_id').value;
    setHTML(field('category_id'), html`<option value="">-- اختر القسم --</option>${cats.map((c) => html`<option value="${c.id}">${c.name}</option>`)}`);
    field('category_id').value = cats.some((c) => String(c.id) === keep) ? keep : '';
    setHTML($('[data-filter]', el), html`<option value="all">كل الأقسام</option>${cats.map((c) => html`<option value="${c.id}">${c.name}</option>`)}`);
    $('[data-filter]', el).value = filterCat;
  }

  function render() {
    $('[data-cat-status]', el).classList.toggle('hidden', filterCat === 'all');
    const inCat = items.filter((it) => filterCat === 'all' || it.category_id === Number(filterCat));
    const shown = fuzzy(inCat, search, (it) => [it.name, it.name_en]);
    setHTML(list, shown.length ? html`<div class="cards">${shown.map((it) => html`
      <article class="tile" data-item="${it.id}">
        <header><b>${it.name}</b>${statusBadge(it)}</header>
        ${it.name_en ? html`<p class="muted small item-en" dir="ltr" lang="en">${it.name_en}</p>` : ''}
        ${it.description ? html`<p class="small item-desc">${it.description}</p>` : ''}
        <p class="muted">القسم: <strong>${cats.find((c) => c.id === it.category_id)?.name ?? '—'}</strong>${it.track_stock ? ` · الكمية: ${it.stock_qty}` : ''}</p>
        <p class="price num">السعر: ${money(it.price)}${usd.has(it.id) ? html` <span class="badge badge-gold" dir="ltr">${usd.get(it.id)} $</span>` : ''}</p>
        ${it.price_out != null ? html`<p class="price num">السفري: ${money(it.price_out)}${usdOut.has(it.id) ? html` <span class="badge badge-gold" dir="ltr">${usdOut.get(it.id)} $</span>` : ''}</p>` : ''}
        <footer>
          <button class="btn btn-sm ${it.available ? 'btn-warn' : 'btn-ok'}" data-status type="button">الحالة</button>
          <button class="btn btn-sm btn-soft" data-edit type="button">تعديل</button>
          <button class="btn btn-sm btn-red" data-del type="button">حذف</button>
        </footer>
      </article>`)}</div>` : emptyTpl(items.length ? 'لا توجد نتائج' : 'لا توجد أصناف بعد'));
  }

  function statusBadge(it) {
    if (it.hidden) return html`<span class="badge">مخفي</span>`;
    if (!it.available) return html`<span class="badge badge-warn">${it.off_label || 'نفد'}</span>`;
    if (it.sold_out) return html`<span class="badge badge-danger">نفد من المخزون</span>`;
    return html`<span class="badge badge-ok">متوفر</span>`;
  }

  const stateOf = (it) => (it.hidden ? 'hidden' : it.available ? 'on' : !it.off_label ? 'out' : it.off_label === 'قريبًا' ? 'soon' : 'custom');
  const STATE_NAMES = { on: 'متوفر', out: 'نفد', soon: 'قريبًا', custom: 'حالة خاصة', hidden: 'مخفي' };

  /** حالة القسم كامل: نفس خيارات الصنف، وبتنطبق على كل أصناف القسم */
  function catStatusModal(c) {
    const list = items.filter((x) => x.category_id === c.id);
    if (!list.length) { toast('القسم ما فيه أصناف.', 'error'); return; }
    statusModal(list[0], { cat: c, list });
  }

  /** حالة الصنف: متوفر، نفد، قريبًا، حالة بتكتبها إنت، أو مخفي عن الزبون */
  function statusModal(it, group = null) {
    const states = group ? group.list.map(stateOf) : [stateOf(it)];
    const labels = new Set(group ? group.list.map((x) => x.off_label || '') : [it.off_label || '']);
    const same = states.every((x) => x === states[0]) && (states[0] !== 'custom' || labels.size === 1);
    const cur = same ? states[0] : null;
    const counts = Object.entries(states.reduce((a, x) => ({ ...a, [x]: (a[x] || 0) + 1 }), {}));
    const opt = (v, label, hint) => html`<label class="check status-opt"><input type="radio" name="st" value="${v}" ${cur === v ? html`checked` : ''}>
      <span><b>${label}</b><small class="muted">${hint}</small></span></label>`;
    const m = openModal(group ? `حالة قسم «${group.cat.name}»` : `حالة «${it.name}»`, html`<form novalidate>
      ${group ? html`<p class="cat-status-note"><span>بتنطبق على <b class="num">${group.list.length}</b> صنف بالقسم.</span>
        <span class="muted">هلق: ${counts.map(([k, n]) => `${STATE_NAMES[k]} ${n}`).join(' · ')}</span></p>` : ''}
      ${opt('on', 'متوفر', 'بينطلب عادي')}
      ${opt('out', 'نفد', 'بيظهر بالمنيو ومكتوب عليه «نفد»')}
      ${opt('soon', 'قريبًا', 'بيظهر بالمنيو ومكتوب عليه «قريبًا»')}
      ${opt('custom', 'حالة أكتبها بنفسي', 'متل: «بعد الساعة ٦» أو «موسمي»')}
      <input class="input" name="label" maxlength="30" placeholder="اكتب الحالة (٣٠ حرف)" value="${cur === 'custom' ? it.off_label : ''}" style="margin:-4px 0 10px">
      ${opt('hidden', 'مخفي', 'ما بيظهر للزبون أبدًا')}
      <p class="form-error" role="alert"></p>
      <button class="btn btn-gold" type="submit">حفظ</button></form>`);
    const f = $('form', m.body);
    f.label.addEventListener('input', () => { f.querySelector('[value=custom]').checked = true; });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const st = formData(f).st;
      if (!st) { $('.form-error', f).textContent = 'اختر الحالة.'; return; }
      const label = String(f.label.value || '').trim();
      if (st === 'custom' && !label) { $('.form-error', f).textContent = 'اكتب الحالة.'; return; }
      const row = { available: st === 'on', hidden: st === 'hidden', off_label: st === 'soon' ? 'قريبًا' : st === 'custom' ? label : null };
      await withBusy(f.querySelector('[type=submit]'), async () => {
        const q = sb.from('menu_items').update(row);
        const { error } = group ? await q.eq('category_id', group.cat.id) : await q.eq('id', it.id);
        if (error) { $('.form-error', f).textContent = error.code === 'PGRST204' ? 'القاعدة بدها ملف التحديث dd_0020.' : errMsg(error); return; }
        const what = st === 'on' ? 'متوفر' : st === 'hidden' ? 'مخفي' : row.off_label || 'نفد';
        m.close(); toast(group ? `قسم «${group.cat.name}» كلّه: ${what}` : `«${it.name}»: ${what}`, 'success'); load();
      });
    });
  }

  function startEdit(it) {
    editing = it;
    field('name').value = it.name;
    field('name_en').value = it.name_en || '';
    field('description').value = it.description || '';
    paintDesc(); suggest();
    field('category_id').value = String(it.category_id);
    field('price').value = it.price;
    field('image_url').value = it.image_url || '';
    photoMsg.textContent = ''; paintPhoto();
    field('usd').value = usd.get(it.id) ?? '';
    field('price_out').value = it.price_out ?? '';
    field('usd_out').value = usdOut.get(it.id) ?? '';
    paintUsd();
    if (field('track_stock')) field('track_stock').checked = !!it.track_stock;
    err.textContent = '';
    $('[data-editname]', el).textContent = it.name;
    $('[data-editbar]', el).classList.remove('hidden');
    $('[data-save]', el).textContent = 'حفظ التعديل';
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    field('price').focus({ preventScroll: true });
  }
  function reset() {
    editing = null;
    form.reset(); err.textContent = '';
    photoMsg.textContent = ''; paintPhoto();
    paintUsd();
    $('[data-editbar]', el).classList.add('hidden');
    $('[data-save]', el).textContent = 'إضافة إلى المنيو';
    paintDesc(); suggest();
  }

  // إذا انكتب سعر بالدولار، خانة الليرة بتنحسب لحالها
  function paintUsd() {
    const v = rate ? parseMoney(field('usd').value) : null;
    field('price').readOnly = v > 0;
    if (v > 0) field('price').value = sypPrice(v, rate);
    const o = rate ? parseMoney(field('usd_out').value) : null;
    field('price_out').readOnly = o > 0;
    if (o > 0) field('price_out').value = sypPrice(o, rate);
  }
  // ===== عدّاد الوصف =====
  function paintDesc() { $('[data-desc-count]', el).textContent = `${String(field('description').value).length}/300`; }
  field('description').addEventListener('input', paintDesc);

  // ===== اقتراح الاسم الإنكليزي (المساعد الذكي): يظهر زراً ولا يُكتب إلا بالضغط عليه =====
  const sugBox = $('[data-sug]', el);
  const sugCache = new Map();
  let sugTimer = 0, sugFor = '';
  function paintSug(text, busy) {
    const cur = String(field('name_en').value).trim().toLowerCase();
    if (busy) { setHTML(sugBox, html`<small class="muted if-sug-wait" role="status">جارٍ اقتراح ترجمة…</small>`); return; }
    setHTML(sugBox, text && text.toLowerCase() !== cur ? html`<button type="button" class="if-sug" data-use-sug="${text}">
      ${raw(ic('languages'))}<span>اقتراح:</span><bdi dir="ltr" lang="en">${text}</bdi><small>اضغط للاعتماد</small></button>` : '');
  }
  function suggest() {
    clearTimeout(sugTimer);
    const ar = String(field('name').value).trim();
    sugFor = ar;
    if (!/[\u0600-\u06FF]/.test(ar) || ar.length < 2) { paintSug('', false); return; }
    if (sugCache.has(ar)) { paintSug(sugCache.get(ar), false); return; }
    sugTimer = setTimeout(async () => {
      paintSug('', true);
      let en = '';
      try {
        const { data: { session } } = await sb.auth.getSession();
        const res = await fetch(AI_WORKER_URL, { method: 'POST', headers: { Authorization: `Bearer ${session?.access_token || ''}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'translate', name: ar }) });
        const out = await res.json().catch(() => null);
        en = res.ok && typeof out?.en === 'string' ? out.en : '';
      } catch { en = ''; }
      if (en) sugCache.set(ar, en);
      if (sugFor === ar) paintSug(en, false);
    }, 800);
  }
  field('name').addEventListener('input', suggest);
  field('name_en').addEventListener('input', () => paintSug(sugCache.get(sugFor) || '', false));
  sugBox.addEventListener('click', (e) => {
    const b = e.target.closest('[data-use-sug]');
    if (!b) return;
    field('name_en').value = b.dataset.useSug;
    paintSug('', false);
    field('name_en').focus();
  });

  field('usd').addEventListener('input', paintUsd);
  field('usd_out').addEventListener('input', paintUsd);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (uploading) { err.textContent = 'انتظر حتى ينتهي رفع الصورة.'; return; }
    const f = formData(form);
    const row = {
      name: (f.name || '').trim(), name_en: (f.name_en || '').trim() || null, description: (f.description || '').trim() || null,
      category_id: intOr(f.category_id), price: intOr(f.price), image_url: (f.image_url || '').trim() || null,
    };
    if (field('track_stock')) row.track_stock = !!f.track_stock;
    // سعر السفري: فارغ = نفس سعر الطاولة
    const outRaw = String(f.price_out ?? '').trim();
    row.price_out = outRaw === '' ? null : intOr(outRaw);
    if (outRaw !== '' && (row.price_out === null || row.price_out < 0 || row.price_out > 100000000)) { err.textContent = 'اكتب سعر السفري بالأرقام، أو اترك الخانة فارغة.'; return; }
    const dollarsOut = rate ? parseMoney(f.usd_out) : null;
    if (Number.isNaN(dollarsOut) || dollarsOut === 0) { err.textContent = 'سعر السفري بالدولار رقم أكبر من صفر، أو اترك الخانة فارغة.'; return; }
    const dollars = rate ? parseMoney(f.usd) : null;
    if (Number.isNaN(dollars) || dollars === 0) { err.textContent = 'السعر بالدولار رقم أكبر من صفر، أو اترك الخانة فاضية.'; return; }
    if (!row.name) { err.textContent = 'اكتب اسم الصنف.'; return; }
    if (!row.category_id) { err.textContent = 'اختر القسم.'; return; }
    if (row.price === null || row.price < 0) { err.textContent = 'اكتب سعراً صحيحاً.'; return; }
    if (row.image_url && !safeUrl(row.image_url)) { err.textContent = 'رابط الصورة لازم يبدأ بـ https://'; return; }
    if (!editing) {
      // الصنف الجديد يأتي بعد أشباهه في القسم (كابتشينو جديد بعد آخر كابتشينو)، وإلا في آخر القسم
      const inCat = items.filter((x) => x.category_id === row.category_id);
      const kin = inCat.filter((x) => familyOf(x.name) === familyOf(row.name));
      row.sort = kin.length ? Math.max(...kin.map((x) => x.sort)) + 1 : Math.max(0, ...inCat.map((x) => x.sort)) + 10;
    }
    await withBusy($('[data-save]', el), async () => {
      const linked = editing && usd.has(editing.id);
      if (linked && dollars === null) {   // فك الربط أولاً حتى ينقبل السعر اليدوي
        const off = await sb.rpc('set_item_usd', { p_item: editing.id, p_usd: null });
        if (off.error) { err.textContent = errMsg(off.error); return; }
      }
      if (editing && usdOut.has(editing.id) && dollarsOut === null) {   // كذلك سعر السفري
        const off = await sb.rpc('set_item_usd_out', { p_item: editing.id, p_usd: null });
        if (off.error) { err.textContent = errMsg(off.error); return; }
      }
      const data = { ...row };
      if (editing && dollars !== null) delete data.price;   // السعر بيحسبه السيرفر
      if (editing && dollarsOut !== null) delete data.price_out;
      const res = editing ? await sb.from('menu_items').update(data).eq('id', editing.id).select('id') : await sb.from('menu_items').insert(data).select('id');
      if (res.error || !res.data?.length) { err.textContent = res.error ? errMsg(res.error) : 'ما انحفظ. جرّب مرة تانية.'; return; }
      if (dollars !== null) {
        const set = await sb.rpc('set_item_usd', { p_item: res.data[0].id, p_usd: dollars });
        if (set.error) { err.textContent = errMsg(set.error); load(); return; }
      }
      if (dollarsOut !== null) {
        const set = await sb.rpc('set_item_usd_out', { p_item: res.data[0].id, p_usd: dollarsOut });
        if (set.error) { err.textContent = errMsg(set.error); load(); return; }
      }
      toast(editing ? 'انحفظ التعديل' : 'انضاف الصنف', 'success');
      reset(); load();
    });
  });

  function catsModal() {
    const m = openModal('أقسام المنيو', html`
      <div>${cats.map((c) => html`<form class="row cat-row" data-cat="${c.id}">
        <input class="input" name="name" maxlength="60" value="${c.name}" aria-label="اسم القسم" style="flex:1;min-width:160px">
        <button class="btn btn-sm" type="submit">حفظ</button>
        <button class="btn btn-sm btn-soft" type="button" data-catstate>الحالة ▾</button>
        <button class="btn btn-sm btn-red" type="button" data-catdel>حذف</button></form>`)}</div>
      <form class="row cat-row" data-cat="new"><input class="input" name="name" maxlength="60" placeholder="قسم جديد" aria-label="قسم جديد" style="flex:1;min-width:160px">
        <button class="btn btn-sm btn-gold" type="submit">+ إضافة</button></form>
      <p class="form-error" role="alert"></p>`);
    const msg = $('.form-error', m.body);
    m.body.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = String(formData(e.target).name || '').trim();
      if (!name) { msg.textContent = 'اكتب اسم القسم.'; return; }
      const id = e.target.dataset.cat;
      const { error } = id === 'new'
        ? await sb.from('categories').insert({ name, sort: cats.length + 1 })
        : await sb.from('categories').update({ name }).eq('id', Number(id));
      if (error) { msg.textContent = errMsg(error); return; }
      m.close(); toast('انحفظ القسم', 'success'); load();
    });
    m.body.addEventListener('click', async (e) => {
      const cs = e.target.closest('[data-catstate]');
      if (cs) { const c = cats.find((x) => x.id === Number(cs.closest('[data-cat]').dataset.cat)); m.close(); catStatusModal(c); return; }
      const b = e.target.closest('[data-catdel]');
      if (!b) return;
      const c = cats.find((x) => x.id === Number(b.closest('[data-cat]').dataset.cat));
      if (items.some((x) => x.category_id === c.id)) { msg.textContent = 'القسم فيه أصناف: انقلها أو احذفها أولاً.'; return; }
      if (!(await confirmDialog(`حذف قسم «${c.name}»؟`, { danger: true, okLabel: 'حذف' }))) return;
      const { error } = await sb.from('categories').delete().eq('id', c.id);
      if (error) { msg.textContent = errMsg(error); return; }
      m.close(); toast('انحذف القسم', 'success'); load();
    });
  }

  // ---------- ترتيب المنيو: أماكن الأقسام والأصناف (نفس الترتيب في منيو الزبون والكاشير) ----------
  async function saveItems(list) {
    const { error } = await sb.rpc('set_menu_order', { p_ids: list.map((x) => x.id) });
    if (error) { toast(errMsg(error), 'error'); return false; }
    return true;
  }
  function orderModal() {
    let tab = 'cats';
    let cat = filterCat !== 'all' ? Number(filterCat) : cats[0]?.id;
    let busy = false;
    const m = openModal('ترتيب المنيو', html`<div class="order-box" data-box></div>`);
    const box = $('[data-box]', m.body);
    const moves = (n, len) => html`<span class="order-acts">
      <button class="btn btn-sm" type="button" data-mv="first" ${n === 0 ? html`disabled` : ''} aria-label="إلى الأول" title="إلى الأول">⇈</button>
      <button class="btn btn-sm" type="button" data-mv="up" ${n === 0 ? html`disabled` : ''} aria-label="إلى الأعلى" title="إلى الأعلى">▲</button>
      <button class="btn btn-sm" type="button" data-mv="down" ${n === len - 1 ? html`disabled` : ''} aria-label="إلى الأسفل" title="إلى الأسفل">▼</button>
      <button class="btn btn-sm" type="button" data-mv="last" ${n === len - 1 ? html`disabled` : ''} aria-label="إلى الآخر" title="إلى الآخر">⇊</button></span>`;
    function paint() {
      const list = items.filter((x) => x.category_id === cat);
      setHTML(box, html`
        <div class="seg-tabs" role="tablist">
          <button class="btn btn-sm ${tab === 'cats' ? 'btn-gold' : ''}" type="button" data-tab="cats" role="tab" aria-selected="${String(tab === 'cats')}">أماكن الأقسام</button>
          <button class="btn btn-sm ${tab === 'items' ? 'btn-gold' : ''}" type="button" data-tab="items" role="tab" aria-selected="${String(tab === 'items')}">أماكن الأصناف</button>
        </div>
        ${tab === 'cats' ? html`
          <p class="muted">رتّب الأقسام كما تريد أن تظهر للزبون وفي الكاشير.</p>
          <ol class="order-list">${cats.map((c, n) => html`<li data-id="${c.id}"><span class="num order-n">${n + 1}</span><b>${c.name}</b>${moves(n, cats.length)}</li>`)}</ol>`
        : html`
          <div class="row order-tools">
            <select class="input" data-ocat aria-label="القسم" style="width:auto">${cats.map((c) => html`<option value="${c.id}" ${c.id === cat ? html`selected` : ''}>${c.name}</option>`)}</select>
            <button class="btn btn-sm" type="button" data-similar>ترتيب المتشابه تلقائياً</button>
          </div>
          <p class="muted">«ترتيب المتشابه» يضع الأصناف المتشابهة بجانب بعضها (كل الكابتشينو معاً…)، ثم يمكنك تعديل أي مكان بالأسهم.</p>
          ${list.length ? html`<ol class="order-list">${list.map((it, n) => html`<li data-id="${it.id}"><span class="num order-n">${n + 1}</span><b>${it.name}</b>${moves(n, list.length)}</li>`)}</ol>`
            : html`<p class="muted">لا توجد أصناف في هذا القسم.</p>`}`}`);
    }
    async function run(fn) {
      if (busy) return;
      busy = true; box.classList.add('is-busy');
      try { await fn(); } finally { busy = false; box.classList.remove('is-busy'); paint(); }
    }
    box.addEventListener('change', (e) => { if (e.target.matches('[data-ocat]')) { cat = Number(e.target.value); paint(); } });
    box.addEventListener('click', (e) => {
      const t = e.target.closest('[data-tab]');
      if (t) { tab = t.dataset.tab; paint(); return; }
      if (e.target.closest('[data-similar]')) return run(async () => {
        const order = arrangeMenu(items.filter((x) => x.category_id === cat), [cat]).map((x) => x.id);
        const others = items.filter((x) => x.category_id !== cat);
        const mine = order.map((id) => items.find((x) => x.id === id));
        const next = cats.flatMap((c) => (c.id === cat ? mine : others.filter((x) => x.category_id === c.id)));
        next.push(...others.filter((x) => !cats.some((c) => c.id === x.category_id)));
        if (await saveItems(next)) { items = next; toast('رُتّبت الأصناف المتشابهة بجانب بعضها', 'success'); render(); }
      });
      const b = e.target.closest('[data-mv]');
      if (!b) return;
      const id = Number(b.closest('[data-id]').dataset.id);
      const shift = (arr) => {
        const from = arr.findIndex((x) => x.id === id);
        const to = { first: 0, up: from - 1, down: from + 1, last: arr.length - 1 }[b.dataset.mv];
        const out = [...arr]; out.splice(to, 0, ...out.splice(from, 1)); return out;
      };
      if (tab === 'cats') return run(async () => {
        const next = shift(cats);
        const { error } = await sb.rpc('set_category_order', { p_ids: next.map((c) => c.id) });
        if (error) { toast(errMsg(error), 'error'); return; }
        cats = next; const rank = new Map(cats.map((x, n) => [x.id, n]));
        items = [...items].sort((a, c) => (rank.get(a.category_id) ?? 1e9) - (rank.get(c.category_id) ?? 1e9));
        fillCats(); render();
      });
      return run(async () => {
        const mine = shift(items.filter((x) => x.category_id === cat));
        let k = 0;
        const next = items.map((x) => (x.category_id === cat ? mine[k++] : x));
        if (await saveItems(next)) { items = next; render(); }
      });
    });
    paint();
    return m;
  }

  // ===== سعر السفري والكاونتر دفعة واحدة (dd_0045: cafe.bulk_price_out) =====
  // الحساب والحفظ بالقاعدة، وهون معاينة بس بنفس الحساب
  function bulkOutModal() {
    let mode = 'pct';
    const m = openModal('سعر السفري والكاونتر دفعة واحدة', html`<form novalidate class="bulk-out">
      <p class="muted small">يُحسب سعر السفري من سعر الطاولة لكل صنف. الأصناف المربوطة بالدولار يُحسب لها سعر سفري بالدولار ويتحدّث مع سعر الصرف.</p>
      <label class="field"><span>الأصناف</span><select class="input" name="cat">
        <option value="all">كل المنيو (${items.length})</option>
        ${cats.map((c) => html`<option value="${c.id}" ${String(c.id) === String(filterCat) ? html`selected` : ''}>${c.name}</option>`)}</select></label>
      <div class="seg seg-wide" role="radiogroup" aria-label="الطريقة">
        <button type="button" class="on" data-mode="pct" role="radio" aria-checked="true">نسبة ٪</button>
        <button type="button" data-mode="amount" role="radio" aria-checked="false">مبلغ ثابت</button>
        <button type="button" data-mode="clear" role="radio" aria-checked="false">سعر الطاولة</button></div>
      <div class="bulk-out-vals" data-vals>
        <label class="field"><span data-vlabel>نسبة الخصم ٪ (السالب زيادة)</span><input class="input num" name="val" inputmode="decimal" dir="ltr" value="10"></label>
        <label class="field"><span>تقريب السعر إلى</span><select class="input num" name="round">
          ${[1, 5, 10, 25, 50, 100, 250, 500, 1000].map((r) => html`<option value="${r}" ${r === roundStep() ? html`selected` : ''}>${r === 1 ? 'بلا تقريب' : `أقرب ${r}`}</option>`)}</select></label></div>
      <div class="bulk-out-prev" data-prev></div>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-gold" type="submit">تطبيق</button></form>`);
    const f = $('form', m.body);
    const num = () => { const raw = String(f.val.value).trim(); const neg = /^[-−]/.test(raw); const v = parseMoney(raw.replace(/^[-−]/, '')); return v == null || Number.isNaN(v) ? null : neg ? -v : v; };
    const calc = (it, n, rnd) => {
      const u = usd.get(it.id);
      if (u != null && rate) {
        const uo = Math.round((mode === 'pct' ? u * (1 - n / 100) : u - n / rate) * 100) / 100;
        return uo >= 0.01 ? sypPrice(uo, rate) : null;
      }
      const v = Math.ceil(Number(((mode === 'pct' ? it.price * (1 - n / 100) : it.price - n) / rnd).toFixed(6))) * rnd;
      return v > 0 ? v : null;
    };
    function paint() {
      $('.form-error', f).textContent = '';
      f.querySelectorAll('[data-mode]').forEach((b) => { b.classList.toggle('on', b.dataset.mode === mode); b.setAttribute('aria-checked', String(b.dataset.mode === mode)); });
      $('[data-vals]', f).classList.toggle('hidden', mode === 'clear');
      $('[data-vlabel]', f).textContent = mode === 'pct' ? 'نسبة الخصم ٪ (السالب زيادة)' : 'المبلغ المطروح من سعر الطاولة';
      const scope = items.filter((x) => f.cat.value === 'all' || x.category_id === Number(f.cat.value));
      const n = num(), rnd = Number(f.round.value);
      setHTML($('[data-prev]', f), scope.length ? html`<small class="muted">معاينة (${scope.length} صنف)</small><ul>${scope.slice(0, 5).map((it) => {
        const v = mode === 'clear' || n == null ? null : calc(it, n, rnd);
        return html`<li><span>${it.name}</span><span class="bulk-p"><span class="num">${money(it.price)}</span><span aria-label="يصبح">←</span><b class="num">${mode === 'clear' ? 'نفس سعر الطاولة' : n == null ? '—' : v != null ? money(v) : 'يُتخطّى'}</b></span></li>`;
      })}</ul>` : html`<small class="muted">لا أصناف في هذا القسم.</small>`);
    }
    f.addEventListener('click', (e) => { const b = e.target.closest('[data-mode]'); if (b) { mode = b.dataset.mode; paint(); } });
    f.addEventListener('input', paint);
    f.addEventListener('change', paint);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const n = num(), errEl = $('.form-error', f);
      if (mode === 'pct' && (n == null || n < -100 || n > 90 || n === 0)) { errEl.textContent = 'اكتب نسبة بين 1 و90 للخصم، أو بين -1 و-100 للزيادة.'; return; }
      if (mode === 'amount' && (n == null || n <= 0)) { errEl.textContent = 'اكتب المبلغ بالأرقام، أكبر من صفر.'; return; }
      errEl.textContent = '';
      await withBusy(f.querySelector('[type=submit]'), async () => {
        const { data, error } = await sb.rpc('bulk_price_out', { p_category: f.cat.value === 'all' ? null : Number(f.cat.value), p_mode: mode, p_value: mode === 'clear' ? null : n, p_round: Number(f.round.value) });
        if (error) { errEl.textContent = error.code === 'PGRST202' ? 'القاعدة تحتاج ملف التحديث dd_0045.' : errMsg(error); return; }
        m.close();
        toast(mode === 'clear' ? `أُلغي سعر السفري لـ ${data.changed} صنف` : `تغيّر سعر السفري لـ ${data.changed} صنف${data.skipped ? `، وتُخطّي ${data.skipped} لأن سعره يصير صفراً` : ''}`, 'success');
        load();
      });
    });
    paint();
  }

  // ===== تقريب كل أسعار المنيو لأقرب 5 أو 10 (dd_0048: cafe.round_menu_prices) =====
  // الإعداد يبقى محفوظاً: أسعار الدولار القادمة تُقرَّب بنفس الخطوة
  function roundModal() {
    let step = roundStep() === 10 ? 10 : 5;
    const m = openModal('تقريب أسعار المنيو', html`<form novalidate class="bulk-out">
      <p class="muted small">يُقرَّب سعر الطاولة وسعر السفري لكل الأصناف. كل الأسعار تُقرَّب للأعلى، ويُطبَّق الإعداد نفسه على العروض وخصم الفاتورة وسعر السفري وأسعار الدولار عند تغيير سعر الصرف.</p>
      <div class="seg seg-wide" role="radiogroup" aria-label="التقريب">
        <button type="button" data-step="5" role="radio">لأقرب 5</button>
        <button type="button" data-step="10" role="radio">لأقرب 10</button></div>
      <div class="bulk-out-prev" data-prev></div>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-gold" type="submit">تطبيق</button></form>`);
    const f = $('form', m.body);
    const near = (p) => (p > 0 ? Math.max(step, Math.ceil(p / step) * step) : p);
    const next = (it) => {
      const u = usd.get(it.id), uo = usdOut.get(it.id), up = (x) => Math.ceil(Number((x * rate / step).toFixed(6))) * step;
      return { p: u != null && rate ? up(u) : near(Number(it.price)), o: uo != null && rate ? up(uo) : it.price_out == null ? null : near(Number(it.price_out)) };
    };
    function paint() {
      f.querySelectorAll('[data-step]').forEach((b) => { const on = Number(b.dataset.step) === step; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
      const ch = items.map((it) => ({ it, n: next(it) })).filter(({ it, n }) => n.p !== Number(it.price) || n.o !== (it.price_out == null ? null : Number(it.price_out)));
      setHTML($('[data-prev]', f), ch.length ? html`<small class="muted">يتغيّر سعر ${ch.length} صنف من ${items.length}</small><ul>${ch.slice(0, 6).map(({ it, n }) => html`<li><span>${it.name}</span><span class="bulk-p"><span class="num">${money(it.price)}</span><span aria-label="يصبح">←</span><b class="num">${money(n.p)}</b></span></li>`)}</ul>` : html`<small class="muted">كل الأسعار مقرّبة لأقرب ${step} أصلاً.</small>`);
    }
    f.addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (b) { step = Number(b.dataset.step); paint(); } });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('.form-error', f);
      await withBusy(f.querySelector('[type=submit]'), async () => {
        const { data, error } = await sb.rpc('round_menu_prices', { p_step: step });
        if (error) { errEl.textContent = error.code === 'PGRST202' ? 'القاعدة تحتاج ملف التحديث dd_0048.' : errMsg(error); return; }
        m.close();
        setRoundStep(step);
        toast(data.changed ? `قُرِّب سعر ${data.changed} صنف لأقرب ${step}` : `حُفظ التقريب لأقرب ${step}، والأسعار مقرّبة أصلاً`, 'success');
        setStoreStep(step);
        load();
      });
    });
    paint();
  }

  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-import]')) return importModal({ cats, items, linked: { price: usd, out: usdOut }, onDone: load });
    if (e.target.closest('[data-round]')) return roundModal();
    if (e.target.closest('[data-bulkout]')) return bulkOutModal();
    if (e.target.closest('[data-retry]')) return load();
    if (e.target.closest('[data-order]')) return orderModal();
    if (e.target.closest('[data-cancel]')) return reset();
    if (e.target.closest('[data-cats]')) return catsModal();
    if (e.target.closest('[data-cat-status]')) return catStatusModal(cats.find((c) => c.id === Number(filterCat)));
    const card = e.target.closest('[data-item]');
    if (!card) return;
    const it = items.find((x) => x.id === Number(card.dataset.item));
    if (e.target.closest('[data-edit]')) return startEdit(it);
    if (e.target.closest('[data-status]')) return statusModal(it);
    if (e.target.closest('[data-del]')) {
      if (!(await confirmDialog(`حذف «${it.name}» من المنيو؟ الطلبات القديمة بتضل متل ما هي.`, { danger: true, okLabel: 'حذف' }))) return;
      const { error } = await sb.from('menu_items').delete().eq('id', it.id);
      if (error) return toast(errMsg(error), 'error');
      if (editing?.id === it.id) reset();
      toast('انحذف الصنف', 'success'); load();
    }
  });
  el.addEventListener('change', (e) => { if (e.target.matches('[data-filter]')) { filterCat = e.target.value; render(); } });
  // زر «حالة القسم كامل» بيظهر لما تختار قسم
  el.addEventListener('input', (e) => { if (e.target.matches('[data-search]')) { search = e.target.value.trim(); render(); } });
  const live = () => { load(); };
  ctx.menuListeners?.add(live);
  load();
  return () => ctx.menuListeners?.delete(live);
}
