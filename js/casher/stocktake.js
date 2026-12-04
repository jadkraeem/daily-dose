// تبويب الجرد اليومي/الأسبوعي/الشهري (المدير)
import { sb, html, setHTML, $, $$, fmtNum, addDays, dayStart, downloadCSV, toast, fmtDateTime, openModal, errMsg, withBusy, confirmDialog } from '../common.js?v=160';
import { loadingTpl, errorTpl, emptyTpl } from './util.js?v=160';
import { presetRange, rangeBarTpl } from './reports.js?v=160';

export function mount(el, ctx) {
  let preset = 'today';
  let [from, to] = presetRange(preset);
  let rows = [];
  let cats = [];
  let menu = [];   // id, name, category_id (لخانات الجرد)
  const counters = () => (Array.isArray(ctx.settings?.stock_counters) ? ctx.settings.stock_counters : []);

  async function load() {
    setHTML(el, html`${rangeBarTpl(preset, from, to)}<div id="s-body">${loadingTpl('جارٍ إعداد الجرد…')}</div>`);
    const [inv, c, m] = await Promise.all([
      sb.rpc('report_inventory', { p_from: dayStart(from).toISOString(), p_to: dayStart(to).toISOString() }),
      sb.from('categories').select('id, name').order('sort').order('id'),
      sb.from('menu_items').select('id, name, category_id').order('sort').order('id'),
    ]);
    const { data, error } = inv;
    cats = c.data || []; menu = m.data || [];
    const body = $('#s-body', el);
    if (!body) return;
    if (error) { setHTML(body, errorTpl(error)); return; }
    rows = data;
    render(body);
  }

  function render(body) {
    const tracked = rows.filter((r) => r.track_stock);
    const untracked = rows.filter((r) => !r.track_stock && r.sold_qty > 0);
    const label = `${from} → ${addDays(to, -1)}`;
    if (!rows.length) { setHTML(body, emptyTpl('لا توجد أصناف')); return; }

    setHTML(body, html`
      <div class="page-head">
        <h2>الجرد <span class="muted num" style="font-size:14px">${label}</span></h2>
        <div class="row no-print">
          <button class="btn btn-sm" data-csv type="button">⬇ تصدير CSV</button>
          <button class="btn btn-sm" data-print type="button">🖨 طباعة</button>
        </div>
      </div>
      <p class="print-only">Daily Dose — تقرير جرد ${label} — طُبع في ${fmtDateTime(new Date())}</p>

      <div class="section"><div class="row" style="justify-content:space-between;margin-bottom:8px"><h3>🧮 خانات الجرد</h3>
        <button class="btn btn-sm no-print" data-counter-new type="button">+ خانة جديدة</button></div>
        ${counters().length ? html`<div class="counter-grid">${counters().map((k, i) => {
          const v = counterValue(k);
          return html`<article class="card counter-card" data-counter="${i}">
            <small class="muted">${k.name}</small><b class="num">${fmtNum(v.qty)}</b>
            <small class="muted">${v.items} صنف${v.top ? ` · الأكثر: ${v.top}` : ''}</small>
            <div class="row no-print" style="gap:6px;margin-top:6px"><button class="btn btn-sm" data-counter-edit type="button">تعديل</button>
            <button class="btn btn-sm btn-ghost" data-counter-del type="button">حذف</button></div></article>`;
        })}</div>`
        : html`<p class="muted">اعمل خانة لأي شي بدك تعدّه بالفترة: مثلًا «الأراكيل» (القسم كلّه) أو «القهوة التركية» (أصناف بتختارها).</p>`}
      </div>

      <div class="section"><h3>الأصناف المتتبَّعة</h3>
        ${tracked.length ? html`<div class="table-wrap"><table class="data">
          <thead><tr><th>الصنف</th><th>القسم</th><th>رصيد البداية</th><th>+ توريد</th><th>− مبيع</th><th>− تالف</th><th>± تصحيح</th><th>+ مرتجع</th><th>رصيد النهاية</th><th>الحالي</th></tr></thead>
          <tbody>${tracked.map((r) => html`<tr>
            <td><b>${r.name}</b></td><td>${r.category}</td>
            <td class="num">${r.opening_qty}</td><td class="num">${r.restocked || ''}</td><td class="num">${r.sold_qty || ''}</td>
            <td class="num">${r.wasted || ''}</td><td class="num">${r.adjusted || ''}</td><td class="num">${r.returned || ''}</td>
            <td class="num"><b>${r.closing_qty}</b></td>
            <td class="num"><span class="badge ${r.current_qty <= 0 ? 'badge-danger' : r.current_qty <= r.low_stock_threshold ? 'badge-warn' : ''}">${r.current_qty}</span></td>
          </tr>`)}</tbody></table></div>`
          : emptyTpl('لا توجد أصناف متتبَّعة', 'فعّل تتبّع المخزون من تبويب المنيو.')}
      </div>

      <div class="section"><h3>مبيعات الأصناف غير المتتبَّعة</h3>
        ${untracked.length ? html`<div class="table-wrap"><table class="data">
          <thead><tr><th>الصنف</th><th>القسم</th><th>الكمية المباعة</th></tr></thead>
          <tbody>${untracked.map((r) => html`<tr><td>${r.name}</td><td>${r.category}</td><td class="num">${fmtNum(r.sold_qty)}</td></tr>`)}</tbody>
          </table></div>` : emptyTpl('لا توجد مبيعات لأصناف غير متتبَّعة')}
      </div>`);
  }

  /** كم انباع من الخانة بالفترة المختارة */
  function counterValue(k) {
    const catIds = new Set(k.cats || []), itemIds = new Set(k.items || []);
    const ids = new Set(menu.filter((m) => catIds.has(m.category_id) || itemIds.has(m.id)).map((m) => m.id));
    const hit = rows.filter((r) => ids.has(r.id));
    const top = [...hit].sort((a, b) => b.sold_qty - a.sold_qty)[0];
    return { qty: hit.reduce((a, r) => a + Number(r.sold_qty || 0), 0), items: ids.size, top: top?.sold_qty ? top.name : '' };
  }

  async function saveCounters(list) {
    const { error } = await sb.from('settings').update({ stock_counters: list }).eq('id', 1);
    if (error) { toast(/stock_counters/.test(error.message || '') ? 'القاعدة بدها ملف التحديث dd_0031.' : errMsg(error), 'error', 6000); return false; }
    ctx.settings.stock_counters = list;
    return true;
  }

  function counterForm(i = null) {
    const cur = i === null ? { name: '', cats: [], items: [] } : counters()[i];
    const selC = new Set(cur.cats || []), selI = new Set(cur.items || []);
    const m = openModal(i === null ? 'خانة جرد جديدة' : 'تعديل خانة الجرد', html`<form novalidate>
      <div class="field"><label for="ct-name">اسم الخانة</label><input class="input" id="ct-name" name="name" maxlength="40" value="${cur.name}" placeholder="مثال: الأراكيل"></div>
      <p class="muted" style="font-size:13px;margin-bottom:6px">علّم قسم كامل، أو أصناف معيّنة:</p>
      <input class="input" type="search" data-ct-search placeholder="🔍 دوّر على صنف…" style="margin-bottom:6px">
      <div class="items-pick">${cats.map((c) => html`<div class="pick-group">
        <label class="check pick-head"><input type="checkbox" data-ct-cat="${c.id}" ${selC.has(c.id) ? html`checked` : ''}> <b>${c.name}</b> <span class="muted">(القسم كلّه)</span></label>
        ${menu.filter((x) => x.category_id === c.id).map((x) => html`<label class="check" data-ct-name="${x.name}"><input type="checkbox" data-ct-item="${x.id}" ${selI.has(x.id) ? html`checked` : ''}> ${x.name}</label>`)}
      </div>`)}</div>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-gold" type="submit">حفظ</button></form>`);
    const f = $('form', m.body);
    $('[data-ct-search]', f).addEventListener('input', (e) => {
      const q = e.target.value.trim();
      $$('[data-ct-name]', f).forEach((x) => x.classList.toggle('hidden', !!q && !x.dataset.ctName.includes(q)));
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = f.elements.name.value.trim();
      const cs = $$('[data-ct-cat]:checked', f).map((x) => Number(x.dataset.ctCat));
      const it = $$('[data-ct-item]:checked', f).map((x) => Number(x.dataset.ctItem));
      if (!name) { $('.form-error', f).textContent = 'اكتب اسم الخانة.'; return; }
      if (!cs.length && !it.length) { $('.form-error', f).textContent = 'علّم قسم أو صنف واحد ع الأقل.'; return; }
      const list = [...counters()];
      const row = { name, cats: cs, items: it };
      if (i === null) list.push(row); else list[i] = row;
      await withBusy(f.querySelector('[type=submit]'), async () => {
        if (await saveCounters(list)) { m.close(); toast('انحفظت الخانة', 'success'); render($('#s-body', el)); }
      });
    });
  }

  function exportCSV() {
    const out = [
      ['جرد Daily Dose', `${from} إلى ${addDays(to, -1)}`], [],
      ...(counters().length ? [['خانات الجرد'], ['الخانة', 'الكمية المباعة'], ...counters().map((k) => [k.name, counterValue(k).qty]), []] : []),
      ['الصنف', 'القسم', 'متتبَّع', 'رصيد البداية', 'توريد', 'مبيع', 'تالف', 'تصحيح', 'مرتجع', 'رصيد النهاية', 'الحالي'],
      ...rows.map((r) => [r.name, r.category, r.track_stock ? 'نعم' : 'لا',
        r.track_stock ? r.opening_qty : '', r.restocked, r.sold_qty, r.wasted, r.adjusted, r.returned,
        r.track_stock ? r.closing_qty : '', r.track_stock ? r.current_qty : '']),
    ];
    downloadCSV(`dailydose-stocktake-${from}_${addDays(to, -1)}.csv`, out);
  }

  el.addEventListener('click', (e) => {
    const p = e.target.closest('[data-preset]');
    if (p) { preset = p.dataset.preset; [from, to] = presetRange(preset); load(); return; }
    if (e.target.closest('[data-apply]')) {
      const f = $('[data-from]', el).value;
      const t = $('[data-to]', el).value;
      if (!f || !t || t < f) { toast('اختر فترة صحيحة (تاريخ النهاية بعد البداية).', 'error'); return; }
      preset = 'custom'; from = f; to = addDays(t, 1); load(); return;
    }
    if (e.target.closest('[data-retry]')) return load();
    if (e.target.closest('[data-csv]') && rows.length) return exportCSV();
    if (e.target.closest('[data-print]')) window.print();
    if (e.target.closest('[data-counter-new]')) return counterForm();
    const card = e.target.closest('[data-counter]');
    if (card && e.target.closest('[data-counter-edit]')) return counterForm(Number(card.dataset.counter));
    if (card && e.target.closest('[data-counter-del]')) {
      const i = Number(card.dataset.counter);
      confirmDialog(`حذف خانة «${counters()[i].name}»؟`, { danger: true, okLabel: 'حذف' }).then(async (yes) => {
        if (yes && await saveCounters(counters().filter((_, n) => n !== i))) render($('#s-body', el));
      });
    }
  });

  load();
}
