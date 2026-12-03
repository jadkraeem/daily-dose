// إدارة الطاولات ورموز QR (الكاشير وصاحب المحل). حذف طاولة ما بيمسح طلباتها القديمة
import { sb, html, setHTML, $, raw, toast, errMsg, withBusy, confirmDialog, formData } from '../common.js?v=144';
import { loadingTpl, errorTpl, emptyTpl, printTpl, intOr } from './util.js?v=144';

export function tableUrl(n) {
  const u = new URL('index.html', location.href);
  u.search = `?table=${n === 'takeaway' ? 'takeaway' : Number(n)}`;
  u.hash = '';
  return u.href;
}

/** SVG رمز QR — يُولَّد محلياً من رابط نبنيه نحن (رقم صحيح فقط) */
function qrSvg(n) {
  const qr = window.qrcode(0, 'M');
  qr.addData(tableUrl(n));
  qr.make();
  return raw(qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true }));
}
const sheet = (list) => html`<div class="qr-print">${list.map((t) => html`<div>${qrSvg(t.number)}<b>Daily Dose · طاولة ${t.number}</b><span>امسح الرمز للطلب</span></div>`)}</div>`;

export function mount(el) {
  let tables = [];
  setHTML(el, html`
    <div class="page-head"><h2>إدارة طاولات الكافتيريا</h2>
      <button class="btn" data-print-all type="button">🖨 طباعة كل الرموز</button></div>
    <form class="panel" data-form novalidate>
      <div class="field"><label for="tb-num">رقم الطاولة الجديدة</label><input class="input num" id="tb-num" name="number" type="number" min="1" max="999" step="1" inputmode="numeric"></div>
      <button class="btn btn-add" type="submit">+ إضافة طاولة</button>
      <p class="form-error" role="alert"></p>
    </form>
    <div data-list>${loadingTpl()}</div>`);
  const form = $('[data-form]', el);
  const list = $('[data-list]', el);

  async function load() {
    const { data, error } = await sb.from('cafe_tables').select('*').order('number');
    if (error) { setHTML(list, errorTpl(error)); return; }
    tables = data;
    $('#tb-num', el).placeholder = `مثال: ${Math.max(0, ...tables.map((t) => t.number)) + 1}`;
    setHTML(list, html`<div class="cards">
      <article class="tile qr-tile" data-takeaway>
        <header><b>🥡 سفري</b><span class="badge badge-gold">للكاشير</span></header>
        <div class="qr-box">${qrSvg('takeaway')}</div>
        <p class="muted" style="font-size:12px">حطه عند الكاشير: الزبون بيطلب ويكتب اسمه ورقمه.</p>
        <footer><button class="btn btn-sm btn-soft" data-print-takeaway type="button">🖨 طباعة</button></footer>
      </article>
      ${tables.map((t) => html`
      <article class="tile qr-tile ${t.active ? '' : 'off'}" data-table="${t.id}">
        <header><b>🪑 طاولة ${t.number}</b>${t.active ? '' : html`<span class="badge badge-danger">متوقفة</span>`}</header>
        <div class="qr-box">${qrSvg(t.number)}</div>
        <a class="muted qr-link" dir="ltr" href="${tableUrl(t.number)}" target="_blank" rel="noopener">${tableUrl(t.number)}</a>
        <footer>
          <button class="btn btn-sm btn-soft" data-print type="button">🖨 طباعة</button>
          <button class="btn btn-sm ${t.active ? 'btn-warn' : 'btn-ok'}" data-toggle type="button">${t.active ? 'إيقاف' : 'تفعيل'}</button>
          <button class="btn btn-sm btn-red" data-del type="button">حذف 🗑️</button>
        </footer>
      </article>`)}</div>
      ${tables.length ? '' : emptyTpl('لا توجد طاولات', 'أضف طاولاتك لتطلع رموز QR.')}`);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('.form-error', form);
    const n = intOr(formData(form).number);
    if (!n || n < 1 || n > 999) { err.textContent = 'رقم الطاولة بين 1 و 999.'; return; }
    await withBusy(form.querySelector('[type=submit]'), async () => {
      const { error } = await sb.from('cafe_tables').insert({ number: n });
      if (error) { err.textContent = error.code === '23505' ? 'في طاولة بهالرقم.' : errMsg(error); return; }
      err.textContent = ''; form.reset(); toast(`انضافت طاولة ${n}`, 'success'); load();
    });
  });

  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-retry]')) return load();
    if (e.target.closest('[data-print-all]')) return printTpl(sheet(tables.filter((t) => t.active)));
    if (e.target.closest('[data-print-takeaway]')) {
      return printTpl(html`<div class="qr-print"><div>${qrSvg('takeaway')}<b>Daily Dose · سفري</b><span>امسح الرمز واطلب، وبتستلم من الكاشير</span></div></div>`);
    }
    const card = e.target.closest('[data-table]');
    if (!card) return;
    const t = tables.find((x) => x.id === Number(card.dataset.table));
    if (e.target.closest('[data-print]')) return printTpl(sheet([t]));
    if (e.target.closest('[data-toggle]')) {
      const { error } = await sb.from('cafe_tables').update({ active: !t.active }).eq('id', t.id);
      if (error) return toast(errMsg(error), 'error');
      return load();
    }
    if (e.target.closest('[data-del]')) {
      if (!(await confirmDialog(`حذف طاولة ${t.number}؟ طلباتها القديمة وتقاريرها بتضل متل ما هي.`, { danger: true, okLabel: 'حذف' }))) return;
      const { error } = await sb.from('cafe_tables').delete().eq('id', t.id);
      if (error) return toast(errMsg(error), 'error');
      toast(`انحذفت طاولة ${t.number}`, 'success'); load();
    }
  });
  load();
}
