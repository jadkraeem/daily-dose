// قسم الطلبات: المفتوحة (لحظية) + السجل
import { DB_SCHEMA } from '../config.js?v=185';
import {
  sb, html, setHTML, $, money, elapsed, minutesSince, fmtTime, fmtDateTime, toast, toastError,
  withBusy, errMsg, confirmDialog, openModal, todayYMD, dayStart, addDays, STATUS_LABELS, STATUS_BADGE,
} from '../common.js?v=185';
import { changeStatus, orderPlace, ORDER_SELECT } from '../orders-feed.js?v=185';
import { loadingTpl, errorTpl, emptyTpl } from './util.js?v=185';
import { printInvoice, printTicket, printKitchen, groupLines } from './receipt.js?v=185';
import { askReason } from './reason.js?v=185';
import { openPayment } from './payment.js?v=185';
import { searchSorted } from '../search.js?v=185';
import { recall, lineName } from '../offline.js?v=185';
import { roundUp } from '../price-round.js?v=185';

const NEXT = {
  new: [{ to: 'preparing', label: 'بدء التحضير', cls: 'btn-gold' }],
  preparing: [{ to: 'ready', label: 'جاهز', cls: 'btn-ok' }],
  ready: [{ to: 'served', label: 'تم التسليم', cls: 'btn-gold' }],
  served: [],
};
const FILTERS = [['all', 'الكل'], ['table', 'طاولات'], ['takeaway', 'سفري']];
const SORTS = { old: 'الأقدم أولاً', new: 'الأحدث أولاً', place: 'حسب الطاولة' };
const SORT_KEY = 'ddpro-orders-sort';

export const payBadge = (o) => (o.paid_at
  ? html`<span class="badge badge-paid">مدفوع ${o.payment_method === 'card' ? '💳' : '💵'}</span>`
  : html`<span class="badge badge-unpaid">غير مدفوع</span>`);

export function mount(el, ctx) {
  let mode = 'active';
  let filter = 'all';
  let sort = (() => { try { return localStorage.getItem(SORT_KEY) || 'old'; } catch { return 'old'; } })();
  // السجل: فترة (حتى 31 يوماً) حسب وقت الطلب أو وقت التحصيل، وتصفية بالبحث والنوع والحالة والدفع
  const hf = { from: todayYMD(), to: todayYMD(), by: 'created', q: '', type: 'all', status: 'all', pay: 'all' };
  let histOrders = [];
  let pendingEdits = new Set();   // طلبات تعديل ناطرة موافقة صاحب المحل
  let requests = [];   // طلبات الإلغاء المنتظرة

  setHTML(el, html`
    <div class="page-head">
      <div class="filters" style="margin:0">
        <button class="btn btn-sm on" data-mode="active" type="button">الطلبات المفتوحة</button>
        <button class="btn btn-sm" data-mode="history" type="button">السجل</button>
      </div>
      <button class="btn btn-gold btn-sm" data-go-pos type="button">+ طلب جديد</button>
    </div>
    <div id="o-cancels"></div>
    <div id="o-body"></div>`);
  const body = $('#o-body', el);
  const cancelBox = $('#o-cancels', el);

  async function loadRequests() {
    const { data, error } = await sb.from('cancel_requests').select('*').eq('status', 'pending').order('id');
    if (error) return;
    requests = data;
    setHTML(cancelBox, '');   // طلبات الموافقة صارت بصفحة «الإخطارات» بس
    renderActive();
  }

  // الكاشير بيحذف مباشرة خلال ربع ساعة، قبل الجاهزية وقبل الفاتورة؛ غير هيك بيتبعت طلب حذف لصاحب المحل
  const direct = (o) => !o.paid_at && !o.printed_at && ['new', 'preparing'].includes(o.status) && minutesSince(o.created_at) < 15;
  function removeTpl(o) {
    if (o.status === 'cancelled') return '';
    if (!ctx.can('orders') && requests.some((r) => r.order_id === o.id)) return html`<span class="badge badge-warn">🕒 الحذف ناطر موافقة صاحب المحل</span>`;
    return html`<button class="btn btn-sm btn-danger" data-remove type="button">🗑 حذف</button>`;
  }

  function cardTpl(o) {
    const late = ctx.settings.late_minutes || 15;
    const timing = ['new', 'preparing'].includes(o.status);
    const mins = minutesSince(o.created_at);
    const cls = timing ? (mins >= late ? 'late' : mins >= late * 0.7 ? 'warn' : '') : '';
    const statusLabel = o.status === 'served' ? 'سُلِّم — بانتظار الدفع' : STATUS_LABELS[o.status];
    return html`<article class="order ${cls}" data-id="${o.id}">
      <div class="order-head">
        <b>${orderPlace(o)}</b>
        <span class="badge ${STATUS_BADGE[o.status]}">${statusLabel}</span>
        <span class="timer" data-since="${timing ? o.created_at : ''}">${timing ? elapsed(o.created_at) : '✓'}</span>
      </div>
      <div class="order-body">
        <div class="row" style="justify-content:space-between;margin-bottom:4px">
          <span class="muted num" style="font-size:12px">#${o.id} · ${fmtTime(o.created_at)}</span>${payBadge(o)}</div>
        ${!ctx.can('orders') && requests.some((r) => r.order_id === o.id) ? html`<div style="margin-bottom:4px"><span class="badge badge-warn">🕒 الحذف ناطر موافقة صاحب المحل</span></div>` : ''}
        ${o.customer_phone ? html`<div style="font-size:13px;margin-bottom:4px">📞 <a href="tel:${o.customer_phone}" dir="ltr" class="num">${o.customer_phone}</a></div>` : ''}
        ${groupLines(o.order_items).map((l) => html`<div class="order-line"><span class="q num">${l.qty}×</span>${l.item_name}
          ${l.note ? html`<span class="note">✎ ${l.note}</span>` : ''}</div>`)}
        <div class="row" style="justify-content:space-between;margin-top:8px;font-weight:800">
          <span>الإجمالي</span><span class="num" style="color:var(--gold)">${money(o.total)}</span></div>
      </div>
      <div class="order-foot">
        ${!o.paid_at ? html`<button class="btn btn-ok" data-pay type="button">💵 تحصيل</button>` : ''}
        <button class="btn ${o.ticket_at ? '' : 'btn-gold'}" data-ticket type="button">🎫 ${o.ticket_at ? 'مطبخ' : 'اطبع للمطبخ'}</button>
        <button class="btn btn-ghost" data-more type="button" aria-label="خيارات أكتر">⋯</button>
      </div>
    </article>`;
  }

  /** خيارات الطلب الأقل استعمالاً بنافذة وحدة */
  function moreMenu(o) {
    const pending = !ctx.can('orders') && requests.some((r) => r.order_id === o.id);
    const m = openModal(`طلب #${o.id} · ${orderPlace(o)}`, html`<div class="more-menu">
      ${!o.paid_at ? html`<button class="btn" data-act="edit" type="button">✏️ تعديل الطلب (كمية، سعر، شيل، إضافة)</button>` : ''}
      ${o.order_type === 'table' && !o.paid_at ? html`<button class="btn" data-act="move" type="button">🔀 نقل لطاولة تانية</button>` : ''}
      <button class="btn" data-act="print" type="button">🖨 طباعة الفاتورة</button>
      ${pending ? html`<p class="muted">🕒 الحذف ناطر موافقة صاحب المحل</p>` : html`<button class="btn btn-danger" data-act="remove" type="button">🗑 حذف الطلب</button>`}
    </div>`);
    m.body.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      m.close();
      if (b.dataset.act === 'edit') editOrder(o);
      if (b.dataset.act === 'move') await moveTable(o);
      if (b.dataset.act === 'print') await printInvoice(o, ctx);
      if (b.dataset.act === 'remove') await removeOrder(o, null);
    });
  }

  function renderActive() {
    if (mode !== 'active') return;
    const by = {
      old: (a, b) => new Date(a.created_at) - new Date(b.created_at),
      new: (a, b) => new Date(b.created_at) - new Date(a.created_at),
      place: (a, b) => (a.order_type === b.order_type ? 0 : a.order_type === 'table' ? -1 : 1) || (a.table_number || 0) - (b.table_number || 0) || new Date(a.created_at) - new Date(b.created_at),
    };
    const all = [...ctx.orders].sort(by[sort] || by.old);
    const list = all.filter((o) => filter === 'all' || o.order_type === filter);
    const count = (f) => all.filter((o) => f === 'all' || o.order_type === f).length;
    const unpaidTotal = all.filter((o) => !o.paid_at).reduce((s, o) => s + Number(o.total), 0);
    setHTML(body, html`
      <div class="filters">
        ${FILTERS.map(([k, l]) => html`<button class="btn btn-sm ${filter === k ? 'on' : ''}" data-filter="${k}" type="button">${l} <span class="num">(${count(k)})</span></button>`)}
        <select class="input sort-select" data-sort aria-label="الفرز">${Object.entries(SORTS).map(([k, v]) => html`<option value="${k}" ${sort === k ? html`selected` : ''}>↕ ${v}</option>`)}</select>
        ${unpaidTotal ? html`<span class="badge badge-unpaid" style="margin-inline-start:auto">غير محصّل: ${money(unpaidTotal)}</span>` : ''}
      </div>
      ${list.length ? html`<div class="orders-grid">${list.map(cardTpl)}</div>`
        : emptyTpl('لا توجد طلبات هنا', 'تظهر الطلبات الجديدة فوراً مع تنبيه صوتي، وتبقى حتى تُسلَّم وتُدفع.')}`);
  }

  function tick() {
    const late = ctx.settings.late_minutes || 15;
    el.querySelectorAll('.order [data-since]').forEach((t) => {
      if (!t.dataset.since) return;
      t.textContent = elapsed(t.dataset.since);
      const mins = minutesSince(t.dataset.since);
      const card = t.closest('.order');
      card.classList.toggle('late', mins >= late);
      card.classList.toggle('warn', mins < late && mins >= late * 0.7);
    });
  }

  async function renderHistory() {
    const opt = (v, cur, l) => html`<option value="${v}" ${v === cur ? html`selected` : ''}>${l}</option>`;
    setHTML(body, html`
      <div class="filters hist-filters">
        <div class="seg" role="radiogroup" aria-label="حسب">
          <button type="button" data-hby="created" class="${hf.by === 'created' ? 'on' : ''}">وقت الطلب</button>
          <button type="button" data-hby="paid" class="${hf.by === 'paid' ? 'on' : ''}">وقت التحصيل</button>
        </div>
        <label class="hist-day">من <input class="input" type="date" data-hfrom value="${hf.from}" max="${todayYMD()}"></label>
        <label class="hist-day">إلى <input class="input" type="date" data-hto value="${hf.to}" max="${todayYMD()}"></label>
      </div>
      <div class="filters hist-filters">
        <input class="input" type="search" data-hq placeholder="ابحث برقم الطلب أو صنف أو زبون…" value="${hf.q}" style="max-width:240px">
        <select class="input" data-hf="type" style="width:auto" aria-label="النوع">${opt('all', hf.type, 'كل الأنواع')}${opt('table', hf.type, 'طاولات')}${opt('takeaway', hf.type, 'سفري')}</select>
        <select class="input" data-hf="status" style="width:auto" aria-label="الحالة">${opt('all', hf.status, 'كل الحالات')}${Object.entries(STATUS_LABELS).map(([k, l]) => opt(k, hf.status, l))}</select>
        <select class="input" data-hf="pay" style="width:auto" aria-label="الدفع">${opt('all', hf.pay, 'كل الدفع')}${opt('paid', hf.pay, 'مدفوع')}${opt('unpaid', hf.pay, 'غير مدفوع')}${opt('cash', hf.pay, 'كاش')}${opt('card', hf.pay, 'بطاقة')}${opt('disc', hf.pay, 'عليه خصم')}</select>
      </div>
      <div id="h-list">${loadingTpl()}</div>`);
    if (hf.to < hf.from) hf.to = hf.from;
    if (Math.round((dayStart(hf.to) - dayStart(hf.from)) / 864e5) > 30) { setHTML($('#h-list', body), emptyTpl('الفترة حتى 31 يوماً', 'اختر فترة أقصر.')); return; }
    const col = hf.by === 'paid' ? 'paid_at' : 'created_at';
    const { data, error } = await sb.from('orders').select(ORDER_SELECT)
      .gte(col, dayStart(hf.from).toISOString()).lt(col, dayStart(addDays(hf.to, 1)).toISOString())
      .order(col, { ascending: false }).limit(500);
    const box = $('#h-list', body);
    if (!box) return;
    if (error) { setHTML(box, errorTpl(error)); return; }
    histOrders = data;
    const pe = await sb.from('edit_requests').select('order_id').eq('status', 'pending');
    pendingEdits = new Set((pe.data || []).map((r) => r.order_id));
    paintHistory();
  }

  function paintHistory() {
    const box = $('#h-list', body);
    if (!box) return;
    let data = histOrders.filter((o) => (hf.type === 'all' || o.order_type === hf.type)
      && (hf.status === 'all' || o.status === hf.status)
      && (hf.pay === 'all' || (hf.pay === 'paid' ? !!o.paid_at : hf.pay === 'unpaid' ? !o.paid_at && o.status !== 'cancelled'
        : hf.pay === 'disc' ? Number(o.pay_discount) > 0 : o.paid_at && o.payment_method === hf.pay)));
    if (hf.q) data = searchSorted(data, hf.q, (o) => [String(o.id), orderPlace(o), o.customer_name || '', o.customer_phone || '', ...(o.order_items || []).map((l) => l.item_name)]);
    if (!histOrders.length) { setHTML(box, emptyTpl(hf.by === 'paid' ? 'لا توجد طلبات محصّلة في هذه الفترة' : 'لا توجد طلبات في هذه الفترة')); return; }
    if (!data.length) { setHTML(box, emptyTpl('لا توجد طلبات مطابقة', 'غيّر البحث أو التصفية.')); return; }
    const paid = data.filter((o) => o.paid_at && o.status !== 'cancelled').reduce((s, o) => s + Number(o.total), 0);
    const disc = data.reduce((s, o) => s + Number(o.pay_discount || 0), 0);
    const multi = hf.from !== hf.to;
    setHTML(box, html`
      <p class="muted" style="margin-bottom:8px">${data.length} طلب${data.length !== histOrders.length ? ` من ${histOrders.length}` : ''} · المحصّل: <b class="num" style="color:var(--gold)">${money(paid)}</b>${disc ? html` · خصومات الفواتير: <b class="num">${money(disc)}</b>` : ''}${histOrders.length >= 500 ? ' · تظهر آخر 500 طلب فقط، فاختر فترة أقصر' : ''}</p>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>#</th><th>${hf.by === 'paid' ? 'وقت التحصيل' : 'الوقت'}</th><th>المكان</th><th>الأصناف</th><th>الإجمالي</th><th>الحالة</th><th>الدفع</th><th></th></tr></thead>
        <tbody>${data.map((o) => { const t = hf.by === 'paid' ? o.paid_at : o.created_at; return html`<tr data-id="${o.id}">
          <td class="num">${o.id}</td><td class="num">${multi ? fmtDateTime(t) : fmtTime(t)}</td><td>${orderPlace(o)}</td>
          <td class="wrap">${groupLines(o.order_items).map((l) => `${l.qty}× ${l.item_name}`).join('، ')}</td>
          <td class="num">${money(o.total)}${Number(o.pay_discount) > 0 ? html`<br><small class="muted" title="${o.pay_discount_reason || ''}">بعد خصم ${o.pay_discount_pct}%</small>` : ''}</td>
          <td><span class="badge ${STATUS_BADGE[o.status]}">${o.merged_into ? `انضم لـ#${o.merged_into}` : o.deleted_at ? 'محذوف' : STATUS_LABELS[o.status]}</span></td>
          <td>${o.status === 'cancelled' ? '—' : payBadge(o)}</td>
          <td><div class="row">${!o.paid_at && o.status !== 'cancelled' ? html`<button class="btn btn-sm btn-ok" data-pay type="button">تحصيل</button>` : ''}
            ${o.status !== 'cancelled' && !o.merged_into ? (pendingEdits.has(o.id) ? html`<span class="badge badge-warn">🕒 تعديل ناطر موافقة</span>`
              : html`<button class="btn btn-sm" data-hist-edit type="button">✏️ تعديل</button>`) : ''}
            <button class="btn btn-sm btn-ghost" data-print type="button">🖨</button>
            ${removeTpl(o)}</div></td></tr>`; })}
        </tbody></table></div>`);
  }

  /** حذف الطلب: مباشر للكاشير خلال ربع ساعة، وغير هيك بموافقة صاحب المحل */
  async function removeOrder(o, rm) {
    const id = o.id;
    if (!ctx.can('orders') && !direct(o)) {   // مرّ ربع ساعة، أو جاهز أو مطبوع أو مدفوع: بدو موافقة
      const why = await askReason(`حذف الطلب #${id} بدو موافقة صاحب المحل`, 'سبب الحذف', 'إرسال لصاحب المحل');
      if (!why) return;
      await withBusy(rm, async () => {
        const { error } = await sb.rpc('request_cancel', { p_order_id: id, p_reason: why });
        if (error) toast(errMsg(error), 'error', 6000);
        else toast('انبعت لصاحب المحل. الطلب ما بينحذف لحتى يوافق.', 'success', 6000);
      });
      await loadRequests();
      if (mode === 'history') renderHistory();
      return;
    }
    let reason = null;
    if (ctx.can('orders')) {
      reason = await askReason(`حذف الطلب #${id}${o.paid_at ? ' (مدفوع: بينشال من المبيعات)' : ''}`, 'سبب الحذف', 'حذف الطلب');
      if (!reason) return;
    } else if (!(await confirmDialog(`حذف الطلب #${id}؟`, { okLabel: 'حذف', danger: true }))) return;
    await withBusy(rm, async () => {
      const { error } = await sb.rpc('delete_order', { p_order_id: id, p_reason: reason });
      if (error) toast(errMsg(error), 'error', 6000);
      else { ctx.feed.patch(id, { status: 'cancelled' }); toast(`انحذف الطلب #${id}`, 'success'); ctx.refreshShift?.(); }
    });
    if (mode === 'history') renderHistory();
    return;
  }

  /**
   * اقتراحات أصناف المنيو تحت خانة الاسم، بالترتيب الأبجدي ومعها قسمها.
   * onPick(صنف) لما ينختار اقتراح، و onPick(null) لما يرجع يكتب. name بالصنف المختار هو الاسم مع القسم.
   */
  function menuSuggest(form, onPick, kind) {
    const input = form.elements.namedItem('name'), box = $('[data-suggest]', form);
    let items = recall('pos')?.items || [], cats = recall('pos')?.cats || [], list = [];
    Promise.all([
      sb.from('menu_items').select('id, category_id, name, name_en, price, price_out, hidden, sold_out, off_label').order('sort').order('id'),
      sb.from('categories').select('*'),
    ]).then(([i, c]) => { if (i.data) items = i.data; if (c.data) cats = c.data; });
    const show = () => {
      const q = input.value.trim();
      // طلب سفري: سعر السفري إن وُجد (نفس حساب الخادم)
      const menu = items.filter((i) => !i.hidden).map((i) => ({ ...i, price: kind === 'takeaway' && i.price_out != null ? i.price_out : i.price, base: i.name, name: lineName(i, items, cats), section: cats.find((c) => c.id === i.category_id)?.name || '' }));
      list = q ? searchSorted(menu, q, (i) => [i.base, i.name, i.name_en], (i) => `${i.base} ${i.section}`).slice(0, 40) : [];
      box.classList.toggle('hidden', !list.length);
      box.scrollTop = 0;
      setHTML(box, html`${list.map((i) => html`<button type="button" role="option" data-pick="${i.id}">
        <span>${i.base}<small class="muted">${i.section}</small></span><span class="num muted">${money(i.price)}</span></button>`)}`);
    };
    input.addEventListener('input', () => { onPick(null); show(); });
    input.addEventListener('blur', () => setTimeout(() => box.classList.add('hidden'), 150));
    // الضغطة على اقتراح ما بتشيل المؤشر من الخانة، فما بتختفي القائمة قبل ما ينختار الصنف
    box.addEventListener('mousedown', (e) => e.preventDefault());
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pick]');
      const item = b && list.find((i) => i.id === Number(b.dataset.pick));
      if (!item) return;
      input.value = item.name;
      form.elements.namedItem('price').value = item.price;
      box.classList.add('hidden');
      onPick(item);
    });
  }

  /** تعديل الطلب قبل التحصيل: سعر أي سطر، أو بند يدوي */
  function editOrder(o) {
    const m = openModal(`تعديل الطلب #${o.id}`, html`
      <div data-lines></div>
      <form data-add-line novalidate style="margin-top:14px">
        <h4 style="margin-bottom:8px">+ إضافة للطلب</h4>
        <div class="field suggest-field">
          <input class="input" name="name" maxlength="80" placeholder="اكتب اسم الصنف…" aria-label="اسم الصنف" autocomplete="off">
          <div class="suggest hidden" data-suggest role="listbox"></div>
        </div>
        <p class="picked-info muted hidden" data-picked></p>
        <div class="grid-2">
          <div class="field"><input class="input num" name="price" type="number" min="0" step="1" inputmode="numeric" placeholder="السعر" aria-label="السعر"></div>
          <div class="field"><input class="input num" name="qty" type="number" min="1" max="50" step="1" value="1" inputmode="numeric" aria-label="الكمية"></div>
        </div>
        <p class="form-error" role="alert"></p>
        <button class="btn btn-gold" type="submit">إضافة للطلب</button>
      </form>
      <p class="muted" style="font-size:12px;margin-top:10px">كل تعديل بينسجّل بسجل التتبع.</p>`);
    let order = o;
    let changedKitchen = false;   // تغيّرت الأصناف بعد ورقة المطبخ: منعرض إعادة طباعتها
    const unit = (l) => Number(l.unit_price) - Number(l.unit_discount || 0);
    const paint = () => setHTML($('[data-lines]', m.body), html`
      ${(order.order_items || []).map((l) => html`<form class="edit-line" data-line="${l.id}" novalidate>
        <div class="el-head"><b>${l.item_name}</b><span class="num muted">${money(unit(l) * l.qty)}</span></div>
        <div class="el-ctrl">
          <div class="el-qty"><button class="btn btn-sm" type="button" data-q="-1" aria-label="إنقاص">−</button>
            <input class="input num" name="qty" type="number" min="1" max="50" step="1" inputmode="numeric" value="${l.qty}" aria-label="الكمية">
            <button class="btn btn-sm" type="button" data-q="1" aria-label="زيادة">+</button></div>
          <label class="el-price"><span class="muted">سعر الواحدة</span>
            <input class="input num" name="price" type="number" min="0" step="1" inputmode="numeric" value="${unit(l)}"></label>
          <button class="btn btn-sm btn-gold" type="submit">حفظ</button>
          <button class="btn btn-sm btn-red" type="button" data-remove-line title="شيل الصنف من الطلب" aria-label="شيل الصنف">🗑</button>
        </div>
        <input class="input el-note" name="note" maxlength="200" placeholder="ملاحظة (اختياري)" value="${l.note || ''}">
      </form>`)}
      <div class="row" style="justify-content:space-between;margin-top:10px;font-weight:800"><span>الإجمالي</span><span class="num" style="color:var(--gold)">${money(order.total)}</span></div>
      ${Number(order.pay_discount_pct) > 0 ? html`<p class="muted num edit-disc-note">قبل الخصم ${money(Number(order.total) + Number(order.pay_discount || 0))} · خصم ${order.pay_discount_pct}%: − ${money(order.pay_discount)} · ${order.pay_discount_reason || ''}</p>` : ''}
      <form class="edit-disc" data-disc-form novalidate>
        <h4>خصم على الفاتورة</h4>
        <div class="pay-quick">${[5, 10, 15, 20, 25, 50].map((p) => html`<button class="btn btn-sm ${Number(order.pay_discount_pct) === p ? 'on' : ''}" type="button" data-epct="${p}">${p}%</button>`)}</div>
        <div class="row">
          <div class="field" style="flex:0 0 100px"><label>النسبة %</label><input class="input num" name="pct" type="number" min="0" max="90" step="1" inputmode="numeric" value="${Number(order.pay_discount_pct) || ''}"></div>
          <div class="field" style="flex:1;min-width:150px"><label>سبب الخصم</label><input class="input" name="reason" maxlength="120" placeholder="مثلاً: زبون دائم" value="${order.pay_discount_reason || ''}"></div>
        </div>
        <div class="row">
          <button class="btn btn-sm btn-gold" type="submit">${Number(order.pay_discount_pct) > 0 ? 'حفظ الخصم' : 'تطبيق الخصم'}</button>
          ${Number(order.pay_discount_pct) > 0 ? html`<button class="btn btn-sm" type="button" data-disc-off>إلغاء الخصم</button>` : ''}
        </div>
      </form>
      ${changedKitchen && order.ticket_at ? html`<button class="btn" data-reticket type="button" style="margin-top:8px;width:100%">🎫 اطبع ورقة مطبخ بالتعديل</button>` : ''}`);
    const refresh = async () => {
      await ctx.feed.reload();
      order = ctx.feed.get(o.id) || order;
      paint();
    };
    paint();

    // اقتراحات من أصناف المنيو
    const addForm = $('[data-add-line]', m.body);
    const info = $('[data-picked]', addForm);
    let picked = null;
    const showInfo = () => {
      info.classList.toggle('hidden', !picked);
      if (picked) setHTML(info, html`📋 صنف من المنيو · سعره <b class="num">${money(picked.price)}</b>${picked.sold_out ? ` · ${picked.off_label || 'نفد'}` : ''} — فيك تغيّر السعر لهالطلب`);
    };
    menuSuggest(addForm, (item) => {
      picked = item; showInfo();
      if (item) addForm.qty.focus();
    }, o.order_type);
    // الكمية بالأزرار، وشيل صنف، وإعادة ورقة المطبخ
    m.body.addEventListener('click', async (e) => {
      const qb = e.target.closest('[data-q]');
      if (qb) {
        const inp = qb.closest('.el-qty').querySelector('[name=qty]');
        inp.value = Math.min(50, Math.max(1, Number(inp.value || 1) + Number(qb.dataset.q)));
        return;
      }
      const rm = e.target.closest('[data-remove-line]');
      if (rm) {
        const l = order.order_items.find((x) => x.id === Number(rm.closest('[data-line]').dataset.line));
        if (!(await confirmDialog(`شيل «${l.item_name}» من الطلب؟`, { danger: true, okLabel: 'شيل' }))) return;
        const { error } = await sb.rpc('edit_line', { p_line_id: l.id, p_qty: 0 });
        if (error) { toast(error.code === 'PGRST202' ? 'القاعدة بدها ملف التحديث dd_0027.' : errMsg(error), 'error', 6000); return; }
        changedKitchen = true; toast('انشال الصنف', 'success'); await refresh();
        return;
      }
      if (e.target.closest('[data-reticket]')) { printTicket(order); toast('انطبعت ورقة المطبخ', 'success'); }
      const ep = e.target.closest('[data-epct]');
      if (ep) { const f = ep.closest('form'); f.pct.value = ep.dataset.epct; f.reason.focus(); return; }
      if (e.target.closest('[data-disc-off]')) {
        const { error } = await sb.rpc('set_order_discount', { p_order_id: o.id, p_pct: 0 });
        if (error) { toast(error.code === 'PGRST202' ? 'القاعدة تحتاج ملف التحديث dd_0042.' : errMsg(error), 'error', 6000); return; }
        toast('أُلغي الخصم', 'success'); await refresh();
      }
    });
    m.body.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      if (f.matches('[data-disc-form]')) {
        const pct = Number(f.pct.value), reason = f.reason.value.trim();
        if (!Number.isInteger(pct) || pct < 1 || pct > 90) { toast('نسبة الخصم بين 1 و90.', 'error'); return; }
        if (reason.length < 3) { toast('اكتب سبب الخصم.', 'error'); f.reason.focus(); return; }
        await withBusy(f.querySelector('[type=submit]'), async () => {
          const { error } = await sb.rpc('set_order_discount', { p_order_id: o.id, p_pct: pct, p_reason: reason });
          if (error) { toast(error.code === 'PGRST202' ? 'القاعدة تحتاج ملف التحديث dd_0042.' : errMsg(error), 'error', 6000); return; }
          toast(`طُبّق خصم ${pct}% على الفاتورة`, 'success'); await refresh();
        });
        return;
      }
      if (f.matches('[data-line]')) {
        const l = order.order_items.find((x) => x.id === Number(f.dataset.line));
        const price = Number(f.price.value), qty = Number(f.qty.value), note = f.note.value.trim();
        if (!Number.isInteger(price) || price < 0) { toast('اكتب سعر صحيح.', 'error'); return; }
        if (!Number.isInteger(qty) || qty < 1 || qty > 50) { toast('الكمية بين 1 و 50.', 'error'); return; }
        await withBusy(f.querySelector('[type=submit]'), async () => {
          if (qty !== l.qty || note !== (l.note || '')) {
            const { error } = await sb.rpc('edit_line', { p_line_id: l.id, p_qty: qty, p_note: note || null });
            if (error) { toast(error.code === 'PGRST202' ? 'القاعدة بدها ملف التحديث dd_0027.' : errMsg(error), 'error', 6000); return; }
            changedKitchen = true;
          }
          if (price !== unit(l)) {
            const { error } = await sb.rpc('set_line_price', { p_line_id: l.id, p_unit_price: price });
            if (error) { toast(errMsg(error), 'error', 6000); await refresh(); return; }
          }
          toast('انحفظ التعديل', 'success'); await refresh();
        });
        return;
      }
      const err = $('.form-error', f);
      const name = f.name.value.trim(), price = Number(f.price.value), qty = Number(f.qty.value || 1);
      if (!name) { err.textContent = 'اكتب اسم الصنف.'; return; }
      if (!Number.isInteger(price) || price < 0) { err.textContent = 'اكتب السعر.'; return; }
      if (!Number.isInteger(qty) || qty < 1 || qty > 50) { err.textContent = 'الكمية بين 1 و 50.'; return; }
      await withBusy(f.querySelector('[type=submit]'), async () => {
        const { error } = picked
          ? await sb.rpc('add_menu_line', { p_order_id: o.id, p_item_id: picked.id, p_qty: qty, p_unit_price: price === Number(picked.price) ? null : price })
          : await sb.rpc('add_manual_line', { p_order_id: o.id, p_name: name, p_unit_price: price, p_qty: qty });
        if (error) { err.textContent = error.code === 'PGRST202' ? `القاعدة بدها ملف التحديث ${picked ? 'dd_0023' : 'dd_0020'}.` : errMsg(error); return; }
        err.textContent = ''; f.reset(); picked = null; showInfo(); changedKitchen = true; toast('انضاف للطلب', 'success'); await refresh();
      });
    });
  }

  /**
   * تعديل طلب من «السجل» (حتى المدفوع): بتعدّل على مسودة، وبتبعتها مع السبب.
   * الكاشير: ما بينطبق لحتى يوافق صاحب المحل من «الإخطارات». صاحب المحل: بينطبق فورًا.
   */
  async function requestEdit(o) {
    const lines = (o.order_items || []).map((l) => ({ id: l.id, name: l.item_name, qty: l.qty, price: Number(l.unit_price) - Number(l.unit_discount || 0), note: l.note || '',
      orig: { qty: l.qty, price: Number(l.unit_price) - Number(l.unit_discount || 0), note: l.note || '' } }));
    const added = [];
    const m = openModal(`تعديل الطلب #${o.id} من السجل`, html`<div data-draft></div>
      <form data-draft-add novalidate style="margin-top:12px"><h4 style="margin-bottom:6px">+ إضافة صنف</h4>
        <div class="field suggest-field"><input class="input" name="name" maxlength="80" placeholder="اكتب اسم الصنف…" autocomplete="off" aria-label="اسم الصنف">
          <div class="suggest hidden" data-suggest role="listbox"></div></div>
        <div class="grid-2"><input class="input num" name="price" type="number" min="0" step="1" inputmode="numeric" placeholder="السعر" aria-label="السعر">
          <input class="input num" name="qty" type="number" min="1" max="50" value="1" inputmode="numeric" aria-label="الكمية"></div>
        <button class="btn btn-sm" type="submit" style="margin-top:8px">أضف للمسودة</button></form>
      <div class="row edit-disc" style="margin-top:12px">
        <div class="field" style="flex:0 0 120px"><label for="re-pct">خصم على الفاتورة %</label>
          <input class="input num" id="re-pct" type="number" min="0" max="90" step="1" inputmode="numeric" value="${Number(o.pay_discount_pct) || ''}" placeholder="0"></div>
        <div class="field" style="flex:1;min-width:150px"><label for="re-dwhy">سبب الخصم</label>
          <input class="input" id="re-dwhy" maxlength="120" value="${o.pay_discount_reason || ''}" placeholder="مثلاً: زبون دائم"></div>
      </div>
      <div class="field" style="margin-top:4px"><label for="re-why">سبب التعديل</label>
        <input class="input" id="re-why" maxlength="300" placeholder="مثال: الزبون رجّع صنف، غلط بالسعر"></div>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-gold" data-draft-send type="button">${ctx.can('orders') ? '✓ طبّق التعديل' : '📨 أرسل لصاحب المحل'}</button>
      <p class="muted" style="font-size:12px;margin-top:8px">${o.paid_at ? 'الطلب مدفوع: إذا تغيّر الإجمالي، الفرق بينسجّل على الطلب وبيبين بالصندوق. ' : ''}${ctx.can('orders') ? '' : 'ما بينطبق شي لحتى يوافق صاحب المحل.'}</p>`);
    const box = $('[data-draft]', m.body);
    const unit = (l) => (Number.isInteger(l.price) ? l.price : 0);
    const origPct = Number(o.pay_discount_pct) || 0;
    let pct = origPct;
    const gross = () => lines.reduce((a, l) => a + (l.qty ? unit(l) * l.qty : 0), 0) + added.reduce((a, x) => a + x.price * x.qty, 0);
    const total = () => (pct > 0 ? Math.min(gross(), roundUp(gross() - Math.round((gross() * pct) / 100))) : gross());   // تقريبي (الخدمة والضريبة يحسبهما الخادم)
    const paint = () => setHTML(box, html`${lines.map((l, i) => html`<div class="edit-line ${l.qty ? '' : 'removed'}" data-i="${i}">
        <div class="el-head"><b>${l.name}</b><span class="num muted">${l.qty ? money(unit(l) * l.qty) : 'منشال'}</span></div>
        <div class="el-ctrl">
          <div class="el-qty"><button class="btn btn-sm" type="button" data-dq="-1">−</button><span class="num" style="min-width:24px;text-align:center">${l.qty}</span>
            <button class="btn btn-sm" type="button" data-dq="1">+</button></div>
          <label class="el-price"><span class="muted">سعر الواحدة</span><input class="input num" data-dprice type="number" min="0" step="1" inputmode="numeric" value="${l.price}"></label>
          ${l.qty ? html`<button class="btn btn-sm btn-red" type="button" data-drm>🗑</button>` : html`<button class="btn btn-sm" type="button" data-dback>↺ رجّعه</button>`}
        </div>
        <input class="input el-note" data-dnote maxlength="200" placeholder="ملاحظة" value="${l.note}"></div>`)}
      ${added.map((x, i) => html`<div class="edit-line added"><div class="el-head"><b>+ ${x.name}</b><span class="num">${x.qty} × ${money(x.price)}</span>
        <button class="btn btn-sm btn-ghost" type="button" data-dadd-rm="${i}">✕</button></div></div>`)}
      <div class="row" style="justify-content:space-between;margin-top:10px;font-weight:800"><span>الإجمالي</span>
        <span class="num">${money(o.total)} ← <b style="color:var(--gold)">${money(total())}</b></span></div>
      ${pct ? html`<p class="muted num edit-disc-note">بعد خصم ${pct}% على الفاتورة</p>` : ''}`);
    paint();
    box.addEventListener('click', (e) => {
      const row = e.target.closest('[data-i]');
      const da = e.target.closest('[data-dadd-rm]');
      if (da) { added.splice(Number(da.dataset.daddRm), 1); paint(); return; }
      if (!row) return;
      const l = lines[Number(row.dataset.i)];
      const q = e.target.closest('[data-dq]');
      if (q) l.qty = Math.min(50, Math.max(0, l.qty + Number(q.dataset.dq)));
      else if (e.target.closest('[data-drm]')) l.qty = 0;
      else if (e.target.closest('[data-dback]')) l.qty = l.orig.qty;
      else return;
      paint();
    });
    box.addEventListener('change', (e) => {
      const row = e.target.closest('[data-i]');
      if (!row) return;
      const l = lines[Number(row.dataset.i)];
      if (e.target.matches('[data-dprice]')) { const v = Number(e.target.value); l.price = Number.isInteger(v) && v >= 0 ? v : l.orig.price; paint(); }
      if (e.target.matches('[data-dnote]')) l.note = e.target.value.trim();
    });
    $('#re-pct', m.body).addEventListener('input', (e) => { const v = Math.trunc(Number(e.target.value) || 0); pct = v >= 0 && v <= 90 ? v : pct; paint(); });
    // إضافة صنف للمسودة (اقتراحات من المنيو)
    const af = $('[data-draft-add]', m.body);
    let picked = null;
    menuSuggest(af, (item) => { picked = item; }, o.order_type);
    af.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = af.name.value.trim(), price = Number(af.price.value), qty = Number(af.qty.value || 1);
      if (!name || !Number.isInteger(price) || price < 0 || !Number.isInteger(qty) || qty < 1 || qty > 50) { toast('اكتب الاسم والسعر والكمية.', 'error'); return; }
      added.push({ name, price, qty, item: picked?.name === name ? picked.id : null, menuPrice: picked?.price });
      af.reset(); picked = null; paint();
    });
    $('[data-draft-send]', m.body).addEventListener('click', async (e) => {
      const err = $('.form-error', m.body);
      const ops = [], parts = [];
      lines.forEach((l) => {
        if (l.qty !== l.orig.qty) { ops.push({ op: 'qty', line: l.id, qty: l.qty }); parts.push(l.qty ? `${l.name}: ${l.orig.qty} ← ${l.qty}` : `شيل ${l.name}`); }
        if (l.qty && l.price !== l.orig.price) { ops.push({ op: 'price', line: l.id, price: l.price }); parts.push(`سعر ${l.name}: ${l.orig.price} ← ${l.price}`); }
        if (l.qty && l.note !== l.orig.note) { ops.push({ op: 'note', line: l.id, note: l.note }); parts.push(`ملاحظة ${l.name}`); }
      });
      added.forEach((x) => {
        ops.push(x.item ? { op: 'add', item: x.item, qty: x.qty, ...(x.price !== Number(x.menuPrice) ? { price: x.price } : {}) } : { op: 'manual', name: x.name, qty: x.qty, price: x.price });
        parts.push(`+ ${x.qty}× ${x.name}`);
      });
      const why = $('#re-why', m.body).value.trim();
      const dwhy = $('#re-dwhy', m.body).value.trim();
      if (pct !== origPct || (pct && dwhy !== (o.pay_discount_reason || ''))) {
        if (pct && dwhy.length < 3) { err.textContent = 'اكتب سبب الخصم.'; return; }
        ops.push({ op: 'discount', pct, reason: dwhy });
        parts.push(pct ? `خصم الفاتورة: ${origPct}% ← ${pct}%` : 'إلغاء خصم الفاتورة');
      }
      if (!ops.length) { err.textContent = 'ما غيّرت شي.'; return; }
      if (why.length < 3) { err.textContent = 'اكتب سبب التعديل.'; return; }
      await withBusy(e.currentTarget, async () => {
        const { data, error } = await sb.rpc('request_order_edit', { p_order_id: o.id, p_ops: ops, p_reason: why, p_summary: parts.join(' · ') });
        if (error) { err.textContent = error.code === 'PGRST202' ? 'القاعدة بدها ملف التحديث dd_0031.' : errMsg(error); return; }
        m.close();
        toast(data.applied ? `انطبق التعديل على الطلب #${o.id}` : 'انبعت التعديل لصاحب المحل. بينطبق بعد موافقته.', 'success', 6000);
        ctx.loadRequests?.();
        renderHistory();
      });
    });
  }

  /** الزبون بدّل طاولته: كل طلباته المفتوحة ونداءاته بتنتقل معه */
  async function moveTable(o) {
    const from = o.table_number;
    const count = ctx.orders.filter((x) => x.order_type === 'table' && x.table_number === from).length;
    const { data, error } = await sb.from('cafe_tables').select('number, label').eq('active', true).order('number');
    if (error) { toast(errMsg(error), 'error'); return; }
    const m = openModal(`نقل طاولة ${from}`, html`
      <form novalidate>
        <p class="muted" style="margin-bottom:10px">${count > 1 ? `بينتقلوا كل طلبات الطاولة المفتوحة (${count}).` : 'بينتقل طلب الطاولة المفتوح.'}</p>
        <div class="field"><label for="mv-to">إلى طاولة</label><select class="input" id="mv-to" name="to">
          <option value="">اختر الطاولة</option>
          ${data.filter((t) => t.number !== from).map((t) => {
            const busy = ctx.orders.some((x) => x.order_type === 'table' && x.table_number === t.number);
            return html`<option value="${t.number}">طاولة ${t.number}${t.label ? ` — ${t.label}` : ''}${busy ? ' (عليها طلبات)' : ''}</option>`;
          })}</select></div>
        <p class="form-error" role="alert"></p>
        <button class="btn btn-gold" type="submit">🔀 نقل</button>
      </form>`);
    const f = $('form', m.body);
    const err = $('.form-error', f);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const to = Number(f.elements.to.value);
      if (!to) { err.textContent = 'اختر الطاولة الجديدة.'; return; }
      await withBusy(f.querySelector('[type=submit]'), async () => {
        const res = await sb.rpc('move_table', { p_from: from, p_to: to });
        if (res.error) { err.textContent = res.error.code === 'PGRST202' ? 'القاعدة بدها ملف التحديث dd_0017.' : errMsg(res.error); return; }
        m.close();
        toast(`انتقلت طاولة ${from} إلى ${to}. خلّي الزبون يمسح رمز طاولته الجديدة.`, 'success', 7000);
        ctx.feed.reload();
      });
    });
  }

  function render() {
    el.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    if (mode === 'active') renderActive(); else renderHistory();
  }

  el.addEventListener('click', async (e) => {
    const m = e.target.closest('[data-mode]');
    if (m) { mode = m.dataset.mode; render(); return; }
    const f = e.target.closest('[data-filter]');
    if (f) { filter = f.dataset.filter; renderActive(); return; }
    const hb = e.target.closest('[data-hby]');
    if (hb) { hf.by = hb.dataset.hby; renderHistory(); return; }
    if (e.target.closest('[data-go-pos]')) { ctx.go('pos'); return; }
    if (e.target.closest('[data-retry]')) { render(); return; }
    const dec = e.target.closest('[data-decide]');
    if (dec) {
      await withBusy(dec, async () => {
        const { error } = await sb.rpc('decide_cancel', { p_id: Number(dec.closest('[data-req]').dataset.req), p_approve: dec.dataset.decide === '1' });
        if (error) toast(errMsg(error), 'error');
        else toast(dec.dataset.decide === '1' ? 'انحذف الطلب' : 'انرفض طلب الحذف', 'success');
        loadRequests();
      });
      return;
    }

    const host = e.target.closest('[data-id]');
    if (!host) return;
    const id = Number(host.dataset.id);
    const o = ctx.orders.find((x) => x.id === id) || histOrders.find((x) => x.id === id);
    if (!o) return;

    if (e.target.closest('[data-print]')) { await printInvoice(o, ctx); return; }
    const rm = e.target.closest('[data-remove]');
    if (rm) { await removeOrder(o, rm); return; }
    if (e.target.closest('[data-ticket]')) { await printKitchen(o, ctx); return; }
    if (e.target.closest('[data-more]')) { moreMenu(o); return; }
    if (e.target.closest('[data-move]')) { await moveTable(o); return; }
    if (e.target.closest('[data-edit-order]')) { editOrder(o); return; }
    if (e.target.closest('[data-hist-edit]')) { if (o.paid_at) requestEdit(o); else editOrder(o); return; }
    if (e.target.closest('[data-pay]')) {
      const r = await openPayment(o, ctx);
      if (r && mode === 'history') renderHistory();
      return;
    }
    const btn = e.target.closest('[data-to]');
    if (!btn) return;
    const to = btn.dataset.to;
    await withBusy(btn, async () => {
      try {
        await changeStatus(id, to);
        ctx.feed.patch(id, { status: to, ...(to === 'served' ? { served_at: new Date().toISOString() } : {}) });
        toast(to === 'served' && !o.paid_at ? `الطلب #${id} سُلِّم — لا تنسَ التحصيل` : `الطلب #${id}: ${STATUS_LABELS[to]}`, 'success');
      } catch (err) { toastError(err); }
    });
  });

  el.addEventListener('change', (e) => {
    if (e.target.matches('[data-hfrom]')) { hf.from = e.target.value || todayYMD(); renderHistory(); return; }
    if (e.target.matches('[data-hto]')) { hf.to = e.target.value || todayYMD(); renderHistory(); return; }
    if (e.target.matches('[data-hf]')) { hf[e.target.dataset.hf] = e.target.value; paintHistory(); return; }
    if (!e.target.matches('[data-sort]')) return;
    sort = e.target.value;
    try { localStorage.setItem(SORT_KEY, sort); } catch { /* تجاهل */ }
    renderActive();
  });
  el.addEventListener('input', (e) => { if (e.target.matches('[data-hq]')) { hf.q = e.target.value.trim(); paintHistory(); } });
  const onOrders = () => renderActive();
  ctx.ordersListeners.add(onOrders);
  const timer = setInterval(tick, 1000);
  render();
  loadRequests();
  const live = sb.channel('cancel-requests')
    .on('postgres_changes', { event: '*', schema: DB_SCHEMA, table: 'cancel_requests' }, () => loadRequests()).subscribe();
  return () => { ctx.ordersListeners.delete(onOrders); clearInterval(timer); sb.removeChannel(live); };
}
