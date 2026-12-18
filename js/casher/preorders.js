// الطلبات المسبقة والتوصيل (dd_0055): طلب بموعد تسليم، استلام أو توصيل بعنوان، ومجموع وعربون.
// العربون النقدي يدخل صندوق الوردية المفتوحة، ويُخصم منه عند التسليم لأن الفاتورة الكاملة تُسجَّل من شاشة البيع.
import { sb, html, setHTML, $, money, toast, errMsg, withBusy, confirmDialog, openModal, formData } from '../common.js?v=189';
import { errorTpl, emptyTpl, loadingTpl, intOr } from './util.js?v=189';
import { printThermal } from './thermal.js?v=189';

const TZ = 'Asia/Damascus';
const ymd = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
const hm = (ts) => new Intl.DateTimeFormat('ar-SY-u-nu-latn', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(ts));
const hm24 = (ts) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(ts));
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dayName = (s) => { const t = ymd(new Date()); return s === t ? 'اليوم' : s === addDays(t, 1) ? 'غداً'
  : new Intl.DateTimeFormat('ar-SY-u-nu-latn', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${s}T12:00:00Z`)); };
const STATUS = { new: ['جديد', 'badge-warn'], ready: ['جاهز', 'badge-gold'], done: ['سُلِّم', 'badge-ok'], cancelled: ['ملغى', 'badge-danger'] };
const VIEWS = [['today', 'اليوم'], ['tomorrow', 'غداً'], ['week', '7 أيام'], ['month', '30 يوماً']];
const isOpen = (p) => p.status === 'new' || p.status === 'ready';

const ticketTpl = (p) => html`<div class="receipt">
  <h1>${p.delivery ? 'طلب توصيل' : 'طلب مسبق'} #${p.id}</h1>
  <p class="center">${dayName(ymd(new Date(p.due_at)))} · ${hm(p.due_at)}</p><hr>
  <div class="line"><span>الزبون</span><span>${p.customer_name}</span></div>
  ${p.phone ? html`<div class="line"><span>الجوال</span><span dir="ltr">${p.phone}</span></div>` : ''}
  ${p.delivery ? html`<p>العنوان: ${p.address}</p>` : ''}<hr>
  <p><b>${p.details}</b></p>${p.note ? html`<p class="note">${p.note}</p>` : ''}
  ${p.total > 0 ? html`<hr><div class="line"><span>المجموع</span><span>${money(p.total)}</span></div>
    <div class="line"><span>العربون</span><span>${money(p.deposit)}</span></div>
    <div class="line total"><span>الباقي</span><span>${money(p.total - p.deposit)}</span></div>` : ''}</div>`;

export function mount(el, ctx) {
  let view = 'week', closed = false, data = null, seq = 0;
  setHTML(el, html`
    <div class="page-head"><div><h2>الطلبات المسبقة والتوصيل</h2><p class="muted">طلبات بموعد تسليم، مع العنوان والعربون.</p></div>
      <button class="btn btn-gold" type="button" data-new>+ طلب مسبق</button></div>
    <div class="res-days" data-views></div><div data-list>${loadingTpl()}</div>`);
  const list = $('[data-list]', el);

  async function load() {
    const n = ++seq, t = ymd(new Date());
    const [from, to] = view === 'today' ? [t, t] : view === 'tomorrow' ? [addDays(t, 1), addDays(t, 1)] : [t, addDays(t, view === 'week' ? 7 : 30)];
    const { data: d, error } = await sb.rpc('preorders_list', { p_from: from, p_to: to });
    if (n !== seq || !el.isConnected) return;
    if (error) { setHTML(list, errorTpl(error)); return; }
    data = d; render();
  }

  function card(p) {
    const late = isOpen(p) && Date.parse(p.due_at) < Date.now();
    const [label, cls] = late ? ['متأخر', 'badge-danger'] : STATUS[p.status];
    return html`<article class="tile pre-item ${isOpen(p) ? '' : 'is-off'}" data-id="${p.id}">
      <header><b class="num">${hm(p.due_at)}</b><span class="row"><span class="badge">${p.delivery ? 'توصيل' : 'استلام'}</span><span class="badge ${cls}">${label}</span></span></header>
      <p><b>${p.customer_name}</b>${p.phone ? html` · <a class="num" href="tel:${p.phone.replace(/[^\d+]/g, '')}" dir="ltr">${p.phone}</a>` : ''}</p>
      <p class="pre-text">${p.details}</p>
      ${p.delivery ? html`<p class="muted">العنوان: ${p.address}</p>` : ''}${p.note ? html`<p class="muted small">${p.note}</p>` : ''}
      ${p.total > 0 ? html`<p>المجموع <b class="num">${money(p.total)}</b> · العربون <b class="num">${money(p.deposit)}</b> · الباقي <b class="num">${money(p.total - p.deposit)}</b></p>` : ''}
      <footer>${p.status === 'new' ? html`<button class="btn btn-sm btn-soft" data-set="ready" type="button">جاهز</button>` : ''}
        ${isOpen(p) ? html`<button class="btn btn-sm btn-ok" data-set="done" type="button">سُلِّم</button>
          <button class="btn btn-sm" data-edit type="button">تعديل</button>` : ''}
        <button class="btn btn-sm" data-print type="button">طباعة</button>
        ${isOpen(p) && data.can_cancel ? html`<button class="btn btn-sm btn-red" data-set="cancelled" type="button">إلغاء</button>` : ''}</footer></article>`;
  }

  function render() {
    setHTML($('[data-views]', el), html`${VIEWS.map(([k, l]) => html`<button class="chip ${k === view ? 'on' : ''}" data-view="${k}" aria-pressed="${String(k === view)}" type="button">${l}</button>`)}
      <label class="imp-up"><input type="checkbox" data-closed ${closed ? 'checked' : ''}> <span>أظهر المُسلَّمة والملغاة</span></label>`);
    const shown = data.items.filter((p) => closed || isOpen(p));
    const days = [...new Set(shown.map((p) => ymd(new Date(p.due_at))))];
    setHTML(list, shown.length ? html`${days.map((d) => html`<section class="section"><h3>${dayName(d)}</h3>
      <div class="cards">${shown.filter((p) => ymd(new Date(p.due_at)) === d).map(card)}</div></section>`)}` : emptyTpl('لا توجد طلبات مسبقة في هذه الفترة'));
  }

  function form(p) {
    const ref = crypto.randomUUID(), t = ymd(new Date()), shift = data?.shift_open;
    const m = openModal(p ? `تعديل طلب ${p.customer_name}` : 'طلب مسبق جديد', html`<form class="bulk-out" novalidate autocomplete="off">
      <div class="if-grid"><div class="field"><label for="po-name">اسم الزبون</label><input class="input" id="po-name" name="customer_name" maxlength="80" value="${p?.customer_name || ''}"></div>
        <div class="field"><label for="po-phone">رقم الجوال</label><input class="input num" id="po-phone" name="phone" type="tel" dir="ltr" maxlength="30" value="${p?.phone || ''}"></div></div>
      <div class="field"><label for="po-det">تفاصيل الطلب</label><textarea class="input" id="po-det" name="details" rows="3" maxlength="1000" placeholder="مثال: قالب كاتو 2 كغ، و20 قطعة معجنات">${p?.details || ''}</textarea></div>
      <div class="if-grid"><div class="field"><label for="po-date">يوم التسليم</label><input class="input num" id="po-date" name="date" type="date" value="${p ? ymd(new Date(p.due_at)) : addDays(t, 1)}" ${p ? '' : html`min="${t}"`}></div>
        <div class="field"><label for="po-time">الساعة</label><input class="input num" id="po-time" name="time" type="time" value="${p ? hm24(p.due_at) : '12:00'}"></div></div>
      <label class="imp-up"><input type="checkbox" name="delivery" ${p?.delivery ? 'checked' : ''}> <span>توصيل إلى عنوان الزبون</span></label>
      <div class="field" data-addr><label for="po-addr">عنوان التوصيل</label><input class="input" id="po-addr" name="address" maxlength="300" value="${p?.address || ''}" placeholder="المنطقة، الشارع، البناء"></div>
      <div class="if-grid"><div class="field"><label for="po-total">المجموع</label><input class="input num" id="po-total" name="total" type="number" min="0" step="1" inputmode="numeric" value="${p?.total || ''}"></div>
        <div class="field"><label for="po-dep">العربون المقبوض</label><input class="input num" id="po-dep" name="deposit" type="number" min="0" step="1" inputmode="numeric" value="${p?.deposit || ''}" placeholder="0"></div></div>
      <div data-cash><label class="imp-up"><input type="checkbox" name="cash" ${shift && (!p?.deposit || p.in_drawer > 0) ? 'checked' : ''} ${shift ? '' : 'disabled'}> <span>العربون نقدي في الصندوق</span></label>
        <small class="muted">${shift ? 'يُضاف إلى صندوق الوردية. عند التعديل يُحسب الفرق فقط.' : 'لا توجد وردية مفتوحة، فلا يُضاف العربون إلى الصندوق.'}</small></div>
      <div class="field"><label for="po-note">ملاحظة (اختياري)</label><input class="input" id="po-note" name="note" maxlength="300" value="${p?.note || ''}"></div>
      <p class="form-error" role="alert"></p><button class="btn btn-gold" type="submit">حفظ</button></form>`);
    const f = $('form', m.body), err = $('.form-error', f);
    const sync = () => { $('[data-addr]', f).classList.toggle('hidden', !f.delivery.checked); $('[data-cash]', f).classList.toggle('hidden', !(Number(f.deposit.value) > 0 || p?.deposit > 0)); };
    f.addEventListener('input', sync); sync();
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(f), s = (k) => String(d[k] || '').trim();
      const total = s('total') ? intOr(s('total')) : 0, deposit = s('deposit') ? intOr(s('deposit')) : 0;
      const bad = s('customer_name').length < 2 ? 'اكتب اسم الزبون.' : s('details').length < 2 ? 'اكتب تفاصيل الطلب.' : !s('date') || !s('time') ? 'حدّد موعد التسليم.'
        : f.delivery.checked && s('address').length < 3 ? 'اكتب عنوان التوصيل.' : total === null || total < 0 || deposit === null || deposit < 0 ? 'اكتب المبالغ بالأرقام.'
          : deposit > total ? 'العربون أكبر من المجموع.' : '';
      err.textContent = bad;
      if (bad) return;
      await withBusy($('[type=submit]', f), async () => {
        const { error } = await sb.rpc('preorder_save', { p_ref: ref, p_id: p?.id ?? null, p: {
          customer_name: s('customer_name'), phone: s('phone'), details: s('details'), due_at: `${s('date')}T${s('time')}:00+03:00`,
          delivery: f.delivery.checked, address: s('address'), total, deposit, deposit_cash: f.cash.checked && !f.cash.disabled, note: s('note') } });
        if (error) { err.textContent = errMsg(error); return; }
        m.close(); toast('حُفظ الطلب المسبق', 'success'); ctx.refreshShift?.(); load();
      });
    });
  }

  /** إلغاء طلب له عربون في الصندوق: هل أُعيد للزبون؟ يعيد true أو false، أو null للتراجع */
  const askRefund = (p) => new Promise((resolve) => {
    const m = openModal(`إلغاء طلب ${p.customer_name}`, html`<div class="bulk-out"><p>في الصندوق عربون <b class="num">${money(p.in_drawer)}</b> لهذا الطلب. هل أعدته إلى الزبون؟</p>
      <button class="btn btn-gold" data-r="1" type="button">نعم، أعدته نقداً من الصندوق</button>
      <button class="btn" data-r="0" type="button">لا، بقي العربون في الصندوق</button>
      <button class="btn btn-ghost" data-close type="button">رجوع دون إلغاء الطلب</button></div>`);
    let out = null;
    m.body.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) { out = b.dataset.r === '1'; m.close(); } });
    new MutationObserver((_, o) => { if (!m.root.isConnected) { o.disconnect(); resolve(out); } }).observe(document.body, { childList: true });
  });

  el.addEventListener('change', (e) => { if (e.target.matches('[data-closed]')) { closed = e.target.checked; render(); } });
  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-retry]')) return load();
    if (e.target.closest('[data-new]')) return form(null);
    const v = e.target.closest('[data-view]');
    if (v) { view = v.dataset.view; return load(); }
    const box = e.target.closest('[data-id]'), p = box && data.items.find((x) => x.id === Number(box.dataset.id));
    if (!p) return;
    if (e.target.closest('[data-edit]')) return form(p);
    if (e.target.closest('[data-print]')) return printThermal(ticketTpl(p));
    const b = e.target.closest('[data-set]');
    if (!b) return;
    const st = b.dataset.set;
    let refund = false;
    if (st === 'cancelled') {
      if (p.in_drawer > 0) { refund = await askRefund(p); if (refund === null) return; }
      else if (!(await confirmDialog(`إلغاء طلب ${p.customer_name}؟`, { danger: true, okLabel: 'إلغاء الطلب' }))) return;
    }
    if (st === 'done' && !(await confirmDialog(p.total > 0
      ? `تسليم الطلب؟ سجّل الفاتورة كاملة (${money(p.total)}) من «طلب جديد».${p.in_drawer > 0 ? ` يُخصم العربون ${money(p.in_drawer)} من المتوقع في الصندوق حتى لا يُحسب مرتين.` : ''}` : 'تسليم الطلب؟', { okLabel: 'سُلِّم' }))) return;
    await withBusy(b, async () => {
      const { error } = await sb.rpc('preorder_status', { p_id: p.id, p_status: st, p_refund: refund });
      if (error) { toast(errMsg(error), 'error'); return; }
      toast(`${p.customer_name}: ${STATUS[st][0]}`, 'success'); ctx.refreshShift?.(); await load();
    });
  });
  load();
}
