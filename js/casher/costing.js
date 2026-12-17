// التكلفة والمقادير (لصاحب المحل): المواد الخام بأسعارها، ومقادير كل صنف ← التكلفة والربح بينحسبوا لحالهم.
// كل بيعة بتخصم المواد لحالها (dd_0033)، ولما مادة تقرّب تخلص بيطلع تنبيه بـ«الإخطارات».
import { sb, html, setHTML, $, toast, errMsg, withBusy, openModal, confirmDialog, formData, money, fmtNum, fmtDateTime } from '../common.js?v=170';
import { loadingTpl, errorTpl, emptyTpl } from './util.js?v=170';
import { UNITS, fmtQty, fmtCost, unitCost, qtyFieldTpl, readQty, entryUnits, levelOf, levelBadge, moveIngredientForm } from './ingredients.js?v=170';
import { libraryFor, matchMaterial } from '../recipe-suggest.js?v=170';

const REASON = { restock: 'توريد', sale: 'بيع', waste: 'تالف', adjust: 'جرد فعلي', cancel: 'إرجاع (حذف/تعديل طلب)' };
const TARGET = 30;   // نسبة التكلفة المريحة من سعر البيع
const pctClass = (p) => (p == null ? '' : p <= TARGET ? 'ok' : p <= 40 ? 'warn' : 'danger');
const round500Up = (n) => Math.ceil(n / 500) * 500;

export function mount(el, ctx) {
  const cur = ctx.settings?.currency || 'ل.س';
  let view = 'items';
  let items = [], cats = [], ings = [], recipes = [], moves = [];
  let q = '', cat = 'all', only = 'all';
  let editId = null, draft = [], dirty = false;

  const ingById = (id) => ings.find((i) => i.id === id);
  const linesOf = (itemId) => recipes.filter((r) => r.item_id === itemId);
  const costOfLines = (lines) => lines.reduce((s, l) => { const i = ingById(l.ingredient_id); return s + (i ? unitCost(i) * Number(l.qty || 0) : 0); }, 0);
  const costOf = (itemId) => costOfLines(linesOf(itemId));
  const noPrice = (i) => !(Number(i.pack_price) > 0);
  const missingOf = (lines) => lines.map((l) => ingById(l.ingredient_id)).filter((i) => i && noPrice(i));   // مواد بلا سعر: التكلفة ناقصة
  const pctOf = (cost, price) => (price > 0 ? (cost / price) * 100 : null);

  async function load() {
    if (!items.length) setHTML(el, loadingTpl());
    const [m, c, d] = await Promise.all([
      sb.from('menu_items').select('id, name, price, category_id, sort').order('sort').order('id'),
      sb.from('categories').select('id, name, sort').order('sort').order('id'),
      sb.rpc('costing_data'),
    ]);
    const e = m.error || c.error || d.error;
    if (e) { setHTML(el, errorTpl(e)); return; }
    items = m.data; cats = c.data;
    ings = d.data.ingredients.map((i) => ({ ...i, stock_qty: Number(i.stock_qty), low_threshold: Number(i.low_threshold), pack_size: Number(i.pack_size) }));
    recipes = d.data.recipes.map((r) => ({ ...r, qty: Number(r.qty) }));
    moves = d.data.moves;
    if (editId && !dirty) draft = linesOf(editId).map((l) => ({ ...l }));
    render();
  }

  // ---------- الرسم ----------
  function render() {
    const withRecipe = items.filter((it) => linesOf(it.id).length);
    const incomplete = withRecipe.filter((it) => missingOf(linesOf(it.id)).length);
    const pctIf = (it) => (missingOf(linesOf(it.id)).length ? null : pctOf(costOf(it.id), it.price));
    const pcts = withRecipe.map(pctIf).filter((p) => p != null);
    const avg = pcts.length ? pcts.reduce((a, b) => a + b, 0) / pcts.length : null;
    const heavy = withRecipe.filter((it) => (pctIf(it) ?? 0) > 40);
    const unpriced = ings.filter(noPrice);
    const low = ings.filter((i) => levelOf(i) !== 'ok');
    const scroll = scrollY;
    setHTML(el, html`
      <div class="page-head"><h2>التكلفة والمقادير</h2>
        <div class="row"><button class="btn btn-add" data-new-ing type="button">+ مادة خام</button></div></div>
      <p class="muted" style="margin:-6px 0 14px">اكتب سعر كل مادة خام مرة وحدة، وبعدين مقادير كل صنف: التكلفة والربح بينحسبوا لحالهم. كل بيعة بتخصم المواد من المخزون، ولما مادة تقرّب تخلص بيجيك تنبيه.</p>

      <div class="kpis">
        <div class="kpi"><small>أصناف إلها مقادير</small><b class="num">${fmtNum(withRecipe.length)}</b><small>من ${fmtNum(items.length)} صنف${incomplete.length ? ` · ${fmtNum(incomplete.length)} ناقصها سعر` : ''}</small></div>
        <div class="kpi ${avg != null && avg > 40 ? '' : 'gold'}"><small>متوسط نسبة التكلفة</small><b class="num">${avg == null ? '—' : Math.round(avg) + '٪'}</b><small>المريح: ${TARGET}٪ أو أقل</small></div>
        <div class="kpi"><small>أصناف ربحها قليل</small><b class="num" style="${heavy.length ? 'color:var(--danger)' : ''}">${fmtNum(heavy.length)}</b><small>تكلفتها أكتر من 40٪</small></div>
        <div class="kpi"><small>مواد قرّبت تخلص</small><b class="num" style="${low.length ? 'color:var(--warn)' : ''}">${fmtNum(low.length)}</b><small>من ${fmtNum(ings.length)} مادة</small></div>
      </div>

      ${unpriced.length ? html`<div class="card notice-soft">⚠️ <b>${fmtNum(unpriced.length)}</b> مادة بلا سعر: ${unpriced.map((i) => i.name).join('، ')}. اكتب سعرها من «المواد الخام» ← «تعديل» لتكتمل التكلفة.</div>` : ''}

      <div class="seg cost-views" role="tablist">
        ${[['items', '🍽️ الأصناف والتكلفة'], ['ings', '🧂 المواد الخام'], ['moves', '🔄 الحركات']].map(([k, l]) => html`<button type="button" role="tab" class="${view === k ? 'on' : ''}" aria-selected="${view === k}" data-view="${k}">${l}</button>`)}
      </div>
      <div class="cost-body">${view === 'items' ? itemsTpl() : view === 'ings' ? ingsTpl() : movesTpl()}</div>`);
    if (view === 'items' && editId) paintEditor();
    scrollTo(0, scroll);
  }

  function itemsTpl() {
    const nq = q.trim();
    const list = items.filter((it) => (cat === 'all' || String(it.category_id) === cat) && (!nq || it.name.includes(nq))
      && (only === 'all' || (only === 'none' ? !linesOf(it.id).length : only === 'heavy' ? !missingOf(linesOf(it.id)).length && (pctOf(costOf(it.id), it.price) ?? 0) > 40 : linesOf(it.id).length)));
    return html`<div class="cost-layout ${editId ? 'editing' : ''}">
      <div class="cost-list">
        <div class="filters">
          <input class="input" type="search" data-q placeholder="🔍 دوّر على صنف…" value="${q}" style="max-width:240px">
          <select class="input" data-cat style="width:auto"><option value="all">كل الأقسام</option>
            ${cats.map((c) => html`<option value="${c.id}" ${String(c.id) === cat ? html`selected` : ''}>${c.name}</option>`)}</select>
          <select class="input" data-only style="width:auto">
            ${[['all', 'كل الأصناف'], ['done', 'إلها مقادير'], ['none', 'بلا مقادير'], ['heavy', 'ربحها قليل']].map(([k, l]) => html`<option value="${k}" ${only === k ? html`selected` : ''}>${l}</option>`)}</select>
        </div>
        ${!ings.length ? html`<div class="card notice-soft">ابدأ بإضافة المواد الخام (بن، حليب، سكر…) بسعر العبوة، وبعدين افتح أي صنف واكتب مقاديره. <button class="btn btn-sm btn-gold" data-new-ing type="button">+ أول مادة خام</button></div>` : ''}
        ${list.length ? html`<div class="table-wrap"><table class="data cost-table">
          <thead><tr><th>الصنف</th><th>سعر البيع</th><th>التكلفة</th><th>الربح بالقطعة</th><th>نسبة التكلفة</th><th></th></tr></thead>
          <tbody>${list.map((it) => {
            const n = linesOf(it.id).length, cost = costOf(it.id), miss = missingOf(linesOf(it.id)), p = miss.length ? null : pctOf(cost, it.price);
            return html`<tr data-item="${it.id}" class="${editId === it.id ? 'on' : ''}">
              <td><b>${it.name}</b><small class="muted"> · ${cats.find((c) => c.id === it.category_id)?.name ?? ''}</small></td>
              <td class="num">${money(it.price)}</td>
              <td class="num">${n ? money(Math.round(cost)) : html`<span class="muted">—</span>`}${miss.length ? html` <span class="badge badge-warn" title="${miss.map((i) => i.name).join('، ')}">ناقص سعر ${miss.length}</span>` : ''}</td>
              <td class="num">${n && !miss.length && it.price > 0 ? html`<b style="color:${it.price - cost < 0 ? 'var(--danger)' : 'var(--ok)'}">${money(Math.round(it.price - cost))}</b>` : ''}</td>
              <td class="bar-cell">${n && p != null ? html`<div class="pct ${pctClass(p)}"><span class="num">${Math.round(p)}٪</span><div class="bar-track"><div class="bar" style="width:${Math.min(100, p)}%"></div></div></div>` : ''}</td>
              <td><button class="btn btn-sm ${n ? '' : 'btn-gold'}" data-edit type="button">${n ? `✎ المقادير (${n})` : '+ المقادير'}</button></td></tr>`;
          })}</tbody></table></div>` : emptyTpl('ما في أصناف بهالبحث')}
      </div>
      <aside class="cost-editor card" id="cost-editor" ${editId ? '' : 'hidden'}></aside>
    </div>`;
  }

  function ingsTpl() {
    const low = ings.filter((i) => levelOf(i) !== 'ok');
    return html`
      ${low.length ? html`<div class="card stock-alert" role="alert"><h3>⚠️ ${low.length} ${low.length === 1 ? 'مادة قرّبت تخلص' : 'مواد قرّبت تخلص'}</h3>
        <div class="row">${low.map((i) => html`<span class="badge ${levelOf(i) === 'out' ? 'badge-danger' : 'badge-warn'}">${i.name}: ${levelOf(i) === 'out' ? 'خلصت' : `باقي ${fmtQty(i.stock_qty, i.unit)}`}</span>`)}</div></div>` : ''}
      ${ings.length ? html`<div class="table-wrap"><table class="data ing-table">
        <thead><tr><th>المادة</th><th>العبوة وسعرها</th><th>سعر الوحدة</th><th>بالمخزون</th><th>نبّهني عند</th><th>الحالة</th><th>داخلة بـ</th><th></th></tr></thead>
        <tbody>${[...ings].sort((a, b) => noPrice(b) - noPrice(a)).map((i) => html`<tr data-ing="${i.id}">
          <td><b>${i.name}</b></td>
          <td class="num">${noPrice(i) ? html`<span class="badge badge-warn">بلا سعر</span>` : html`${fmtQty(i.pack_size, i.unit)} بـ ${money(i.pack_price)}`}</td>
          <td class="num">${noPrice(i) ? '—' : html`${fmtCost(unitCost(i), cur)} / ${UNITS[i.unit].short}`}</td>
          <td class="num"><b>${fmtQty(i.stock_qty, i.unit)}</b></td>
          <td class="num">${fmtQty(i.low_threshold, i.unit)}</td>
          <td>${levelBadge(i)}</td>
          <td class="num">${i.used_in ? `${fmtNum(i.used_in)} صنف` : html`<span class="muted">—</span>`}</td>
          <td><div class="row">
            <button class="btn btn-sm btn-ok" data-move="restock" type="button">+ توريد</button>
            <button class="btn btn-sm" data-edit-ing type="button">تعديل</button>
            <button class="btn btn-sm btn-danger" data-move="waste" type="button">− تالف</button>
            <button class="btn btn-sm" data-move="adjust" type="button">جرد فعلي</button>
            <button class="btn btn-sm btn-ghost" data-del-ing type="button" title="حذف المادة">🗑</button>
          </div></td></tr>`)}</tbody></table></div>`
        : emptyTpl('لسا ما في مواد خام', 'اضغط «+ مادة خام» واكتب اسمها وسعر العبوة اللي بتشتريها (مثلًا: بن، 1 كيلو بـ 220,000).')}`;
  }

  function movesTpl() {
    return moves.length ? html`<div class="table-wrap"><table class="data">
      <thead><tr><th>الوقت</th><th>المادة</th><th>الحركة</th><th>الكمية</th><th>ملاحظة</th><th>بواسطة</th></tr></thead>
      <tbody>${moves.map((mv) => html`<tr>
        <td class="num">${fmtDateTime(mv.created_at)}</td><td>${mv.name}</td>
        <td>${REASON[mv.reason] ?? mv.reason}${mv.order_id ? html` <span class="muted num">#${mv.order_id}</span>` : ''}</td>
        <td class="num" style="color:${Number(mv.change) > 0 ? 'var(--ok)' : 'var(--danger)'}">${Number(mv.change) > 0 ? '+' : '−'}${fmtQty(Math.abs(mv.change), mv.unit)}</td>
        <td class="wrap">${mv.note ?? ''}</td><td>${mv.by ?? '—'}</td></tr>`)}</tbody></table></div>`
      : emptyTpl('لا توجد حركات بعد', 'التوريد والبيع والتالف بيتسجّلوا هون لحالهم.');
  }

  // ---------- محرّر المقادير ----------
  function openEditor(id) {
    if (dirty && editId !== id && !window.confirm('في تعديلات ما انحفظت على المقادير. بدك تتركها؟')) return;
    editId = id; dirty = false;
    draft = linesOf(id).map((l) => ({ ...l }));
    if (!draft.length) draft.push({ ingredient_id: null, qty: '' });
    render();
    $('#cost-editor')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function closeEditor() {
    if (dirty && !window.confirm('في تعديلات ما انحفظت. بدك تسكّر؟')) return;
    editId = null; dirty = false; draft = []; render();
  }

  function paintEditor() {
    const box = $('#cost-editor');
    const it = items.find((x) => x.id === editId);
    if (!box || !it) return;
    const used = new Set(draft.map((l) => l.ingredient_id).filter(Boolean));
    const others = items.filter((x) => x.id !== it.id && linesOf(x.id).length);
    box.hidden = false;
    setHTML(box, html`
      <div class="ce-head"><div><small class="muted">مقادير</small><h3>${it.name}</h3></div>
        <button class="btn btn-ghost btn-icon" data-close-editor type="button" aria-label="إغلاق">✕</button></div>
      <div class="ce-lines">
        ${draft.map((l, idx) => {
          const i = ingById(l.ingredient_id);
          const lc = i && Number(l.qty) > 0 ? unitCost(i) * Number(l.qty) : null;
          return html`<div class="ce-line" data-idx="${idx}">
            <select class="input" data-ing-pick aria-label="المادة">
              <option value="">اختر مادة…</option>
              ${ings.map((x) => html`<option value="${x.id}" ${x.id === l.ingredient_id ? html`selected` : ''} ${used.has(x.id) && x.id !== l.ingredient_id ? html`disabled` : ''}>${x.name}</option>`)}
              <option value="new">+ مادة جديدة…</option>
            </select>
            <div class="ce-qty"><input class="input num" data-qty type="number" min="0" step="any" inputmode="decimal" value="${l.qty}" placeholder="الكمية" aria-label="الكمية">
              <span class="muted">${i ? UNITS[i.unit].short : ''}</span></div>
            <span class="ce-cost num">${lc != null ? money(Math.round(lc)) : ''}</span>
            <button class="btn btn-ghost btn-icon" data-del-line type="button" aria-label="شيل السطر">✕</button>
          </div>`;
        })}
      </div>
      <div class="row" style="gap:6px;margin:8px 0 14px">
        <button class="btn btn-sm" data-add-line type="button">+ ضيف مادة</button>
        <button class="btn btn-sm btn-soft" data-suggest type="button" title="مقادير قياسية مقترحة لهذا الصنف، تختار منها وتعدّل">اقتراح مقادير</button>
        ${others.length ? html`<select class="input" data-copy style="width:auto;min-height:34px;font-size:13px"><option value="">انسخ المقادير من صنف…</option>
          ${others.map((x) => html`<option value="${x.id}">${x.name}</option>`)}</select>` : ''}
      </div>
      <div data-sum>${sumTpl(it)}</div>
      <p class="form-error" role="alert"></p>
      <div class="row" style="gap:8px"><button class="btn btn-gold" data-save type="button" ${dirty ? '' : html`disabled`}>💾 حفظ المقادير</button>
        <button class="btn" data-close-editor type="button">إلغاء</button></div>`);
  }

  /** ملخّص التكلفة والربح للمسودة */
  function sumTpl(it) {
    const valid = draft.filter((l) => l.ingredient_id && Number(l.qty) > 0);
    const miss = missingOf(valid);
    const cost = costOfLines(valid), p = miss.length ? null : pctOf(cost, it.price), profit = it.price - cost;
    return html`${miss.length ? html`<p class="ce-hint">⚠️ التكلفة ناقصة: بلا سعر ${miss.map((i) => i.name).join('، ')}</p>` : ''}<div class="ce-sum">
        <div><small>التكلفة</small><b class="num">${money(Math.round(cost))}</b></div>
        <div><small>سعر البيع</small><b class="num">${money(it.price)}</b></div>
        <div><small>الربح بالقطعة</small><b class="num" style="color:${profit < 0 ? 'var(--danger)' : 'var(--ok)'}">${money(Math.round(profit))}</b></div>
        <div><small>نسبة التكلفة</small><b class="num pct-text ${pctClass(p)}">${p == null || !valid.length ? '—' : Math.round(p) + '٪'}</b></div>
      </div>
      ${valid.length && p != null && p > TARGET ? html`<p class="ce-hint">💡 لتكون التكلفة ${TARGET}٪ من السعر، السعر المقترح: <b class="num">${money(round500Up(cost / (TARGET / 100)))}</b></p>` : ''}`;
  }

  async function saveRecipe(btn) {
    const err = $('#cost-editor .form-error');
    const lines = draft.filter((l) => l.ingredient_id || String(l.qty).trim() !== '');
    if (lines.some((l) => !l.ingredient_id)) { err.textContent = 'اختر المادة بكل سطر، أو شيل السطر الفاضي.'; return; }
    if (lines.some((l) => !(Number(l.qty) > 0))) { err.textContent = 'اكتب كمية أكبر من صفر لكل مادة.'; return; }
    await withBusy(btn, async () => {
      const { error } = await sb.rpc('save_recipe', { p_item: editId, p_lines: lines.map((l) => ({ ingredient_id: l.ingredient_id, qty: Number(l.qty) })) });
      if (error) { err.textContent = errMsg(error); return; }
      const name = items.find((x) => x.id === editId)?.name;
      toast(`انحفظت مقادير «${name}»`, 'success');
      dirty = false; editId = null; draft = [];
      await load();
    });
  }

  // ---------- اقتراح مقادير من المكتبة القياسية (recipe-suggest.js) ----------
  // اقتراح فقط: صاحب المحل يختار ويعدّل، والمواد الناقصة تُضاف بلا سعر، ولا يُحفظ شيء إلا بـ«حفظ المقادير».
  function suggestModal() {
    const it = items.find((x) => x.id === editId);
    if (!it) return;
    const lib = libraryFor(it.name);
    if (!lib) { toast('هذا الصنف ليس في مكتبة المقادير القياسية. أضف مقاديره يدوياً.', 'error'); return; }
    const rows = lib.lines.map((l) => ({ ...l, mat: matchMaterial(l, ings)?.id ?? 0 }));
    const warn = lib.extra.length ? `انتبه: في اسم الصنف «${lib.extra.join(' ')}» ولم تُقترح لها مادة؛ أضفها إن كانت مكوّناً.` : '';
    const m = openModal(`اقتراح مقادير — ${it.name}`, html`<form novalidate class="sug-form">
      <p class="muted small">${lib.title !== it.name ? html`أقرب صنف في المكتبة: <b>${lib.title}</b>. ` : ''}${lib.note}</p>
      ${warn ? html`<p class="ce-hint">${warn}</p>` : ''}
      <div class="sug-lines">${rows.map((r, n) => html`<div class="sug-line" data-n="${n}">
        <label class="check"><input type="checkbox" data-on checked> <b>${r.name}</b>${r.note ? html` <small class="muted">${r.note}</small>` : ''}</label>
        <div class="ce-qty"><input class="input num" data-sq type="number" min="0" step="any" inputmode="decimal" value="${r.qty}" aria-label="كمية ${r.name}"><span class="muted">${UNITS[r.unit].short}</span></div>
        <select class="input" data-mat aria-label="المادة المقابلة لـ ${r.name}">
          <option value="0">مادة جديدة: ${r.name}</option>
          ${ings.filter((x) => x.unit === r.unit).map((x) => html`<option value="${x.id}" ${x.id === r.mat ? html`selected` : ''}>${x.name}</option>`)}
        </select></div>`)}</div>
      <p class="muted small">المواد الجديدة تُضاف إلى «المواد الخام» بلا سعر؛ اكتب سعرها بعد ذلك لتكتمل التكلفة.</p>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-gold" type="submit">إضافة المختار إلى المقادير</button></form>`, { wide: true });
    const f = $('form', m.body);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('.form-error', f);
      const picked = [...f.querySelectorAll('.sug-line')].filter((x) => $('[data-on]', x).checked)
        .map((x) => ({ r: rows[Number(x.dataset.n)], qty: Number($('[data-sq]', x).value), mat: Number($('[data-mat]', x).value) }));
      if (!picked.length) { err.textContent = 'اختر مادة واحدة على الأقل.'; return; }
      if (picked.some((p) => !(p.qty > 0))) { err.textContent = 'اكتب كمية أكبر من صفر لكل مادة مختارة.'; return; }
      const mats = picked.map((p) => p.mat).filter(Boolean);
      if (new Set(mats).size !== mats.length) { err.textContent = 'اخترت المادة نفسها لسطرين. غيّر إحداهما.'; return; }
      await withBusy(f.querySelector('[type=submit]'), async () => {
        let added = 0;
        for (const p of picked) {
          if (p.mat) continue;
          const { data, error } = await sb.rpc('save_ingredient', { p_id: null, p_name: p.r.name, p_unit: p.r.unit, p_pack_size: p.r.unit === 'pc' ? 1 : 1000, p_pack_price: 0, p_low: 0, p_stock: null });
          if (error) { err.textContent = `${p.r.name}: ${errMsg(error)}`; return; }
          p.mat = Number(data); added++;
        }
        draft = draft.filter((l) => l.ingredient_id);
        for (const p of picked) {
          const l = draft.find((x) => x.ingredient_id === p.mat);
          if (l) l.qty = p.qty; else draft.push({ ingredient_id: p.mat, qty: p.qty });
        }
        dirty = true;
        m.close();
        toast(added ? `أُضيفت المقادير، و${added} مادة جديدة بلا سعر. راجع الكميات واحفظ.` : 'أُضيفت المقادير. راجع الكميات واحفظ.', 'success');
        await load();
      });
    });
  }

  // ---------- نموذج المادة الخام ----------
  function ingForm(i = null, then = null) {
    const unit0 = i?.unit || 'g';
    const m = openModal(i ? `تعديل — ${i.name}` : 'مادة خام جديدة', html`<form novalidate class="ing-form">
      <div class="field"><label for="ig-name">اسم المادة</label><input class="input" id="ig-name" name="name" maxlength="60" value="${i?.name ?? ''}" placeholder="مثلًا: بن اسبريسو"></div>
      <div class="field"><label>بشو بتنقاس؟</label>
        <div class="seg seg-wide" data-unit-seg>${Object.entries(UNITS).map(([k, u]) => html`<button type="button" class="${k === unit0 ? 'on' : ''}" data-unit="${k}" title="${u.hint}">${u.label}</button>`)}</div>
        <small class="muted" data-unit-hint>${UNITS[unit0].hint}</small></div>
      <div class="ing-pack" data-pack></div>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-gold" type="submit">${i ? 'حفظ' : 'إضافة'}</button>
    </form>`, { wide: true });
    const form = $('form', m.body);
    const err = $('.form-error', form);
    let unit = unit0;
    const paintPack = () => {
      const big = UNITS[unit].big;
      const packPick = i ? (big && i.pack_size >= big.f && i.pack_size % big.f === 0 ? big.key : unit) : (big ? big.key : unit);
      const packVal = i ? (packPick === unit ? i.pack_size : i.pack_size / big.f) : 1;
      setHTML($('[data-pack]', form), html`
        <div class="ing-grid">
          ${qtyPlain('ig-size', 'size', 'العبوة اللي بتشتريها', unit, packVal, packPick)}
          <div class="field"><label for="ig-price">سعرها (${cur})</label><input class="input num" id="ig-price" name="price" type="number" min="0" step="1" inputmode="numeric" value="${i?.pack_price ?? ''}" placeholder="مثلًا: 220000"></div>
        </div>
        <p class="muted ing-unit-cost" data-unit-cost></p>
        <div class="ing-grid">
          ${i ? '' : qtyFieldTpl('ig-stock', 'stock', 'الكمية الموجودة هلق (اختياري)', unit, null)}
          ${qtyFieldTpl('ig-low', 'low', 'نبّهني لما توصل لـ', unit, null, i ? (UNITS[unit].big && i.low_threshold >= UNITS[unit].big.f ? i.low_threshold / UNITS[unit].big.f : i.low_threshold) : '', i && UNITS[unit].big && i.low_threshold >= UNITS[unit].big.f ? UNITS[unit].big.key : null)}
        </div>`);
      paintUnitCost();
    };
    const qtyPlain = (id, name, label, u, value, pick) => {
      const opts = entryUnits(u, null);
      return html`<div class="field"><label for="${id}">${label}</label><div class="qty-unit">
        <input class="input num" id="${id}" name="${name}" type="number" min="0" step="any" inputmode="decimal" value="${value}">
        <select class="input" name="${name}_u" aria-label="الوحدة">${opts.map((o) => html`<option value="${o.key}" data-f="${o.f}" ${o.key === pick ? html`selected` : ''}>${o.label}</option>`)}</select></div></div>`;
    };
    const paintUnitCost = () => {
      const size = readQty(form, 'size'), price = Number(form.elements.price.value);
      $('[data-unit-cost]', form).textContent = size > 0 && price >= 0 && form.elements.price.value !== ''
        ? `يعني: ${fmtCost(price / size, cur)} لكل ${UNITS[unit].label}${UNITS[unit].big ? ` · ${fmtNum(Math.round((price / size) * UNITS[unit].big.f))} ${cur} لكل ${UNITS[unit].big.label}` : ''}` : '';
    };
    paintPack();
    form.addEventListener('input', paintUnitCost);
    form.addEventListener('change', paintUnitCost);
    $('[data-unit-seg]', form).addEventListener('click', (e) => {
      const b = e.target.closest('[data-unit]');
      if (!b || b.dataset.unit === unit) return;
      unit = b.dataset.unit;
      form.querySelectorAll('[data-unit]').forEach((x) => x.classList.toggle('on', x === b));
      $('[data-unit-hint]', form).textContent = UNITS[unit].hint;
      paintPack();
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(form);
      const size = readQty(form, 'size'), low = readQty(form, 'low') ?? 0, stock = i ? null : readQty(form, 'stock');
      const price = Number(d.price);
      if (!String(d.name || '').trim()) { err.textContent = 'اكتب اسم المادة.'; return; }
      if (!(size > 0)) { err.textContent = 'اكتب حجم العبوة.'; return; }
      if (String(d.price ?? '').trim() === '' || !Number.isInteger(price) || price < 0) { err.textContent = 'اكتب سعر العبوة (رقم صحيح).'; return; }
      if (!Number.isFinite(low) || low < 0 || (stock !== null && (!Number.isFinite(stock) || stock < 0))) { err.textContent = 'الكمية غير صحيحة.'; return; }
      await withBusy(form.querySelector('[type=submit]'), async () => {
        const { data, error } = await sb.rpc('save_ingredient', { p_id: i?.id ?? null, p_name: d.name, p_unit: unit, p_pack_size: size, p_pack_price: price, p_low: low, p_stock: stock });
        if (error) { err.textContent = errMsg(error); return; }
        m.close();
        toast(i ? 'انحفظت المادة' : `انضافت «${String(d.name).trim()}»`, 'success');
        await load();
        then?.(Number(data));
      });
    });
  }

  // ---------- الأحداث ----------
  el.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.closest('[data-retry]')) return load();
    const v = t.closest('[data-view]');
    if (v) { if (dirty && !window.confirm('في تعديلات ما انحفظت. بدك تتركها؟')) return; view = v.dataset.view; if (view !== 'items') { editId = null; dirty = false; } return render(); }
    if (t.closest('[data-new-ing]')) return ingForm();
    if (t.closest('[data-edit]')) return openEditor(Number(t.closest('[data-item]').dataset.item));
    if (t.closest('[data-close-editor]')) return closeEditor();
    if (t.closest('[data-suggest]')) return suggestModal();
    if (t.closest('[data-add-line]')) { draft.push({ ingredient_id: null, qty: '' }); paintEditor(); $('#cost-editor .ce-line:last-child select')?.focus(); return; }
    const del = t.closest('[data-del-line]');
    if (del) { draft.splice(Number(del.closest('[data-idx]').dataset.idx), 1); if (!draft.length) draft.push({ ingredient_id: null, qty: '' }); dirty = true; return paintEditor(); }
    const sv = t.closest('[data-save]');
    if (sv) return saveRecipe(sv);
    const row = t.closest('[data-ing]');
    if (row) {
      const i = ingById(Number(row.dataset.ing));
      if (!i) return;
      const mv = t.closest('[data-move]');
      if (mv) return moveIngredientForm(i, mv.dataset.move, { isManager: true, currency: cur, onDone: load });
      if (t.closest('[data-edit-ing]')) return ingForm(i);
      if (t.closest('[data-del-ing]')) {
        if (i.used_in) return toast(`«${i.name}» داخلة بمقادير ${i.used_in} صنف. شيلها من المقادير أول.`, 'error');
        if (!(await confirmDialog(`حذف المادة «${i.name}» مع حركاتها؟`, { okLabel: 'حذف', danger: true }))) return;
        const { error } = await sb.rpc('delete_ingredient', { p_id: i.id });
        if (error) return toast(errMsg(error), 'error');
        toast('انحذفت المادة', 'success'); return load();
      }
    }
  });

  el.addEventListener('input', (e) => {
    const t = e.target;
    if (t.matches('[data-q]')) { q = t.value; const pos = t.selectionStart; render(); const n = $('[data-q]', el); n.focus(); n.setSelectionRange(pos, pos); return; }
    if (t.matches('[data-qty]')) {
      const line = t.closest('[data-idx]');
      const l = draft[Number(line.dataset.idx)];
      l.qty = t.value; dirty = true;
      // بلا إعادة رسم للحقل (حتى ما يضيع المؤشر): بس تكلفة السطر والملخّص
      const i = ingById(l.ingredient_id);
      $('.ce-cost', line).textContent = i && Number(l.qty) > 0 ? money(Math.round(unitCost(i) * Number(l.qty))) : '';
      const it = items.find((x) => x.id === editId);
      if (it) setHTML($('#cost-editor [data-sum]'), sumTpl(it));
      $('#cost-editor [data-save]').disabled = false;
    }
  });

  el.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('[data-cat]')) { cat = t.value; return render(); }
    if (t.matches('[data-only]')) { only = t.value; return render(); }
    if (t.matches('[data-ing-pick]')) {
      const idx = Number(t.closest('[data-idx]').dataset.idx);
      if (t.value === 'new') {
        t.value = draft[idx].ingredient_id ?? '';
        return ingForm(null, (id) => { if (editId) { draft[idx].ingredient_id = id; dirty = true; paintEditor(); $(`#cost-editor [data-idx="${idx}"] [data-qty]`)?.focus(); } });
      }
      draft[idx].ingredient_id = t.value ? Number(t.value) : null; dirty = true; paintEditor();
      $(`#cost-editor [data-idx="${idx}"] [data-qty]`)?.focus();
      return;
    }
    if (t.matches('[data-copy]') && t.value) {
      const from = linesOf(Number(t.value));
      const have = new Set(draft.map((l) => l.ingredient_id).filter(Boolean));
      draft = draft.filter((l) => l.ingredient_id).concat(from.filter((l) => !have.has(l.ingredient_id)).map((l) => ({ ingredient_id: l.ingredient_id, qty: l.qty })));
      if (!draft.length) draft.push({ ingredient_id: null, qty: '' });
      dirty = true; paintEditor();
      toast('انسخت المقادير: عدّل الكميات إذا لازم واحفظ');
    }
  });

  // تحديث حي: البيع بيغيّر كميات المواد
  let timer;
  const onOrders = () => { clearTimeout(timer); timer = setTimeout(() => { if (!dirty && !document.querySelector('.modal-backdrop')) load(); }, 1500); };
  ctx.ordersListeners.add(onOrders);
  load();
  return () => { ctx.ordersListeners.delete(onOrders); clearTimeout(timer); };
}
