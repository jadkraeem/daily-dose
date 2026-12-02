// تبويب العروض (المدير)
import { sb, html, setHTML, $, money, toast, toastError, errMsg, withBusy, confirmDialog, openModal, formData, fmtDateTime } from '../common.js?v=135';
import { errorTpl, emptyTpl } from './util.js?v=135';
import { mountTapePanel } from './tape-panel.js?v=135';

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
      sb.from('menu_items').select('id, name').order('name'),
    ]);
    const err = o.error || c.error || i.error;
    if (err) { setHTML(body, errorTpl(err)); return; }
    [offers, cats, items] = [o.data, c.data, i.data];
    render();
  }

  const target = (o) => o.item_ids?.length ? `الأصناف: ${o.item_ids.map((id) => items.find((x) => x.id === id)?.name).filter(Boolean).join('، ')}`
    : o.item_id ? `الصنف: ${items.find((x) => x.id === o.item_id)?.name ?? '—'}`
    : o.category_id ? `القسم: ${cats.find((x) => x.id === o.category_id)?.name ?? '—'}` : 'كل المنيو';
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
          <header><b>${o.discount_type === 'none' ? '📢 عرض إعلاني' : `🏷️ خصم ${value(o)}`}</b>${liveBadge(o)}</header>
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
    const scope = o?.item_ids?.length || o?.item_id ? 'items' : o?.category_id ? 'category' : 'all';
    const chosen = new Set(o?.item_ids || (o?.item_id ? [o.item_id] : []));
    const m = openModal(o ? 'تعديل العرض' : 'عرض جديد', html`
      <form novalidate>
        <div class="field"><label for="of-title">عنوان العرض</label>
          <input class="input" id="of-title" name="title" maxlength="200" required value="${o?.title ?? ''}"></div>
        <div class="field"><label for="of-desc">وصف (اختياري)</label>
          <input class="input" id="of-desc" name="description" maxlength="300" value="${o?.description ?? ''}"></div>
        <div class="grid-2">
          <div class="field"><label for="of-type">نوع الخصم</label>
            <select class="input" id="of-type" name="discount_type">
              <option value="percent" ${o?.discount_type !== 'fixed' ? html`selected` : ''}>نسبة %</option>
              <option value="fixed" ${o?.discount_type === 'fixed' ? html`selected` : ''}>مبلغ ثابت</option>
              <option value="none" ${o?.discount_type === 'none' ? html`selected` : ''}>إعلان بدون خصم</option></select></div>
          <div class="field ${o?.discount_type === 'none' ? 'hidden' : ''}" data-val><label for="of-val">القيمة</label>
            <input class="input" id="of-val" name="discount_value" type="number" min="1" step="1" required value="${o ? Number(o.discount_value) : ''}"></div>
        </div>
        <div class="field"><label for="of-scope">يُطبَّق على</label>
          <select class="input" id="of-scope" name="scope">
            <option value="all" ${scope === 'all' ? html`selected` : ''}>كل المنيو</option>
            <option value="category" ${scope === 'category' ? html`selected` : ''}>قسم محدد</option>
            <option value="items" ${scope === 'items' ? html`selected` : ''}>صنف أو أكتر</option></select></div>
        <div class="field ${scope === 'category' ? '' : 'hidden'}" data-for="category"><label for="of-cat">القسم</label>
          <select class="input" id="of-cat" name="category_id">${cats.map((c) => html`<option value="${c.id}" ${o?.category_id === c.id ? html`selected` : ''}>${c.name}</option>`)}</select></div>
        <div class="field ${scope === 'items' ? '' : 'hidden'}" data-for="items"><label>الأصناف <span class="muted num" data-picked>(${chosen.size})</span></label>
          <input class="input" type="search" data-pick-search placeholder="🔍 دوّر على صنف…" style="margin-bottom:6px">
          <div class="items-pick">${items.map((i) => html`<label class="check" data-pick-name="${i.name}"><input type="checkbox" name="item" value="${i.id}" ${chosen.has(i.id) ? html`checked` : ''}> ${i.name}</label>`)}</div></div>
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
    $('#of-type', f).addEventListener('change', (e) => { $('[data-val]', f).classList.toggle('hidden', e.target.value === 'none'); });
    $('#of-scope', f).addEventListener('change', (e) => {
      f.querySelectorAll('[data-for]').forEach((d) => d.classList.toggle('hidden', d.dataset.for !== e.target.value));
    });
    const picked = () => [...f.querySelectorAll('[name=item]:checked')].map((x) => Number(x.value));
    f.addEventListener('change', (e) => { if (e.target.name === 'item') $('[data-picked]', f).textContent = `(${picked().length})`; });
    $('[data-pick-search]', f).addEventListener('input', (e) => {
      const q = e.target.value.trim();
      f.querySelectorAll('[data-pick-name]').forEach((x) => x.classList.toggle('hidden', !!q && !x.dataset.pickName.includes(q)));
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(f);
      const ids = picked();
      const val = d.discount_type === 'none' ? 1 : Number(d.discount_value);
      const row = {
        title: (d.title || '').trim(),
        description: (d.description || '').trim() || null,
        discount_type: d.discount_type,
        discount_value: val,
        category_id: d.scope === 'category' ? Number(d.category_id) : null,
        item_id: null,
        item_ids: d.scope === 'items' ? ids : null,
        starts_at: d.starts_at ? new Date(d.starts_at).toISOString() : null,
        ends_at: d.ends_at ? new Date(d.ends_at).toISOString() : null,
        active: !!d.active,
      };
      if (!row.title) { err.textContent = 'عنوان العرض مطلوب.'; return; }
      if (!(val > 0)) { err.textContent = 'قيمة الخصم يجب أن تكون أكبر من صفر.'; return; }
      if (row.discount_type === 'percent' && val > 100) { err.textContent = 'النسبة لا تتجاوز 100%.'; return; }
      if (row.starts_at && row.ends_at && row.ends_at <= row.starts_at) { err.textContent = 'تاريخ النهاية يجب أن يكون بعد البداية.'; return; }
      if (d.scope === 'category' && !row.category_id) { err.textContent = 'اختر قسماً.'; return; }
      if (d.scope === 'items' && !ids.length) { err.textContent = 'اختر صنف واحد على الأقل.'; return; }
      await withBusy(f.querySelector('[type=submit]'), async () => {
        const { error } = o ? await sb.from('offers').update(row).eq('id', o.id) : await sb.from('offers').insert(row);
        if (error) { err.textContent = errMsg(error); return; }
        m.close(); toast('تم حفظ العرض', 'success'); load();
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
