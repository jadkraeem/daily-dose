// سجل الطباعة: كل ورقة انبعتت للطابعة، مع الفرز والبحث ومعاينة الورقة وطباعة نسخة. للقراءة فقط
import { sb, html, setHTML, $, money, fmtDateTime, openModal, toast, todayYMD, dayStart, addDays, downloadCSV, ROLE_LABELS } from '../common.js?v=158';
import { loadingTpl, errorTpl, emptyTpl } from './util.js?v=158';
import { orderPlace } from '../orders-feed.js?v=158';
import { receiptTpl, kitchenTpl, shiftTpl } from './receipt.js?v=158';
import { printThermal, previewThermal, getPaper } from './thermal.js?v=158';
import { logPrint, flushPrintLog } from './printlog.js?v=158';

const KINDS = { invoice: '🧾 فاتورة', kitchen: '🎫 ورقة مطبخ', shift: '💵 تقرير وردية' };
const SORTS = {
  new: ['الأحدث أولاً', (a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id - a.id],
  old: ['الأقدم أولاً', (a, b) => Date.parse(a.at) - Date.parse(b.at) || a.id - b.id],
  high: ['الأغلى أولاً', (a, b) => (b.total ?? -1) - (a.total ?? -1) || b.id - a.id],
  low: ['الأرخص أولاً', (a, b) => (a.total ?? Infinity) - (b.total ?? Infinity) || b.id - a.id],
  copies: ['الأكثر إعادة طباعة', (a, b) => b.copy - a.copy || b.id - a.id],
  number: ['حسب رقم الفاتورة', (a, b) => String(b.doc_no).localeCompare(String(a.doc_no), 'en', { numeric: true }) || b.id - a.id],
};
const LIMIT = 1000;

const docName = (r) => (r.kind === 'shift' ? `وردية #${r.doc_no}` : `#${r.doc_no}`);
const place = (r) => (r.kind === 'shift' ? '—' : orderPlace(r.snapshot));
const copyText = (r) => (r.copy > 1 ? `إعادة (نسخة ${r.copy})` : 'أول طبعة');

export function mount(el) {
  const f = { from: todayYMD(), to: todayYMD(), kind: '', who: '', again: false, sort: 'new', q: '' };
  let rows = [];

  async function load() {
    setHTML(el, loadingTpl());
    await flushPrintLog();
    const { data, error } = await sb.from('print_log').select('*')
      .gte('at', dayStart(f.from).toISOString()).lt('at', dayStart(addDays(f.to, 1)).toISOString())
      .order('at', { ascending: false }).limit(LIMIT);
    if (error) {
      setHTML(el, error.code === 'PGRST205' || error.code === '42P01' ? emptyTpl('سجل الطباعة بدو ملف تحديث القاعدة dd_0036') : errorTpl(error));
      return;
    }
    rows = data;
    const names = [...new Set(rows.map((r) => r.printed_by_name).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
    if (f.who && !names.includes(f.who)) f.who = '';
    setHTML(el, html`
      <div class="page-head"><h2>سجل الطباعة</h2>
        <div class="row">
          <button class="btn btn-sm" data-reload type="button">↻ تحديث</button>
          <button class="btn btn-sm" data-csv type="button">⬇ CSV</button>
        </div></div>
      <p class="muted" style="margin-bottom:12px">كل ورقة بتنبعت للطابعة بتتسجّل لحالها، وما بيقدر أي حساب يعدّلها أو يمسحها.</p>
      <div class="plog-filters">
        <label>من يوم<input class="input" type="date" data-f="from" value="${f.from}" max="${todayYMD()}"></label>
        <label>لـ يوم<input class="input" type="date" data-f="to" value="${f.to}" max="${todayYMD()}"></label>
        <label>مين طبع<select class="input" data-f="who"><option value="">الكل</option>${names.map((n) => html`<option value="${n}" ${n === f.who ? html`selected` : ''}>${n}</option>`)}</select></label>
        <label>الترتيب<select class="input" data-f="sort">${Object.entries(SORTS).map(([k, [label]]) => html`<option value="${k}" ${k === f.sort ? html`selected` : ''}>${label}</option>`)}</select></label>
        <label class="plog-search">بحث<input class="input" type="search" data-q value="${f.q}" placeholder="رقم، طاولة، صنف، هاتف"></label>
      </div>
      <div class="row plog-kinds">
        <div class="seg" role="group" aria-label="نوع الورقة">${[['', 'الكل'], ...Object.entries(KINDS)].map(([k, label]) => html`<button type="button" data-kind="${k}" class="${k === f.kind ? 'on' : ''}">${label}</button>`)}</div>
        <label class="plog-check"><input type="checkbox" data-again ${f.again ? html`checked` : ''}> بس إعادة الطباعة</label>
      </div>
      ${rows.length === LIMIT ? html`<p class="badge badge-warn" style="margin-bottom:10px">معروض آخر ${LIMIT} ورقة بس. صغّر المدة لتشوف الباقي.</p>` : ''}
      <div data-list></div>`);
    list();
  }

  function shown() {
    const q = f.q.trim();
    const text = (r) => `${docName(r)} ${place(r)} ${r.printed_by_name || ''} ${r.snapshot.customer_phone || ''} ${(r.snapshot.order_items || []).map((l) => l.item_name).join(' ')}`;
    return rows.filter((r) => (!f.kind || r.kind === f.kind) && (!f.who || r.printed_by_name === f.who) && (!f.again || r.copy > 1) && (!q || text(r).includes(q)))
      .sort(SORTS[f.sort][1]);
  }

  function list() {
    const out = shown();
    const invoices = out.filter((r) => r.kind === 'invoice');
    // قيمة الفواتير بلا تكرار: آخر طبعة لكل طلب
    const last = new Map();
    [...invoices].sort(SORTS.old[1]).forEach((r) => last.set(`${r.doc_no}|${r.order_at}`, Number(r.total || 0)));
    setHTML($('[data-list]', el), html`
      <div class="kpis">
        <div class="kpi"><small>أوراق مطبوعة</small><b>${out.length}</b></div>
        <div class="kpi"><small>فواتير مختلفة</small><b>${last.size}</b></div>
        <div class="kpi"><small>إعادة طباعة فواتير</small><b>${invoices.filter((r) => r.copy > 1).length}</b></div>
        <div class="kpi gold"><small>قيمة الفواتير (بلا تكرار)</small><b>${money([...last.values()].reduce((a, v) => a + v, 0))}</b></div>
      </div>
      ${out.length ? html`<div class="table-wrap"><table class="data">
        <thead><tr><th>الوقت</th><th>النوع</th><th>الرقم</th><th>المكان</th><th>المبلغ</th><th>الطبعة</th><th>مين طبع</th><th></th></tr></thead>
        <tbody>${out.map((r) => html`<tr data-row="${r.id}">
          <td class="num" style="font-size:12px">${fmtDateTime(r.at)}</td>
          <td>${KINDS[r.kind]}</td>
          <td class="num"><b>${docName(r)}</b></td>
          <td>${place(r)}</td>
          <td class="num">${r.total != null ? money(r.total) : '—'}</td>
          <td><span class="badge ${r.copy > 1 ? 'badge-warn' : 'badge-ok'}">${copyText(r)}</span>${r.offline ? html` <span class="badge">بدون نت</span>` : ''}</td>
          <td><b>${r.printed_by_name || '—'}</b>${r.printed_by_role ? html`<div class="muted" style="font-size:11px">${ROLE_LABELS[r.printed_by_role] || ''}</div>` : ''}</td>
          <td><button class="btn btn-sm" data-view type="button">👁 عرض</button></td></tr>`)}</tbody></table></div>`
        : emptyTpl('ما في أوراق مطبوعة بهالفرز')}`);
  }

  const paperTpl = (r, ctxSettings) => (r.kind === 'kitchen' ? kitchenTpl(r.snapshot) : r.kind === 'shift' ? shiftTpl(r.snapshot) : receiptTpl(r.snapshot, ctxSettings));

  async function view(r) {
    const { data: settings } = await sb.from('settings').select('*').maybeSingle();
    const tpl = paperTpl(r, settings);
    const m = openModal(`${KINDS[r.kind]} ${docName(r)}`, html`
      <p class="muted" style="margin-bottom:8px">${copyText(r)} · ${fmtDateTime(r.at)} · ${r.printed_by_name || '—'}</p>
      <div data-paper></div>
      <button class="btn btn-gold" data-copy type="button" style="margin-top:12px">🖨 طباعة نسخة</button>`);
    previewThermal(tpl, getPaper(), $('[data-paper]', m.body));
    $('[data-copy]', m.body).onclick = async () => {
      m.close();
      printThermal(tpl);
      await logPrint(r.kind, r.snapshot, { copyOf: r.id });
      toast('انبعتت النسخة للطابعة', 'success');
      load();
    };
  }

  el.addEventListener('change', (e) => {
    const k = e.target.dataset?.f;
    if (e.target.matches('[data-again]')) { f.again = e.target.checked; return list(); }
    if (!k) return undefined;
    f[k] = e.target.value;
    if (k !== 'from' && k !== 'to') return list();
    f[k] ||= todayYMD();
    if (f.from > f.to) f[k === 'from' ? 'to' : 'from'] = f[k];
    return load();
  });
  el.addEventListener('input', (e) => { if (e.target.matches('[data-q]')) { f.q = e.target.value; list(); } });
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-retry]') || e.target.closest('[data-reload]')) return load();
    const k = e.target.closest('[data-kind]');
    if (k) {
      f.kind = k.dataset.kind;
      el.querySelectorAll('[data-kind]').forEach((b) => b.classList.toggle('on', b === k));
      return list();
    }
    if (e.target.closest('[data-csv]')) {
      return downloadCSV(`dailydose-prints-${f.from}_${f.to}.csv`, [['الوقت', 'النوع', 'الرقم', 'المكان', 'المبلغ', 'الطبعة', 'مين طبع', 'بدون نت'],
        ...shown().map((r) => [fmtDateTime(r.at), KINDS[r.kind].replace(/^\S+\s/, ''), docName(r), place(r), r.total != null ? Number(r.total) : '', copyText(r), r.printed_by_name || '', r.offline ? 'نعم' : ''])]);
    }
    const v = e.target.closest('[data-view]');
    if (v) return view(rows.find((r) => r.id === Number(v.closest('[data-row]').dataset.row)));
    return undefined;
  });
  load();
}
