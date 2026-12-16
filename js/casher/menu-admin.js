// إدارة المنيو والمخزون (بترتيب الكاشير المعتاد): فورم الإضافة فوق، والأصناف بطاقات تحتها
import { sb, html, setHTML, $, money, toast, errMsg, withBusy, confirmDialog, openModal, formData, safeUrl } from '../common.js?v=164';
import { loadingTpl, errorTpl, emptyTpl, intOr } from './util.js?v=164';
import { search as fuzzy } from '../search.js?v=164';
import { sypPrice, parseMoney } from './fx.js?v=164';
import { arrange } from '../menu-order.js?v=164';

export function mount(el, ctx) {
  let cats = [];
  let items = [];
  let filterCat = 'all';
  let search = '';
  let editing = null;
  let usd = new Map();   // لصاحب المحل فقط
  let rate = 0;          // 0 = ميزة الدولار مو متاحة

  setHTML(el, html`
    <div class="page-head"><h2>إضافة / تعديل عنصر في المنيو</h2>
      <button class="btn" data-cats type="button">🗂️ الأقسام</button></div>
    <div class="edit-bar hidden" data-editbar role="status"><span>✏️ عم تعدّل: <strong data-editname></strong></span>
      <button type="button" class="btn btn-sm" data-cancel>إلغاء التعديل</button></div>
    <form class="panel" data-form novalidate>
      <div class="field"><label for="mi-name">اسم الصنف</label><input class="input" id="mi-name" name="name" maxlength="80" placeholder="مثال: سبانيش لاتيه"></div>
      <div class="field"><label for="mi-en">الاسم بالإنكليزي</label><input class="input" id="mi-en" name="name_en" maxlength="80" dir="ltr" placeholder="Spanish Latte"></div>
      <div class="field"><label for="mi-cat">القسم</label><select class="input" id="mi-cat" name="category_id"></select></div>
      <div class="field"><label for="mi-price">السعر</label><input class="input num" id="mi-price" name="price" type="number" min="0" step="1" inputmode="numeric" placeholder="مثال: 250"></div>
      <div class="field hidden" data-usdfield><label for="mi-usd">السعر بالدولار (اختياري)</label><input class="input num" id="mi-usd" name="usd" inputmode="decimal" dir="ltr" autocomplete="off" placeholder="2.5"></div>
      <div class="field"><label for="mi-img">صورة الصنف (اختياري)</label>
        <div class="photo-pick">
          <img class="photo-prev hidden" data-photo-prev alt="صورة الصنف">
          <div class="photo-actions">
            <label class="btn btn-soft photo-btn">اختر صورة من المعرض<input type="file" accept="image/*" data-photo hidden></label>
            <button class="btn btn-sm hidden" type="button" data-photo-clear>إزالة الصورة</button>
            <small class="muted" data-photo-msg role="status"></small>
          </div>
        </div>
        <input class="input photo-url" id="mi-img" name="image_url" type="url" dir="ltr" maxlength="500" placeholder="أو ألصق رابط صورة https://..."></div>
      <button class="btn btn-add" type="submit" data-save>+ إضافة للمنيو</button>
      <p class="form-error" role="alert"></p>
    </form>
    <div class="page-head"><h2>عناصر المنيو الحالية والمخزون</h2>
      <div class="row">
        <input class="input" type="search" data-search placeholder="ابحث عن صنف…" aria-label="بحث عن صنف" style="width:200px">
        <select class="input" data-filter aria-label="القسم" style="width:auto"></select>
        <button class="btn hidden" data-cat-status type="button">حالة القسم كامل ▾</button>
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
      return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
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
      const name = `items/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const up = await sb.storage.from('menu-assets').upload(name, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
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
    if (ctx.isManager) {
      const [f, u] = await Promise.all([sb.from('fx_settings').select('usd_rate').maybeSingle(), sb.from('item_usd').select('item_id, usd')]);
      rate = f.error || u.error ? 0 : Number(f.data?.usd_rate || 0);
      usd = new Map((u.data || []).map((x) => [x.item_id, Number(x.usd)]));
      $('[data-usdfield]', el).classList.toggle('hidden', !rate);
    }
    const rank = new Map(cats.map((x, n) => [x.id, n]));
    const ordered = i.data.sort((a, b) => rank.get(a.category_id) - rank.get(b.category_id) || a.sort - b.sort || a.id - b.id);
    items = [...cats.map((c) => c.id), ...new Set(ordered.map((x) => x.category_id))].filter((v, n, a) => a.indexOf(v) === n)
      .flatMap((cid) => arrange(ordered.filter((x) => x.category_id === cid)));   // المتشابه جنب بعض متل المنيو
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
        <p class="muted">القسم: <strong>${cats.find((c) => c.id === it.category_id)?.name ?? '—'}</strong>${it.track_stock ? ` · الكمية: ${it.stock_qty}` : ''}</p>
        <p class="price num">السعر: ${money(it.price)}${usd.has(it.id) ? html` <span class="badge badge-gold" dir="ltr">${usd.get(it.id)} $</span>` : ''}</p>
        <footer>
          <button class="btn btn-sm ${it.available ? 'btn-warn' : 'btn-ok'}" data-status type="button">الحالة ▾</button>
          <button class="btn btn-sm btn-soft" data-edit type="button">تعديل ✏️</button>
          <button class="btn btn-sm btn-red" data-del type="button">حذف 🗑️</button>
        </footer>
      </article>`)}</div>` : emptyTpl(items.length ? 'لا توجد نتائج' : 'لا توجد أصناف بعد'));
  }

  function statusBadge(it) {
    if (it.hidden) return html`<span class="badge">🙈 مخفي</span>`;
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
      ${opt('on', '✅ متوفر', 'بينطلب عادي')}
      ${opt('out', '⛔ نفد', 'بيظهر بالمنيو ومكتوب عليه «نفد»')}
      ${opt('soon', '⏳ قريبًا', 'بيظهر بالمنيو ومكتوب عليه «قريبًا»')}
      ${opt('custom', '✏️ حالة بكتبها أنا', 'متل: «بعد الساعة ٦» أو «موسمي»')}
      <input class="input" name="label" maxlength="30" placeholder="اكتب الحالة (٣٠ حرف)" value="${cur === 'custom' ? it.off_label : ''}" style="margin:-4px 0 10px">
      ${opt('hidden', '🙈 مخفي', 'ما بيظهر للزبون أبدًا')}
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
    field('category_id').value = String(it.category_id);
    field('price').value = it.price;
    field('image_url').value = it.image_url || '';
    photoMsg.textContent = ''; paintPhoto();
    field('usd').value = usd.get(it.id) ?? '';
    paintUsd();
    if (field('track_stock')) field('track_stock').checked = !!it.track_stock;
    err.textContent = '';
    $('[data-editname]', el).textContent = it.name;
    $('[data-editbar]', el).classList.remove('hidden');
    $('[data-save]', el).textContent = '✓ حفظ التعديل';
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    field('price').focus({ preventScroll: true });
  }
  function reset() {
    editing = null;
    form.reset(); err.textContent = '';
    photoMsg.textContent = ''; paintPhoto();
    paintUsd();
    $('[data-editbar]', el).classList.add('hidden');
    $('[data-save]', el).textContent = '+ إضافة للمنيو';
  }

  // إذا انكتب سعر بالدولار، خانة الليرة بتنحسب لحالها
  function paintUsd() {
    const v = rate ? parseMoney(field('usd').value) : null;
    field('price').readOnly = v > 0;
    if (v > 0) field('price').value = sypPrice(v, rate);
  }
  field('usd').addEventListener('input', paintUsd);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (uploading) { err.textContent = 'انتظر حتى ينتهي رفع الصورة.'; return; }
    const f = formData(form);
    const row = {
      name: (f.name || '').trim(), name_en: (f.name_en || '').trim() || null,
      category_id: intOr(f.category_id), price: intOr(f.price), image_url: (f.image_url || '').trim() || null,
    };
    if (field('track_stock')) row.track_stock = !!f.track_stock;
    const dollars = rate ? parseMoney(f.usd) : null;
    if (Number.isNaN(dollars) || dollars === 0) { err.textContent = 'السعر بالدولار رقم أكبر من صفر، أو اترك الخانة فاضية.'; return; }
    if (!row.name) { err.textContent = 'اكتب اسم الصنف.'; return; }
    if (!row.category_id) { err.textContent = 'اختر القسم.'; return; }
    if (row.price === null || row.price < 0) { err.textContent = 'اكتب سعراً صحيحاً.'; return; }
    if (row.image_url && !safeUrl(row.image_url)) { err.textContent = 'رابط الصورة لازم يبدأ بـ https://'; return; }
    if (!editing) row.sort = Math.max(0, ...items.filter((x) => x.category_id === row.category_id).map((x) => x.sort)) + 1;
    await withBusy($('[data-save]', el), async () => {
      const linked = editing && usd.has(editing.id);
      if (linked && dollars === null) {   // فك الربط أولاً حتى ينقبل السعر اليدوي
        const off = await sb.rpc('set_item_usd', { p_item: editing.id, p_usd: null });
        if (off.error) { err.textContent = errMsg(off.error); return; }
      }
      const data = { ...row };
      if (editing && dollars !== null) delete data.price;   // السعر بيحسبه السيرفر
      const res = editing ? await sb.from('menu_items').update(data).eq('id', editing.id).select('id') : await sb.from('menu_items').insert(data).select('id');
      if (res.error || !res.data?.length) { err.textContent = res.error ? errMsg(res.error) : 'ما انحفظ. جرّب مرة تانية.'; return; }
      if (dollars !== null) {
        const set = await sb.rpc('set_item_usd', { p_item: res.data[0].id, p_usd: dollars });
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

  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-retry]')) return load();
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
