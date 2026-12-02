// تبويب العروض (المدير)
import { sb, html, setHTML, $, $$, money, toast, toastError, errMsg, withBusy, confirmDialog, openModal, formData, fmtDateTime } from '../common.js?v=139';
import { errorTpl, emptyTpl } from './util.js?v=139';
import { mountTapePanel } from './tape-panel.js?v=139';

/** تحويل timestamptz إلى قيمة datetime-local (بتوقيت المتصفح) */
function toLocalInput(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function mount(el, ctx) {
  const tape = document.createElement('div');
  const body = document.createElement('div');
  setHTML(el, html`<div class="page-head"><h2>إدارة العروض الإعلانية</h2>
    ${ctx.isManager ? html`<button class="btn" data-add type="button">% عرض بخصم</button>` : ''}</div>`);
  const panel = document.createElement('form');
  panel.className = 'panel';
  panel.noValidate = true;
  setHTML(panel, html`<div class="field"><label for="of-new">نص العرض الإعلاني الجديد</label>
      <input class="input" id="of-new" name="title" maxlength="200" placeholder="مثال: خصم 20% على الموهيتو اليوم!"></div>
    <button class="btn btn-add" type="submit">نشر العرض الجديد</button><p class="form-error" role="alert"></p>`);
  el.append(tape, panel, body);
  mountTapePanel(tape);
  let offers = [];
  let cats = [];
  let items = [];

  async function load() {
    const [o, c, i] = await Promise.all([
      sb.from('offers').select('*').order('id', { ascending: false }),
      sb.from('categories').select('id, name').order('sort'),
      sb.from('menu_items').select('id, name, category_id').order('sort').order('id'),
    ]);
    const err = o.error || c.error || i.error;
    if (err) { setHTML(body, errorTpl(err)); return; }
    [offers, cats, items] = [o.data, c.data, i.data];
    render();
  }

  const names = (ids) => ids.map((id) => items.find((x) => x.id === id)?.name).filter(Boolean).join('، ');
  const target = (o) => (o.item_ids?.length ? `الأصناف: ${names(o.item_ids)}`
    : o.item_id ? `الصنف: ${items.find((x) => x.id === o.item_id)?.name ?? '—'}`
    : o.category_id ? `القسم: ${cats.find((x) => x.id === o.category_id)?.name ?? '—'}` : 'كل المنيو')
    + (o.except_ids?.length ? ` · عدا: ${names(o.except_ids)}` : '');
  const value = (o) => o.discount_type === 'percent' ? `${Number(o.discount_value)}%` : money(o.discount_value);
  function liveBadge(o) {
    const now = Date.now();
    if (!o.active) return html`<span class="badge badge-danger">متوقف</span>`;
    if (o.starts_at && new Date(o.starts_at) > now) return html`<span class="badge badge-warn">لم يبدأ</span>`;
    if (o.ends_at && new Date(o.ends_at) <= now) return html`<span class="badge badge-danger">منتهي</span>`;
    return html`<span class="badge badge-ok">فعّال حالياً</span>`;
  }
  const canEdit = (o) => ctx.isManager || o.discount_type === 'none';

  function render() {
    setHTML(body, html`<h3 class="list-title">العروض الحالية والسابقة</h3>
      ${offers.length ? html`<div class="cards">${offers.map((o) => html`
        <article class="tile" data-offer="${o.id}">
          <header><b>${o.discount_type === 'none' ? '📢 عرض إعلاني' : `🏷️ خصم ${value(o)}`}</b><span class="row" style="gap:6px">
            ${o.show_ad === false ? html`<span class="badge badge-gold" title="بيبين على أسعار المنيو بس">🔕 بلا إعلان</span>` : ''}${liveBadge(o)}</span></header>
          <p class="offer-text">${o.title}</p>
          ${o.discount_type === 'none' ? '' : html`<p class="muted">${target(o)}${o.ends_at ? ` · حتى ${fmtDateTime(o.ends_at)}` : ''}</p>`}
          ${canEdit(o) ? html`<footer>
            <button class="btn btn-sm ${o.active ? 'btn-warn' : 'btn-ok'}" data-toggle type="button">${o.active ? 'إيقاف' : 'تفعيل'}</button>
            <button class="btn btn-sm btn-soft" data-edit type="button">تعديل ✏️</button>
            <button class="btn btn-sm btn-red" data-del type="button">حذف 🗑️</button></footer>`
          : html`<p class="muted">عروض الخصم بيتحكم فيها صاحب المحل.</p>`}
        </article>`)}</div>` : emptyTpl('لا توجد عروض مسجلة')}`);
  }

  function editNotice(o) {
    const m = openModal('تعديل الإعلان', html`<form novalidate><div class="field"><label for="of-edit">نص الإعلان</label>
      <input class="input" id="of-edit" name="title" maxlength="200" value="${o.title}"></div><p class="form-error" role="alert"></p>
      <button class="btn btn-gold" type="submit">حفظ</button></form>`);
    const f = $('form', m.body);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = String(formData(f).title || '').trim();
      if (!title) { $('.form-error', f).textContent = 'اكتب نص الإعلان.'; return; }
      const { error } = await sb.from('offers').update({ title }).eq('id', o.id);
      if (error) { $('.form-error', f).textContent = errMsg(error); return; }
      m.close(); toast('تم الحفظ', 'success'); load();
    });
  }

  panel.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('.form-error', panel);
    const title = String(formData(panel).title || '').trim();
    if (!title) { err.textContent = 'اكتب نص العرض.'; return; }
    await withBusy(panel.querySelector('[type=submit]'), async () => {
      const { error } = await sb.from('offers').insert({ title, discount_type: 'none', discount_value: 1 });
      if (error) { err.textContent = errMsg(error); return; }
      err.textContent = ''; panel.reset(); toast('انتشر العرض على المنيو', 'success'); load();
    });
  });

  function form(o = null) {
    let scope = o?.item_ids?.length || o?.item_id ? 'items' : o?.category_id ? 'category' : 'all';
    const inScope = (sc, catId) => items.filter((i) => sc === 'all' || (sc === 'category' && i.category_id === catId)).map((i) => i.id);
    // sel: بوضع «أصناف» = الأصناف المختارة؛ بوضع «قسم» أو «كل المنيو» = الأصناف المشمولة (الباقي مستثنى)
    let sel = new Set(scope === 'items' ? (o?.item_ids || [o.item_id])
      : inScope(scope, o?.category_id ?? cats[0]?.id).filter((id) => !(o?.except_ids || []).includes(id)));
    const m = openModal(o ? 'تعديل العرض' : 'عرض بخصم جديد', html`
      <form novalidate>
        <label class="switch-row"><input type="checkbox" name="show_ad" ${o?.show_ad === false ? '' : html`checked`}>
          <span><b>📢 اعرضه على شريط العروض</b><small class="muted" data-ad-hint></small></span></label>
        <div class="field"><label for="of-title">عنوان العرض <span class="muted" data-title-opt></span></label>
          <input class="input" id="of-title" name="title" maxlength="200" value="${o?.title ?? ''}" placeholder="مثال: خصم 20% على الحلويات"></div>
        <div class="field"><label for="of-desc">وصف (اختياري)</label>
          <input class="input" id="of-desc" name="description" maxlength="300" value="${o?.description ?? ''}"></div>
        <div class="grid-2">
          <div class="field"><label for="of-type">نوع الخصم</label>
            <select class="input" id="of-type" name="discount_type">
              <option value="percent" ${o?.discount_type !== 'fixed' ? html`selected` : ''}>نسبة %</option>
              <option value="fixed" ${o?.discount_type === 'fixed' ? html`selected` : ''}>مبلغ ثابت</option></select></div>
          <div class="field"><label for="of-val">القيمة</label>
            <input class="input num" id="of-val" name="discount_value" type="number" min="1" step="1" inputmode="numeric" required value="${o ? Number(o.discount_value) : ''}"></div>
        </div>
        <div class="field"><label>يُطبَّق على</label>
          <div class="seg seg-wide" data-scope-seg>
            <button type="button" data-scope="all">كل المنيو</button>
            <button type="button" data-scope="category">قسم</button>
            <button type="button" data-scope="items">أصناف بختارها</button></div></div>
        <div class="field" data-cat-field><label for="of-cat">القسم</label>
          <select class="input" id="of-cat" name="category_id">${cats.map((c) => html`<option value="${c.id}" ${o?.category_id === c.id ? html`selected` : ''}>${c.name}</option>`)}</select></div>
        <div class="field">
          <div class="row" style="justify-content:space-between;margin-bottom:6px"><label style="margin:0" data-pick-title></label><span class="muted num" data-picked></span></div>
          <div class="row" style="gap:6px;margin-bottom:6px">
            <input class="input" type="search" data-pick-search placeholder="🔍 دوّر على صنف…" style="flex:1">
            <button class="btn btn-sm" type="button" data-pick-all>تحديد الكل</button>
            <button class="btn btn-sm btn-ghost" type="button" data-pick-none>إلغاء الكل</button></div>
          <div class="items-pick" data-pick></div>
          <p class="muted" style="font-size:12px;margin-top:6px" data-pick-hint></p></div>
        <div class="grid-2">
          <div class="field"><label for="of-start">يبدأ (اختياري)</label>
            <input class="input" id="of-start" name="starts_at" type="datetime-local" value="${toLocalInput(o?.starts_at)}"></div>
          <div class="field"><label for="of-end">ينتهي (اختياري)</label>
            <input class="input" id="of-end" name="ends_at" type="datetime-local" value="${toLocalInput(o?.ends_at)}"></div>
        </div>
        <label class="check" style="margin-bottom:12px"><input type="checkbox" name="active" ${o?.active === false ? '' : html`checked`}> العرض مفعّل</label>
        <p class="form-error" role="alert"></p>
        <button class="btn btn-gold" type="submit">حفظ</button>
      </form>`);
    const f = $('form', m.body);
    const err = $('.form-error', f);
    const catId = () => Number(f.elements.category_id.value);
    let q = '';

    // الأصناف مجمّعة حسب القسم، مع مربع «كل القسم»
    function paintPick() {
      const groups = cats.filter((c) => scope !== 'category' || c.id === catId())
        .map((c) => ({ c, list: items.filter((i) => i.category_id === c.id) })).filter((g) => g.list.length);
      setHTML($('[data-pick]', f), html`${groups.map(({ c, list }) => {
        const shown = list.filter((i) => !q || i.name.includes(q));
        if (!shown.length) return '';
        const on = list.filter((i) => sel.has(i.id)).length;
        return html`<div class="pick-group">
          <label class="check pick-head"><input type="checkbox" data-group="${c.id}" ${on === list.length ? html`checked` : ''}>
            <b>${c.name}</b> <span class="muted num">(${on}/${list.length})</span></label>
          ${shown.map((i) => html`<label class="check"><input type="checkbox" data-item="${i.id}" ${sel.has(i.id) ? html`checked` : ''}> ${i.name}</label>`)}
        </div>`;
      })}`);
      $$('[data-group]', f).forEach((x) => {
        const list = items.filter((i) => i.category_id === Number(x.dataset.group));
        const on = list.filter((i) => sel.has(i.id)).length;
        x.indeterminate = on > 0 && on < list.length;
      });
      const total = scope === 'items' ? null : inScope(scope, catId()).length;
      $('[data-pick-title]', f).textContent = scope === 'items' ? 'الأصناف المختارة' : 'الأصناف المشمولة بالخصم';
      $('[data-picked]', f).textContent = scope === 'items' ? `(${sel.size})` : `(${sel.size} من ${total})`;
      $('[data-pick-hint]', f).textContent = scope === 'items' ? 'علّم الأصناف اللي عليها الخصم، أو علّم قسم كامل من عنوانه.'
        : 'كل الأصناف معلّمة. شيل الإشارة عن أي صنف بدك تستثنيه من الخصم.';
    }
    function paintScope() {
      $$('[data-scope]', f).forEach((b) => b.classList.toggle('on', b.dataset.scope === scope));
      $('[data-cat-field]', f).classList.toggle('hidden', scope !== 'category');
      paintPick();
    }
    function paintAd() {
      const ad = f.elements.show_ad.checked;
      $('[data-ad-hint]', f).textContent = ad ? 'العنوان بيطلع على الشريط، والخصم على الأسعار.' : 'الخصم بيبين على أسعار المنيو بس، بدون إعلان على الشريط.';
      $('[data-title-opt]', f).textContent = ad ? '' : '(اختياري — للكاشير بس)';
    }
    const resetSel = () => { sel = new Set(scope === 'items' ? [] : inScope(scope, catId())); };

    f.addEventListener('click', (e) => {
      const sc = e.target.closest('[data-scope]');
      if (sc && sc.dataset.scope !== scope) { scope = sc.dataset.scope; resetSel(); paintScope(); return; }
      const visible = () => $$('[data-item]', f).map((x) => Number(x.dataset.item));
      if (e.target.closest('[data-pick-all]')) { visible().forEach((id) => sel.add(id)); paintPick(); }
      if (e.target.closest('[data-pick-none]')) { visible().forEach((id) => sel.delete(id)); paintPick(); }
    });
    f.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.item) { if (t.checked) sel.add(Number(t.dataset.item)); else sel.delete(Number(t.dataset.item)); paintPick(); }
      else if (t.dataset.group) { items.filter((i) => i.category_id === Number(t.dataset.group)).forEach((i) => (t.checked ? sel.add(i.id) : sel.delete(i.id))); paintPick(); }
      else if (t.name === 'category_id') { resetSel(); paintPick(); }
      else if (t.name === 'show_ad') paintAd();
    });
    $('[data-pick-search]', f).addEventListener('input', (e) => { q = e.target.value.trim(); paintPick(); });
    paintScope(); paintAd();

    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(f);
      const val = Number(d.discount_value);
      const showAd = !!d.show_ad;
      const ids = [...sel];
      const except = scope === 'items' ? [] : inScope(scope, catId()).filter((id) => !sel.has(id));
      const row = {
        title: (d.title || '').trim(),
        description: (d.description || '').trim() || null,
        discount_type: d.discount_type,
        discount_value: val,
        category_id: scope === 'category' ? catId() : null,
        item_id: null,
        item_ids: scope === 'items' ? ids : null,
        except_ids: except.length ? except : null,
        show_ad: showAd,
        starts_at: d.starts_at ? new Date(d.starts_at).toISOString() : null,
        ends_at: d.ends_at ? new Date(d.ends_at).toISOString() : null,
        active: !!d.active,
      };
      if (!(val > 0)) { err.textContent = 'قيمة الخصم يجب أن تكون أكبر من صفر.'; return; }
      if (row.discount_type === 'percent' && val > 100) { err.textContent = 'النسبة لا تتجاوز 100%.'; return; }
      if (row.starts_at && row.ends_at && row.ends_at <= row.starts_at) { err.textContent = 'تاريخ النهاية يجب أن يكون بعد البداية.'; return; }
      if (scope === 'category' && !row.category_id) { err.textContent = 'اختر قسماً.'; return; }
      if (!sel.size) { err.textContent = 'اختر صنف واحد على الأقل.'; return; }
      if (ids.length > 200 || except.length > 200) { err.textContent = 'عدد الأصناف كبير. اختر «قسم» أو «كل المنيو» واستثني الباقي.'; return; }
      if (!row.title) {
        if (showAd) { err.textContent = 'اكتب عنوان العرض (هو اللي بيطلع على الشريط).'; return; }
        const where = scope === 'items' ? (ids.length === 1 ? names(ids) : `${ids.length} أصناف`)
          : scope === 'category' ? cats.find((c) => c.id === catId())?.name : 'كل المنيو';
        row.title = `خصم ${value(row)} على ${where}`.slice(0, 200);
      }
      await withBusy(f.querySelector('[type=submit]'), async () => {
        const { error } = o ? await sb.from('offers').update(row).eq('id', o.id) : await sb.from('offers').insert(row);
        if (error) { err.textContent = /except_ids|show_ad/.test(error.message || '') ? 'القاعدة بدها ملف التحديث dd_0024.' : errMsg(error); return; }
        m.close(); toast(showAd ? 'تم حفظ العرض' : 'تم حفظ الخصم (بدون إعلان)', 'success'); load();
      });
    });
  }

  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-retry]')) return load();
    if (e.target.closest('[data-add]')) return form();
    const card = e.target.closest('[data-offer]');
    if (!card) return;
    const o = offers.find((x) => x.id === Number(card.dataset.offer));
    if (e.target.closest('[data-edit]')) return o.discount_type === 'none' ? editNotice(o) : form(o);
    if (e.target.closest('[data-toggle]')) {
      const { error } = await sb.from('offers').update({ active: !o.active }).eq('id', o.id);
      if (error) return toastError(error);
      return load();
    }
    if (e.target.closest('[data-del]')) {
      if (!(await confirmDialog(`حذف العرض «${o.title}»؟`, { danger: true, okLabel: 'حذف' }))) return;
      const { error } = await sb.from('offers').delete().eq('id', o.id);
      if (error) return toastError(error);
      toast('تم حذف العرض', 'success'); load();
    }
  });

  load();
}
