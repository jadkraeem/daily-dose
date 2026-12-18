// المخزون والكميات: الكاشير بيضيف ويورّد ويحدد حد التنبيه · التالف وتصحيح الجرد لصاحب المحل
import {
  sb, html, setHTML, $, toast, errMsg, withBusy, openModal, formData, fmtDateTime,
} from '../common.js?v=188';
import { loadingTpl, errorTpl, emptyTpl, intOr } from './util.js?v=188';
import { fmtQty, levelBadge, levelOf, moveIngredientForm } from './ingredients.js?v=188';

const REASON = { restock: 'توريد', sale: 'بيع', waste: 'تالف', adjust: 'تصحيح جرد', cancel: 'إرجاع (إلغاء طلب)' };

export function mount(el, ctx) {
  let items = [];
  let moves = [];
  let untracked = [];
  let ings = [];   // المواد الخام (الكميات بس، بلا أسعار)

  async function load() {
    if (!items.length) setHTML(el, loadingTpl());
    const [i, m, p, g] = await Promise.all([
      sb.from('menu_items').select('id, name, track_stock, stock_qty, low_stock_threshold, available, categories(name)')
        .order('name'),
      sb.from('stock_movements').select('id, change, reason, note, created_at, order_id, created_by, menu_items(name)')
        .order('created_at', { ascending: false }).limit(60),
      sb.from('profiles').select('id, full_name'),
      sb.rpc('ingredients_stock'),
    ]);
    ings = g.error ? [] : g.data;
    if (i.error) { setHTML(el, errorTpl(i.error)); return; }
    items = i.data.filter((x) => x.track_stock).sort((a, b) => (a.stock_qty - a.low_stock_threshold) - (b.stock_qty - b.low_stock_threshold));
    untracked = i.data.filter((x) => !x.track_stock);
    const names = new Map((p.data || []).map((x) => [x.id, x.full_name]));
    moves = (m.error ? [] : m.data).map((mv) => ({ ...mv, by: names.get(mv.created_by) }));
    render();
    ctx.checkStock?.();
  }

  function status(it) {
    if (it.stock_qty <= 0) return html`<span class="badge badge-danger">نفد</span>`;
    if (it.stock_qty <= it.low_stock_threshold) return html`<span class="badge badge-warn">منخفض</span>`;
    return html`<span class="badge badge-ok">جيد</span>`;
  }

  function render() {
    const low = items.filter((i) => i.stock_qty <= i.low_stock_threshold);
    setHTML(el, html`
      <div class="page-head"><h2>المخزون والكميات</h2>
        <button class="btn btn-add" data-track type="button">+ إضافة صنف للمخزون</button></div>
      <p class="muted" style="margin-bottom:12px">المبيعات بتنخصم لحالها، والطلب المحذوف بيرجّع كميته. لما الكمية توصل لحد التنبيه بيجيك تنبيه.</p>
      ${low.length ? html`<div class="card stock-alert" role="alert"><h3>⚠️ ${low.length} ${low.length === 1 ? 'صنف بدو' : 'أصناف بدها'} توريد</h3>
        <div class="row">${low.map((x) => html`<span class="badge ${x.stock_qty <= 0 ? 'badge-danger' : 'badge-warn'}">${x.name}: ${x.stock_qty <= 0 ? 'نفد' : `باقي ${x.stock_qty}`}</span>`)}</div></div>` : ''}

      ${items.length ? html`<div class="table-wrap section"><table class="data">
        <thead><tr><th>الصنف</th><th>القسم</th><th>الكمية</th><th>حد التنبيه</th><th>الحالة</th><th></th></tr></thead>
        <tbody>${items.map((it) => html`<tr data-id="${it.id}">
          <td><b>${it.name}</b></td><td>${it.categories?.name ?? ''}</td>
          <td class="num"><b>${it.stock_qty}</b></td><td class="num">${it.low_stock_threshold}</td>
          <td>${status(it)}</td>
          <td><div class="row">
            <button class="btn btn-sm btn-ok" data-act="restock" type="button">+ إضافة كمية</button>
            <button class="btn btn-sm" data-limit type="button">حد التنبيه</button>
            ${ctx.can('inventory') ? html`<button class="btn btn-sm btn-danger" data-act="waste" type="button">− تالف</button>
            <button class="btn btn-sm" data-act="adjust" type="button">جرد فعلي</button>
            <button class="btn btn-sm btn-ghost" data-untrack type="button">إيقاف التتبّع</button>` : ''}
          </div></td></tr>`)}</tbody></table></div>`
        : emptyTpl('لسا ما في أصناف بالمخزون', 'اضغط «إضافة صنف للمخزون» واكتب الكمية الموجودة.')}

      ${ings.length ? html`<div class="section"><h3>🧂 المواد الخام</h3>
        <p class="muted" style="margin-bottom:8px">بتنخصم لحالها مع كل بيعة حسب مقادير الصنف. لما توصل بضاعة اضغط «+ توريد».${ctx.can('inventory') ? ' الأسعار والمقادير من «التكلفة والمقادير».' : ''}</p>
        <div class="table-wrap"><table class="data">
        <thead><tr><th>المادة</th><th>بالمخزون</th><th>نبّهني عند</th><th>الحالة</th><th></th></tr></thead>
        <tbody>${[...ings].sort((a, b) => ({ out: 0, low: 1, ok: 2 }[levelOf(a)] - { out: 0, low: 1, ok: 2 }[levelOf(b)])).map((x) => html`<tr data-ing="${x.id}">
          <td><b>${x.name}</b></td><td class="num"><b>${fmtQty(x.stock_qty, x.unit)}</b></td><td class="num">${fmtQty(x.low_threshold, x.unit)}</td>
          <td>${levelBadge(x)}</td>
          <td><button class="btn btn-sm btn-ok" data-ing-restock type="button">+ توريد</button></td></tr>`)}</tbody></table></div></div>` : ''}

      <div class="section"><h3>آخر الحركات</h3>
        ${moves.length ? html`<div class="table-wrap"><table class="data">
          <thead><tr><th>الوقت</th><th>الصنف</th><th>الحركة</th><th>الكمية</th><th>ملاحظة</th><th>بواسطة</th></tr></thead>
          <tbody>${moves.map((mv) => html`<tr>
            <td class="num">${fmtDateTime(mv.created_at)}</td><td>${mv.menu_items?.name ?? '—'}</td>
            <td>${REASON[mv.reason]}${mv.order_id ? html` <span class="muted num">#${mv.order_id}</span>` : ''}</td>
            <td class="num" style="color:${mv.change > 0 ? 'var(--ok)' : 'var(--danger)'}">${mv.change > 0 ? '+' : ''}${mv.change}</td>
            <td class="wrap">${mv.note ?? ''}</td><td>${mv.by ?? (mv.reason === 'sale' ? 'زبون' : '—')}</td></tr>`)}
          </tbody></table></div>` : emptyTpl('لا توجد حركات بعد')}
      </div>`);
  }

  function moveForm(it, act) {
    const titles = { restock: `توريد — ${it.name}`, waste: `تسجيل تالف — ${it.name}`, adjust: `جرد فعلي — ${it.name}` };
    const label = act === 'adjust' ? 'الكمية الموجودة فعلياً الآن' : 'الكمية';
    const m = openModal(titles[act], html`
      <form novalidate>
        <p class="muted" style="margin-bottom:12px">الكمية الحالية في النظام: <b class="num">${it.stock_qty}</b></p>
        <div class="field"><label for="mv-qty">${label}</label>
          <input class="input" id="mv-qty" name="qty" type="number" min="${act === 'adjust' ? 0 : 1}" step="1" inputmode="numeric" required></div>
        <div class="field"><label for="mv-note">ملاحظة (اختياري)</label>
          <input class="input" id="mv-note" name="note" maxlength="200"></div>
        <p class="form-error" role="alert"></p>
        <button class="btn btn-gold" type="submit">حفظ</button>
      </form>`);
    const form = $('form', m.body);
    const err = $('.form-error', form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = formData(form);
      const q = intOr(f.qty);
      if (q === null || q < 0 || (act !== 'adjust' && q === 0)) { err.textContent = 'أدخل كمية صحيحة.'; return; }
      const change = act === 'restock' ? q : act === 'waste' ? -q : q - it.stock_qty;
      if (change === 0) { err.textContent = 'الكمية مطابقة للنظام، لا حاجة لتصحيح.'; return; }
      await withBusy(form.querySelector('[type=submit]'), async () => {
        const { error } = await sb.rpc('adjust_stock', { p_item_id: it.id, p_change: change, p_reason: act, p_note: (f.note || '').trim() || null });
        if (error) { err.textContent = errMsg(error); return; }
        m.close(); toast('تم تحديث المخزون', 'success'); load();
      });
    });
  }

  function trackForm() {
    if (!untracked.length) return toast('كل أصناف المنيو صارت بالمخزون. الصنف الجديد ضيفه أولاً من «إدارة المنيو».');
    const m = openModal('إضافة صنف للمخزون', html`
      <form novalidate>
        <div class="field"><label for="tr-item">الصنف (من المنيو)</label><select class="input" id="tr-item" name="item">
          <option value="">-- اختر الصنف --</option>${untracked.map((x) => html`<option value="${x.id}">${x.name}</option>`)}</select></div>
        <div class="field"><label for="tr-qty">الكمية الموجودة هلق</label><input class="input num" id="tr-qty" name="qty" type="number" min="1" step="1" inputmode="numeric"></div>
        <div class="field"><label for="tr-low">نبّهني لما يوصل لـ</label><input class="input num" id="tr-low" name="low" type="number" min="0" step="1" inputmode="numeric" value="5"></div>
        <p class="form-error" role="alert"></p><button class="btn btn-gold" type="submit">إضافة</button>
      </form>`);
    const f = $('form', m.body);
    const err = $('.form-error', f);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(f);
      const it = untracked.find((x) => x.id === Number(d.item));
      const qty = intOr(d.qty), low = intOr(d.low);
      if (!it) { err.textContent = 'اختر الصنف.'; return; }
      if (!qty || qty < 1) { err.textContent = 'اكتب الكمية الموجودة (1 أو أكثر).'; return; }
      if (low === null || low < 0) { err.textContent = 'حد التنبيه غير صالح.'; return; }
      await withBusy(f.querySelector('[type=submit]'), async () => {
        // الكمية أولاً ثم تشغيل التتبّع، حتى ما يطلع الصنف «نفد» ولو للحظة
        if (qty > it.stock_qty) {
          const r = await sb.rpc('adjust_stock', { p_item_id: it.id, p_change: qty - it.stock_qty, p_reason: 'restock', p_note: 'رصيد افتتاحي' });
          if (r.error) { err.textContent = errMsg(r.error); return; }
        }
        const { error } = await sb.from('menu_items').update({ track_stock: true, low_stock_threshold: low }).eq('id', it.id);
        if (error) { err.textContent = errMsg(error); return; }
        m.close(); toast(`انضاف «${it.name}» للمخزون`, 'success'); load();
      });
    });
  }

  function limitForm(it) {
    const m = openModal(`حد التنبيه — ${it.name}`, html`<form novalidate>
      <div class="field"><label for="lm-low">نبّهني لما تصير الكمية</label><input class="input num" id="lm-low" name="low" type="number" min="0" step="1" value="${it.low_stock_threshold}"></div>
      <p class="form-error" role="alert"></p><button class="btn btn-gold" type="submit">حفظ</button></form>`);
    const f = $('form', m.body);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const low = intOr(formData(f).low);
      if (low === null || low < 0) { $('.form-error', f).textContent = 'رقم غير صالح.'; return; }
      const { error } = await sb.from('menu_items').update({ low_stock_threshold: low }).eq('id', it.id);
      if (error) { $('.form-error', f).textContent = errMsg(error); return; }
      m.close(); toast('تم الحفظ', 'success'); load();
    });
  }

  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-retry]')) return load();
    if (e.target.closest('[data-track]')) return trackForm();
    const ir = e.target.closest('[data-ing-restock]');
    if (ir) {
      const x = ings.find((y) => y.id === Number(ir.closest('[data-ing]').dataset.ing));
      if (x) moveIngredientForm(x, 'restock', { isManager: false, onDone: load });
      return;
    }
    const own = e.target.closest('[data-limit], [data-untrack]');
    if (own) {
      const x = items.find((y) => y.id === Number(own.closest('[data-id]').dataset.id));
      if (own.matches('[data-limit]')) return limitForm(x);
      const { error } = await sb.from('menu_items').update({ track_stock: false }).eq('id', x.id);
      if (error) return toast(errMsg(error), 'error');
      toast(`توقّف تتبّع «${x.name}»`, 'success'); return load();
    }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const it = items.find((x) => x.id === Number(b.closest('[data-id]').dataset.id));
    if (it) moveForm(it, b.dataset.act);
  });

  // تحديث حي: كل طلب جديد بيغيّر الكميات
  let timer;
  const onOrders = () => { clearTimeout(timer); timer = setTimeout(load, 700); };
  ctx.ordersListeners.add(onOrders);
  load();
  return () => { ctx.ordersListeners.delete(onOrders); clearTimeout(timer); };
}
