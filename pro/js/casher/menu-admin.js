// إدارة المنيو والمخزون (بترتيب الكاشير المعتاد): فورم الإضافة فوق، والأصناف بطاقات تحتها
import { sb, html, setHTML, $, money, toast, errMsg, withBusy, confirmDialog, openModal, formData, safeUrl } from '../common.js';
import { loadingTpl, errorTpl, emptyTpl, intOr } from './util.js';

export function mount(el, ctx) {
  let cats = [];
  let items = [];
  let filterCat = 'all';
  let search = '';
  let editing = null;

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
      <div class="field"><label for="mi-img">رابط الصورة (اختياري)</label><input class="input" id="mi-img" name="image_url" type="url" dir="ltr" maxlength="500" placeholder="https://..."></div>
      ${ctx.isManager ? html`<label class="check"><input type="checkbox" name="track_stock"> تتبّع الكمية بالمخزون</label>` : ''}
      <button class="btn btn-add" type="submit" data-save>+ إضافة للمنيو</button>
      <p class="form-error" role="alert"></p>
    </form>
    <div class="page-head"><h2>عناصر المنيو الحالية والمخزون</h2>
      <div class="row">
        <input class="input" type="search" data-search placeholder="ابحث عن صنف…" aria-label="بحث عن صنف" style="width:200px">
        <select class="input" data-filter aria-label="القسم" style="width:auto"></select>
      </div></div>
    <div data-list>${loadingTpl()}</div>`);

  const form = $('[data-form]', el);
  const err = $('.form-error', form);
  const list = $('[data-list]', el);
  const field = (n) => form.elements.namedItem(n);

  async function load() {
    const [c, i] = await Promise.all([
      sb.from('categories').select('*').order('sort').order('id'),
      sb.from('menu_items').select('*').order('sort').order('id'),
    ]);
    if (c.error || i.error) { setHTML(list, errorTpl(c.error || i.error)); return; }
    cats = c.data;
    const rank = new Map(cats.map((x, n) => [x.id, n]));
    items = i.data.sort((a, b) => rank.get(a.category_id) - rank.get(b.category_id) || a.sort - b.sort || a.id - b.id);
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
    const shown = items.filter((it) => (filterCat === 'all' || it.category_id === Number(filterCat))
      && (!search || it.name.includes(search) || (it.name_en || '').toLowerCase().includes(search.toLowerCase())));
    setHTML(list, shown.length ? html`<div class="cards">${shown.map((it) => html`
      <article class="tile" data-item="${it.id}">
        <header><b>${it.name}</b><span class="badge ${it.sold_out ? 'badge-danger' : 'badge-ok'}">${it.sold_out ? 'نفد من المخزون' : 'متوفر'}</span></header>
        <p class="muted">القسم: <strong>${cats.find((c) => c.id === it.category_id)?.name ?? '—'}</strong>${it.track_stock ? ` · الكمية: ${it.stock_qty}` : ''}</p>
        <p class="price num">السعر: ${money(it.price)}</p>
        <footer>
          <button class="btn btn-sm ${it.available ? 'btn-warn' : 'btn-ok'}" data-toggle type="button">${it.available ? 'إيقاف' : 'تفعيل'}</button>
          <button class="btn btn-sm btn-soft" data-edit type="button">تعديل ✏️</button>
          <button class="btn btn-sm btn-red" data-del type="button">حذف 🗑️</button>
        </footer>
      </article>`)}</div>` : emptyTpl(items.length ? 'لا توجد نتائج' : 'لا توجد أصناف بعد'));
  }

  function startEdit(it) {
    editing = it;
    field('name').value = it.name;
    field('name_en').value = it.name_en || '';
    field('category_id').value = String(it.category_id);
    field('price').value = it.price;
    field('image_url').value = it.image_url || '';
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
    $('[data-editbar]', el).classList.add('hidden');
    $('[data-save]', el).textContent = '+ إضافة للمنيو';
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = formData(form);
    const row = {
      name: (f.name || '').trim(), name_en: (f.name_en || '').trim() || null,
      category_id: intOr(f.category_id), price: intOr(f.price), image_url: (f.image_url || '').trim() || null,
    };
    if (field('track_stock')) row.track_stock = !!f.track_stock;
    if (!row.name) { err.textContent = 'اكتب اسم الصنف.'; return; }
    if (!row.category_id) { err.textContent = 'اختر القسم.'; return; }
    if (row.price === null || row.price < 0) { err.textContent = 'اكتب سعراً صحيحاً.'; return; }
    if (row.image_url && !safeUrl(row.image_url)) { err.textContent = 'رابط الصورة لازم يبدأ بـ https://'; return; }
    if (!editing) row.sort = Math.max(0, ...items.filter((x) => x.category_id === row.category_id).map((x) => x.sort)) + 1;
    await withBusy($('[data-save]', el), async () => {
      const res = editing ? await sb.from('menu_items').update(row).eq('id', editing.id).select('id') : await sb.from('menu_items').insert(row).select('id');
      if (res.error || !res.data?.length) { err.textContent = res.error ? errMsg(res.error) : 'ما انحفظ. جرّب مرة تانية.'; return; }
      toast(editing ? 'انحفظ التعديل' : 'انضاف الصنف', 'success');
      reset(); load();
    });
  });

  function catsModal() {
    const m = openModal('أقسام المنيو', html`
      <div>${cats.map((c) => html`<form class="row cat-row" data-cat="${c.id}">
        <input class="input" name="name" maxlength="60" value="${c.name}" aria-label="اسم القسم" style="flex:1;min-width:160px">
        <button class="btn btn-sm" type="submit">حفظ</button>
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
    const card = e.target.closest('[data-item]');
    if (!card) return;
    const it = items.find((x) => x.id === Number(card.dataset.item));
    if (e.target.closest('[data-edit]')) return startEdit(it);
    const tg = e.target.closest('[data-toggle]');
    if (tg) {
      return withBusy(tg, async () => {
        const { error } = await sb.rpc('set_item_available', { p_item_id: it.id, p_available: !it.available });
        if (error) { toast(errMsg(error), 'error'); return; }
        toast(it.available ? `«${it.name}» صار «نفد»` : `«${it.name}» متوفر`, 'success'); load();
      });
    }
    if (e.target.closest('[data-del]')) {
      if (!(await confirmDialog(`حذف «${it.name}» من المنيو؟ الطلبات القديمة بتضل متل ما هي.`, { danger: true, okLabel: 'حذف' }))) return;
      const { error } = await sb.from('menu_items').delete().eq('id', it.id);
      if (error) return toast(errMsg(error), 'error');
      if (editing?.id === it.id) reset();
      toast('انحذف الصنف', 'success'); load();
    }
  });
  el.addEventListener('change', (e) => { if (e.target.matches('[data-filter]')) { filterCat = e.target.value; render(); } });
  el.addEventListener('input', (e) => { if (e.target.matches('[data-search]')) { search = e.target.value.trim(); render(); } });
  load();
}
