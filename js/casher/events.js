// إدارة الفعاليات والأمسيات (بترتيب الكاشير المعتاد) — بتظهر داخل الشريط المائل بالمنيو
import { sb, html, setHTML, $, toast, toastError, errMsg, withBusy, confirmDialog, openModal, formData } from '../common.js?v=152';
import { errorTpl, emptyTpl, loadingTpl } from './util.js?v=152';
import { mountTapePanel } from './tape-panel.js?v=152';

const dayOf = (ts) => (ts ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Damascus' }).format(new Date(ts)) : '');
const fields = (ev) => html`
  <div class="field"><label for="ev-title">اسم الفعالية</label><input class="input" id="ev-title" name="title" maxlength="80" value="${ev?.title ?? ''}" placeholder="مثال: سهرة طرب وعود"></div>
  <div class="field"><label for="ev-desc">الوصف / التوقيت</label><input class="input" id="ev-desc" name="description" maxlength="300" value="${ev?.description ?? ''}" placeholder="مثال: الخميس القادم 9:00 مساءً"></div>
  <div class="field"><label for="ev-date">تاريخ الفعالية</label><input class="input" id="ev-date" name="date" type="date" value="${dayOf(ev?.starts_at)}"></div>`;
const toRow = (d) => ({ title: (d.title || '').trim(), description: (d.description || '').trim() || null, starts_at: d.date ? new Date(`${d.date}T12:00:00`).toISOString() : null });

export function mount(el) {
  const tape = document.createElement('div');
  setHTML(el, html`<div class="page-head"><h2>إدارة الفعاليات والأمسيات</h2></div>
    <form class="panel" data-form novalidate>${fields()}<button class="btn btn-add" type="submit">+ إضافة الفعالية</button><p class="form-error" role="alert"></p></form>
    <h3 class="list-title">الفعاليات المسجلة</h3><div data-list>${loadingTpl()}</div>`);
  el.append(tape);
  mountTapePanel(tape);
  const form = $('[data-form]', el);
  const list = $('[data-list]', el);
  let events = [];

  async function load() {
    const { data, error } = await sb.from('events').select('*').order('id', { ascending: false });
    if (error) { setHTML(list, errorTpl(error)); return; }
    events = data;
    setHTML(list, events.length ? html`<div class="cards">${events.map((ev) => html`
      <article class="tile" data-event="${ev.id}">
        <header><b>🎉 ${ev.title}</b><span class="badge ${ev.active ? 'badge-ok' : 'badge-danger'}">${ev.active ? 'ظاهرة' : 'متوقفة'}</span></header>
        <p class="offer-text">${ev.description || '—'}</p>
        ${ev.starts_at ? html`<p class="muted num">${dayOf(ev.starts_at)}</p>` : ''}
        <footer>
          <button class="btn btn-sm ${ev.active ? 'btn-warn' : 'btn-ok'}" data-toggle type="button">${ev.active ? 'إيقاف' : 'تفعيل'}</button>
          <button class="btn btn-sm btn-soft" data-edit type="button">تعديل ✏️</button>
          <button class="btn btn-sm btn-red" data-del type="button">حذف 🗑️</button>
        </footer>
      </article>`)}</div>` : emptyTpl('لا توجد فعاليات مسجلة'));
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('.form-error', form);
    const row = toRow(formData(form));
    if (!row.title) { err.textContent = 'اكتب اسم الفعالية.'; return; }
    await withBusy(form.querySelector('[type=submit]'), async () => {
      const { error } = await sb.from('events').insert(row);
      if (error) { err.textContent = errMsg(error); return; }
      err.textContent = ''; form.reset(); toast('انضافت الفعالية', 'success'); load();
    });
  });

  function editForm(ev) {
    const m = openModal('تعديل الفعالية', html`<form novalidate>${fields(ev)}<p class="form-error" role="alert"></p><button class="btn btn-gold" type="submit">حفظ</button></form>`);
    const f = $('form', m.body);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const row = toRow(formData(f));
      if (!row.title) { $('.form-error', f).textContent = 'اكتب اسم الفعالية.'; return; }
      const { error } = await sb.from('events').update(row).eq('id', ev.id);
      if (error) { $('.form-error', f).textContent = errMsg(error); return; }
      m.close(); toast('تم الحفظ', 'success'); load();
    });
  }

  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-retry]')) return load();
    const card = e.target.closest('[data-event]');
    if (!card) return;
    const ev = events.find((x) => x.id === Number(card.dataset.event));
    if (e.target.closest('[data-edit]')) return editForm(ev);
    if (e.target.closest('[data-toggle]')) {
      const { error } = await sb.from('events').update({ active: !ev.active }).eq('id', ev.id);
      if (error) return toastError(error);
      return load();
    }
    if (e.target.closest('[data-del]')) {
      if (!(await confirmDialog(`حذف الفعالية «${ev.title}»؟`, { danger: true, okLabel: 'حذف' }))) return;
      const { error } = await sb.from('events').delete().eq('id', ev.id);
      if (error) return toastError(error);
      toast('تم الحذف', 'success'); load();
    }
  });
  load();
}
