// نقطة البيع: طلب من الكاشير (طاولة أو سفري) + تحصيل مباشر
import { sb, html, setHTML, $, $$, money, errMsg, toast, withBusy } from '../common.js?v=192';
import { loadingTpl, errorTpl, emptyTpl } from './util.js?v=192';
import { printTicket, printKitchen } from './receipt.js?v=192';
import { loadRoundStep } from '../price-round.js?v=192';
import { searchSorted, suggestForLine } from '../search.js?v=192';
import { remember, recall, isNetworkError, withTimeout, isOffline, markDown, onOfflineChange, enqueue, sendOrder, quoteLocal, repriceQuote, syncNow } from '../offline.js?v=192';

const PAPER_KEY = 'ddpro-kitchen-paper';
const kitchenPaper = () => { try { return localStorage.getItem(PAPER_KEY) !== '0'; } catch { return true; } };
import { openPayment } from './payment.js?v=192';

const MAX_NOTE = 200;

export function mount(el, ctx) {
  document.body.classList.add('pos-open');   // يخفي الأزرار العائمة حتى ما تغطي زر الإرسال
  let cats = [];
  let items = [];
  let tables = [];
  let filter = 'all';
  let search = '';
  let type = 'takeaway';
  let tableNo = '';
  let lines = [];          // [{key, item_id, qty, note, price}] — price: سعر خاص للواحدة (null = سعر المنيو)
  let editingPrice = null; // مفتاح السطر اللي عم يتعدّل سعره
  let quoteSeq = 0;
  let offers = [];

  const itemById = (id) => items.find((i) => i.id === id);
  // سعر الواحدة حسب نوع الطلب: سعر السفري (إن وُجد) للسفري، وإلا سعر الطاولة
  const unit = (i) => (type === 'takeaway' && i?.price_out != null ? i.price_out : i?.price);
  const qtyOf = (id) => lines.filter((l) => l.item_id === id).reduce((s, l) => s + l.qty, 0);
  const newKey = () => Math.random().toString(36).slice(2, 9);

  async function load({ quiet = false } = {}) {
    if (!quiet) setHTML(el, loadingTpl());
    let saved = recall('pos');
    // بدون نت: منفتح فورًا بالنسخة المحفوظة على الجهاز
    if (!(isOffline() && saved)) {
      const [c, i, t, o] = await Promise.all([
        sb.from('categories').select('*').eq('active', true).order('sort').order('id'),
        sb.from('menu_items').select('id, category_id, name, name_en, price, price_out, sold_out, sort, off_label, hidden').order('sort').order('id'),
        sb.from('cafe_tables').select('number, label').eq('active', true).order('number'),
        sb.from('offers').select('id, discount_type, discount_value, item_id, item_ids, except_ids, category_id, starts_at, ends_at, active'),
      ].map((q) => withTimeout(q)));
      loadRoundStep(sb);   // خطوة التقريب لحساب العروض محلياً
      const err = c.error || i.error || t.error || o.error;
      if (!err) { saved = { cats: c.data, items: i.data, tables: t.data, offers: o.data }; remember('pos', saved); markDown(false); }
      else if (isNetworkError(err) && saved) markDown(true);
      else { if (!quiet) setHTML(el, errorTpl(err)); return; }
    }
    cats = saved.cats; tables = saved.tables; offers = saved.offers;
    // كل قسم بترتيبه، والأصناف بالترتيب الذي يحدده المدير («ترتيب المنيو»)
    items = cats.flatMap((k) => saved.items.filter((x) => !x.hidden && x.category_id === k.id));
    if (!quiet || !$('[data-tiles]', el)) { renderShell(); return; }
    // تحديث لحظي (سعر أو صنف): الطلب اللي عم يتسجّل بيضل متل ما هو
    lines = lines.filter((l) => itemById(l.item_id));
    renderCats(); renderTiles();
    if (el.contains(document.activeElement) && document.activeElement.matches('[data-note], [data-price-form] input')) refreshQuote(); else renderTicket();
  }

  function renderShell() {
    setHTML(el, html`
      <div class="pos">
        <section>
          <div class="filters">
            <input class="input" type="search" data-search placeholder="بحث سريع عن صنف…" style="max-width:260px" value="${search}">
          </div>
          <div class="filters" data-cats></div>
          <div class="pos-tiles" data-tiles></div>
        </section>
        <button class="pos-bar" data-ticket-open type="button"></button>
        <div class="pos-shade" data-ticket-close></div>
        <aside class="card ticket" aria-label="الطلب الحالي">
          <div class="row" style="justify-content:space-between">
            <h3 style="font-size:17px">🧾 الطلب الحالي</h3>
            <span class="row ticket-acts"><button class="btn btn-sm btn-ghost" data-clear type="button">تفريغ</button>
              <button class="btn btn-sm ticket-x" data-ticket-close type="button">رجوع للأصناف</button></span>
          </div>
          <div class="row" style="margin-top:10px">
            <div class="seg">
              <button type="button" data-type="takeaway">🥡 سفري</button>
              <button type="button" data-type="table">🪑 طاولة</button>
            </div>
            <select class="input" data-table style="width:auto;min-width:120px">
              <option value="">اختر الطاولة</option>
              ${tables.map((t) => html`<option value="${t.number}">طاولة ${t.number}${t.label ? ` — ${t.label}` : ''}</option>`)}
            </select>
          </div>
          <div class="pos-cust" data-cust>
            <input class="input" data-cname maxlength="40" placeholder="اسم الزبون (اختياري)" aria-label="اسم الزبون (اختياري)" autocomplete="off">
            <input class="input num" data-cphone type="tel" dir="ltr" inputmode="numeric" maxlength="10" placeholder="09xxxxxxxx (اختياري)" aria-label="رقم جوال الزبون (اختياري)" autocomplete="off">
          </div>
          <div class="ticket-lines" data-lines></div>
          <div data-totals></div>
          <p class="form-error" data-err></p>
        <label class="check paper"><input type="checkbox" data-paper ${kitchenPaper() ? html`checked` : ''}> 🎫 اطبع ورقة المطبخ</label>
          <div class="row send-row">
            <button class="btn btn-gold" data-send-pay type="button" style="flex:1;min-height:48px">💵 إرسال وتحصيل</button>
            <button class="btn" data-send type="button" style="min-height:48px">إرسال للمطبخ</button>
          </div>
        </aside>
      </div>`);
    renderCats(); renderTiles(); renderTicket(); paintNet();
  }

  // على الجوال: الطلب الحالي درج جانبي، وشريط سفلي يفتحه ويعرض العدد والمجموع
  const drawer = (open) => $('.pos', el)?.classList.toggle('ticket-on', open);
  function paintBar(total) {
    const bar = $('[data-ticket-open]', el);
    if (!bar) return;
    const n = lines.reduce((s, l) => s + l.qty, 0);
    const sum = total ?? lines.reduce((s, l) => s + l.qty * (l.price ?? unit(itemById(l.item_id)) ?? 0), 0);
    bar.classList.toggle('has', n > 0);
    setHTML(bar, n ? html`<span class="num pos-n">${n}</span><b>عرض الطلب</b><span class="num">${money(sum)}</span>` : html`<b>اختر الأصناف لبدء الطلب</b>`);
  }

  let wasOffline = isOffline();
  function paintNet() {
    const send = $('[data-send]', el), pay = $('[data-send-pay]', el);
    if (!send) return;
    const off = isOffline();
    send.textContent = off ? '💾 حفظ وطباعة' : 'إرسال للمطبخ';
    pay.textContent = off ? '💵 حفظ وتحصيل' : '💵 إرسال وتحصيل';
    if (off !== wasOffline) { wasOffline = off; if (lines.length) refreshQuote(); }
  }

  function renderCats() {
    setHTML($('[data-cats]', el), html`
      <button class="btn btn-sm ${filter === 'all' ? 'on' : ''}" data-cat="all" type="button">الكل</button>
      ${cats.map((c) => html`<button class="btn btn-sm ${String(filter) === String(c.id) ? 'on' : ''}" data-cat="${c.id}" type="button" title="${c.name}">
        <span class="cat-full">${c.name}</span><span class="cat-short">${c.name.replace(/^المشروبات\s+/, '')}</span></button>`)}`);
  }

  function renderTiles() {
    // البحث بيدوّر بكل الأقسام حتى لو قسم معيّن محدد
    const list = search ? searchSorted(items, search, (i) => [i.name, i.name_en], (i) => i.name) : items.filter((i) => filter === 'all' || i.category_id === Number(filter));
    setHTML($('[data-tiles]', el), list.length ? html`${list.map((i) => html`
      <button class="pos-tile ${i.sold_out ? 'sold' : ''}" data-item="${i.id}" type="button" ${i.sold_out ? html`disabled` : ''}>
        ${qtyOf(i.id) ? html`<span class="in-cart num">${qtyOf(i.id)}</span>` : ''}
        <b>${i.name}</b><small class="num">${i.sold_out ? i.off_label || 'نفد' : money(unit(i))}</small></button>`)}`
      : emptyTpl('لا توجد أصناف'));
  }

  function renderTicket() {
    $$('[data-type]', el).forEach((b) => b.classList.toggle('on', b.dataset.type === type));
    const sel = $('[data-table]', el);
    sel.classList.toggle('hidden', type !== 'table');
    sel.value = tableNo;
    $('[data-cust]', el).classList.toggle('hidden', type !== 'takeaway');
    const box = $('[data-lines]', el);
    paintBar();
    if (!lines.length) {
      setHTML(box, html`<p class="muted" style="text-align:center;padding:24px 0">اضغط على الأصناف لإضافتها</p>`);
      setHTML($('[data-totals]', el), '');
      return;
    }
    setHTML(box, html`${lines.map((l) => {
      const it = itemById(l.item_id);
      return html`<div class="cart-line" data-key="${l.key}" style="padding:8px 0;border-bottom:1px dashed var(--line)">
        <div class="row" style="justify-content:space-between">
          <div><b style="font-size:14px">${it?.name ?? 'صنف'}</b>
            ${editingPrice === l.key ? html`<form class="price-edit" data-price-form novalidate>
                <input class="input num" name="price" type="number" min="0" max="100000000" step="1" inputmode="numeric" value="${l.price ?? unit(it) ?? ''}" aria-label="سعر الواحدة">
                <button class="btn btn-sm btn-gold" type="submit">تم</button></form>`
              : html`<button class="line-price ${l.price != null ? 'custom' : ''}" data-edit-price type="button" title="غيّر سعر الواحدة">
                <span class="num">${money(l.price ?? unit(it) ?? 0)}</span> ✎</button>
                ${l.price != null ? html`<button class="line-price" data-reset-price type="button" title="رجّع سعر المنيو">↺ سعر المنيو</button>` : ''}`}
          </div>
          <div class="stepper" style="display:flex;align-items:center;gap:6px">
            <button class="btn btn-sm" data-dec type="button" aria-label="إنقاص">−</button>
            <span class="num" style="min-width:20px;text-align:center;font-weight:800">${l.qty}</span>
            <button class="btn btn-sm btn-gold" data-inc type="button" aria-label="زيادة">+</button>
          </div>
        </div>
        <input class="input" data-note maxlength="${MAX_NOTE}" placeholder="ملاحظة (اختياري)" value="${l.note}" style="margin-top:6px;min-height:34px;font-size:13px">
        <div class="note-sug hidden" data-sug></div>
      </div>`;
    })}`);
    refreshQuote();
  }

  async function refreshQuote() {
    const box = $('[data-totals]', el);
    if (!box || !lines.length) return;
    const seq = ++quoteSeq;
    let data = null, error = null;
    if (!isOffline()) {
      box.style.opacity = '.5';
      ({ data, error } = await withTimeout(sb.rpc('quote_order', { p_items: payload().map(({ price, ...x }) => x), p_type: type }), 6000));
      if (seq !== quoteSeq || !box.isConnected) return;
    }
    if (error && isNetworkError(error)) { markDown(true); error = null; data = null; }
    box.style.opacity = '1';
    if (error) { setHTML(box, html`<p class="form-error">${errMsg(error)}</p>`); return; }
    if (!lines.length) return;
    data = data ? repriceQuote(data, payload(), ctx.settings) : localQuote();
    paintBar(data.total);
    setHTML(box, html`<div class="totals" style="border-top:1px dashed var(--line);padding-top:8px;font-size:14px">
      <div class="row" style="justify-content:space-between"><span>المجموع</span><span class="num">${money(data.subtotal)}</span></div>
      ${data.discount ? html`<div class="row" style="justify-content:space-between"><span>الخصم</span><span class="num">− ${money(data.discount)}</span></div>` : ''}
      ${data.service ? html`<div class="row" style="justify-content:space-between"><span>الخدمة</span><span class="num">${money(data.service)}</span></div>` : ''}
      ${data.tax ? html`<div class="row" style="justify-content:space-between"><span>الضريبة</span><span class="num">${money(data.tax)}</span></div>` : ''}
      <div class="row" style="justify-content:space-between;font-size:20px;font-weight:800;color:var(--gold);margin-top:4px"><span>الإجمالي</span><span class="num">${money(data.total)}</span></div>
    </div>`);
  }

  const payload = () => lines.map((l) => ({ item_id: l.item_id, qty: l.qty, note: l.note.trim() || null, ...(l.price != null ? { price: l.price } : {}) }));
  const localQuote = () => quoteLocal({ items, offers, cats, settings: ctx.settings, type }, payload());

  /** النت مقطوع: الطلب بينحفظ على الجهاز، بتنطبع ورقة المطبخ، وبيترفع لحاله بعدين */
  function saveOffline(ref, err, cust = null) {
    const q = localQuote();
    const table = type === 'table' ? Number(tableNo) : null;
    let saved;
    try {
      saved = enqueue({ ref, type, table, items: payload(), customer: cust, at: new Date().toISOString(), total: q.total, names: q.lines.map((l) => `${l.qty}× ${l.item_name}`) });
    } catch { err.textContent = 'ما قدرنا نحفظ الطلب على هالجهاز. سجّله على ورقة.'; return null; }
    const order = { id: saved.no, ref, order_type: type, table_number: table, created_at: saved.at, order_items: q.lines, ...q, customer_name: cust?.name || null, customer_phone: cust?.phone || null };
    lines = []; tableNo = ''; clearCustomer(); drawer(false);
    renderTiles(); renderTicket(); paintNet();
    toast(`انحفظ الطلب ${saved.no} على الجهاز، وبيترفع لما يرجع النت`, 'success', 6000);
    if (kitchenPaper()) printTicket(order);
    return order;
  }

  /** اقتراح صنف من الملاحظة، من نفس نوع الصنف المطلوب (مع كل كلمة) */
  function paintSug(row, l) {
    const box = $('[data-sug]', row);
    const line = itemById(l.item_id);
    const pool = items.filter((i) => !i.sold_out && i.id !== l.item_id && !lines.some((x) => x.item_id === i.id));
    const found = line && l.note.trim().length >= 2 ? suggestForLine(l.note, line, pool, { name: (x) => x.name, cat: (x) => x.category_id }) : [];
    box.classList.toggle('hidden', !found.length);
    setHTML(box, html`${found.map((x) => html`<div class="note-sug-row"><span>💡 «${x.name}» · <span class="num">${money(unit(x))}</span></span>
      <span class="row" style="gap:4px"><button class="btn btn-sm" data-sug-swap="${x.id}" type="button">بدّل</button>
      <button class="btn btn-sm btn-gold" data-sug-add="${x.id}" type="button">+ أضف</button></span></div>`)}`);
  }

  function add(id) {
    const it = itemById(id);
    if (!it || it.sold_out) return;
    if (qtyOf(id) >= 50) { toast('الحد الأقصى 50 من الصنف الواحد.', 'error'); return; }
    const l = lines.find((x) => x.item_id === id && !x.note && x.price == null);
    if (l) l.qty += 1; else lines.push({ key: newKey(), item_id: id, qty: 1, note: '', price: null });
    renderTiles(); renderTicket();
  }

  // اسم الزبون ورقمه للسفري (اختياريان)
  function customer() {
    if (type !== 'takeaway') return null;
    const name = $('[data-cname]', el).value.trim().replace(/\s+/g, ' ');
    const phone = $('[data-cphone]', el).value.replace(/[\s-]/g, '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    return name || phone ? { name, phone } : null;
  }
  function clearCustomer() { $('[data-cname]', el).value = ''; $('[data-cphone]', el).value = ''; }

  async function send(btn, andPay) {
    const err = $('[data-err]', el);
    err.textContent = '';
    if (!lines.length) { err.textContent = 'أضف صنفاً واحداً على الأقل.'; return; }
    const cust = customer();
    if (cust?.phone && !/^09\d{8}$/.test(cust.phone)) { err.textContent = 'رقم الجوال يبدأ بـ09 ويتكوّن من 10 أرقام، أو اتركه فارغاً.'; return; }
    if (type === 'table' && !tableNo) { err.textContent = 'اختر رقم الطاولة.'; return; }
    if (andPay && !ctx.shift) { err.textContent = 'لا توجد وردية مفتوحة. افتح وردية أولاً، أو استخدم "إرسال للمطبخ" والتحصيل لاحقاً.'; return; }
    await withBusy(btn, async () => {
      const ref = crypto.randomUUID();
      if (isOffline()) { const o = saveOffline(ref, err, cust); if (o && andPay) await openPayment(o, ctx); return; }
      const entry = { ref, type, table: type === 'table' ? Number(tableNo) : null, items: payload(), customer: cust };
      let { data, error } = await sendOrder(entry);
      // القاعدة لسا بلا ملف التحديث: منرجع للطريقة القديمة
      if (error?.code === 'PGRST202') ({ data, error } = await sb.rpc('pos_create_order', { p_type: type, p_table: entry.table, p_items: entry.items }));
      else if (error && isNetworkError(error)) { markDown(true); const o = saveOffline(ref, err, cust); if (o && andPay) await openPayment(o, ctx); return; }   // نفس الرقم: إذا كان واصل ما بيتكرر
      if (error) { err.textContent = errMsg(error); return; }
      if (cust) await sb.rpc('pos_set_customer', { p_ref: ref, p_name: cust.name, p_phone: cust.phone }).then(({ error: e }) => { if (e) toast(errMsg(e), 'error'); });
      clearCustomer();
      syncNow();
      toast(`تم إرسال الطلب #${data.order_id} للمطبخ`, 'success');
      const order = { id: data.order_id, total: data.total, order_type: data.order_type, table_number: data.table_number,
        customer_name: cust?.name || null, customer_phone: cust?.phone || null,
        created_at: data.created_at, subtotal: data.subtotal, discount: data.discount, service: data.service, tax: data.tax,
        order_items: data.lines.map((l) => ({ item_name: l.item_name, qty: l.qty, note: l.note, unit_price: l.unit_price, unit_discount: l.unit_discount, line_total: l.line_total })) };
      lines = []; tableNo = ''; drawer(false);
      renderTiles(); renderTicket();
      // طلب الكاشير منعتبره انطبع للمطبخ، وإذا الطاولة إلها طلب مفتوح بينضم إله
      const t = await printKitchen(order, ctx, { print: kitchenPaper() });
      if (andPay) await openPayment(t?.merged ? (ctx.feed.get(t.order_id) || order) : order, ctx);
    });
  }

  el.addEventListener('mousedown', (e) => { if (e.target.closest('[data-sug] button')) e.preventDefault(); });
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-retry]')) return load();
    if (e.target.closest('[data-ticket-open]')) return drawer(true);
    if (e.target.closest('[data-ticket-close]')) return drawer(false);
    const tile = e.target.closest('[data-item]');
    if (tile) return add(Number(tile.dataset.item));
    const c = e.target.closest('[data-cat]');
    if (c) { filter = c.dataset.cat; renderCats(); renderTiles(); return; }
    const t = e.target.closest('[data-type]');
    if (t) { type = t.dataset.type; renderTiles(); renderTicket(); return; }
    if (e.target.closest('[data-clear]')) { lines = []; editingPrice = null; renderTiles(); renderTicket(); return; }
    const line = e.target.closest('[data-key]');
    const sw = e.target.closest('[data-sug-swap]'), sa = e.target.closest('[data-sug-add]');
    if (line && (sw || sa)) {
      const l = lines.find((x) => x.key === line.dataset.key);
      if (sa) return add(Number(sa.dataset.sugAdd));
      if (l) {   // بدّل الصنف بالمقترح، والملاحظة بتنمسح لأنها صارت هي الصنف
        const to = Number(sw.dataset.sugSwap);
        const same = lines.find((x) => x !== l && x.item_id === to && !x.note && x.price == null);
        if (same) { same.qty = Math.min(50, same.qty + l.qty); lines = lines.filter((x) => x !== l); }
        else Object.assign(l, { item_id: to, note: '', price: null });
        renderTiles(); renderTicket();
      }
      return;
    }
    if (line) {
      const l = lines.find((x) => x.key === line.dataset.key);
      if (!l) return;
      if (e.target.closest('[data-edit-price]')) {
        editingPrice = l.key; renderTicket();
        const inp = $(`[data-key="${l.key}"] [data-price-form] input`, el); inp?.focus(); inp?.select();
        return;
      }
      if (e.target.closest('[data-reset-price]')) { l.price = null; renderTicket(); return; }
      if (e.target.closest('[data-inc]')) { if (qtyOf(l.item_id) >= 50) return; l.qty += 1; }
      else if (e.target.closest('[data-dec]')) { l.qty -= 1; if (l.qty <= 0) lines = lines.filter((x) => x !== l); }
      else return;
      renderTiles(); renderTicket();
      return;
    }
    const sp = e.target.closest('[data-send-pay]');
    if (sp) return send(sp, true);
    const s = e.target.closest('[data-send]');
    if (s) return send(s, false);
  });
  // حفظ السعر الخاص للسطر
  el.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-price-form]');
    if (!f) return;
    e.preventDefault();
    const l = lines.find((x) => x.key === f.closest('[data-key]').dataset.key);
    const v = f.elements.price.value.trim();
    const price = Number(v);
    if (v === '' || !Number.isInteger(price) || price < 0 || price > 100000000) { toast('اكتب سعر صحيح.', 'error'); return; }
    if (l) l.price = price === unit(itemById(l.item_id)) ? null : price;
    editingPrice = null; renderTicket();
  });
  el.addEventListener('input', (e) => {
    if (e.target.matches('[data-search]')) { search = e.target.value.trim(); renderTiles(); return; }
    if (e.target.matches('[data-note]')) {
      const row = e.target.closest('[data-key]');
      const l = lines.find((x) => x.key === row.dataset.key);
      if (l) { l.note = e.target.value.slice(0, MAX_NOTE); paintSug(row, l); }
    }
  });
  el.addEventListener('change', (e) => {
    if (e.target.matches('[data-paper]')) { try { localStorage.setItem(PAPER_KEY, e.target.checked ? '1' : '0'); } catch { /* تجاهل */ } }
    if (e.target.matches('[data-table]')) tableNo = e.target.value;
  });

  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') drawer(false); });
  onOfflineChange(() => { if (el.isConnected) paintNet(); });
  const live = () => { if (!isOffline()) load({ quiet: true }); };
  ctx.menuListeners.add(live);
  load();
  return () => { ctx.menuListeners.delete(live); document.body.classList.remove('pos-open'); };
}
