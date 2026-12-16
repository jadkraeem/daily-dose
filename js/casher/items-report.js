// تقرير الأصناف (صاحب المحل): كل صنف كم انباع وكم جاب، مين الأكثر والأقل، ومين ما انباع أبدًا
import { sb, html, setHTML, $, money, fmtNum, addDays, dayStart, downloadCSV, toast, fmtDateTime } from '../common.js?v=164';
import { loadingTpl, errorTpl, emptyTpl } from './util.js?v=164';
import { bars, chartCard, attachTips } from './charts.js?v=164';
import { presetRange, rangeBarTpl } from './reports.js?v=164';
import { search as fuzzy } from '../search.js?v=164';

const SORTS = [
  ['qty', 'الأكثر مبيعًا (كمية)'], ['revenue', 'الأكثر إيرادًا'], ['least', 'الأقل مبيعًا'], ['zero', 'ما انباع أبدًا'], ['trend', 'الأكثر صعودًا'], ['menu', 'ترتيب المنيو'],
];

export function mount(el) {
  let preset = 'week';
  let [from, to] = presetRange(preset);
  let data = null;
  let sort = 'qty';
  let cat = 'all';
  let q = '';

  async function load() {
    setHTML(el, html`<div class="page-head"><h2>تقرير الأصناف</h2>
        <div class="row no-print"><button class="btn btn-sm" data-csv type="button">⬇ Excel (CSV)</button>
        <button class="btn btn-sm" data-print type="button">🖨 طباعة</button></div></div>
      ${rangeBarTpl(preset, from, to)}<div id="ir-body">${loadingTpl('جارٍ إعداد التقرير…')}</div>`);
    const { data: d, error } = await sb.rpc('report_items', { p_from: dayStart(from).toISOString(), p_to: dayStart(to).toISOString() });
    const body = $('#ir-body', el);
    if (!body) return;
    if (error) { setHTML(body, error.code === 'PGRST202' ? emptyTpl('القاعدة بدها ملف التحديث dd_0028.') : errorTpl(error)); return; }
    data = d;
    render();
  }

  const trend = (it) => (it.qty_prev ? Math.round(((it.qty - it.qty_prev) / it.qty_prev) * 100) : it.qty ? null : 0);
  function rows() {
    let list = data.items.filter((it) => cat === 'all' || it.category_name === cat);
    if (q) list = fuzzy(list, q, (it) => [it.item_name]);
    if (sort === 'zero') list = list.filter((it) => !it.qty && !it.manual && it.price != null && !it.hidden);
    if (['qty', 'revenue', 'trend'].includes(sort)) list = list.filter((it) => it.qty || it.qty_prev);   // اللي انباع بس (الباقي بـ«ما انباع أبدًا»)
    const by = {
      qty: (a, b) => b.qty - a.qty || b.revenue - a.revenue,
      revenue: (a, b) => b.revenue - a.revenue || b.qty - a.qty,
      least: (a, b) => a.qty - b.qty || a.revenue - b.revenue,
      trend: (a, b) => (b.qty - b.qty_prev) - (a.qty - a.qty_prev),
      zero: () => 0, menu: () => 0,
    }[sort];
    return (sort === 'menu' || sort === 'zero') && !q ? list : [...list].sort(by);
  }

  function render() {
    const body = $('#ir-body', el);
    const sold = data.items.filter((it) => it.qty > 0);
    if (!sold.length && !data.items.some((it) => it.qty_prev > 0)) { setHTML(body, emptyTpl('ما في مبيعات بهالفترة', `${from} → ${addDays(to, -1)}`)); return; }
    const top = [...sold].sort((a, b) => b.qty - a.qty);
    const never = data.items.filter((it) => !it.qty && !it.manual && it.price != null && !it.hidden);
    const cats = [...new Set(data.items.map((it) => it.category_name))];
    const share = (it) => (data.total_revenue ? Math.round((it.revenue / data.total_revenue) * 1000) / 10 : 0);
    const list = rows();
    // مجموع ما يظهر في الجدول حسب التصفية الحالية
    const tot = list.reduce((a, it) => ({ qty: a.qty + Number(it.qty), revenue: a.revenue + Number(it.revenue), orders: a.orders + Number(it.orders), prev: a.prev + Number(it.qty_prev) }), { qty: 0, revenue: 0, orders: 0, prev: 0 });
    // مجموع البيع لكل قسم مع أصنافه المبيعة وعدد كل صنف
    const secs = cats.map((c) => {
      const l = data.items.filter((it) => it.category_name === c);
      const revenue = l.reduce((a, it) => a + Number(it.revenue), 0);
      const list = l.filter((it) => Number(it.qty) > 0).sort((p, q2) => q2.qty - p.qty || q2.revenue - p.revenue);
      return { name: c, list, qty: l.reduce((a, it) => a + Number(it.qty), 0), revenue, prevQty: l.reduce((a, it) => a + Number(it.qty_prev), 0), orders: l.reduce((a, it) => a + Number(it.orders), 0) };
    }).sort((a, b) => b.revenue - a.revenue);
    const secShare = (x) => (data.total_revenue ? Math.round((x.revenue / data.total_revenue) * 1000) / 10 : 0);
    setHTML(body, html`
      <div class="kpis">
        <div class="kpi"><small>قطع مباعة</small><b class="num">${fmtNum(data.total_qty)}</b></div>
        <div class="kpi"><small>إيراد الأصناف</small><b class="num">${money(data.total_revenue)}</b></div>
        <div class="kpi"><small>الأكثر مبيعًا</small><b>${top[0]?.item_name ?? '—'}</b>${top[0] ? html`<small class="num">${fmtNum(top[0].qty)} قطعة</small>` : ''}</div>
        <div class="kpi"><small>أصناف ما انباعت</small><b class="num">${fmtNum(never.length)}</b><small>من ${fmtNum(data.items.filter((it) => it.price != null && !it.hidden).length)} صنف بالمنيو</small></div>
      </div>
      <div class="grid-2">
        ${[['الأكثر مبيعًا', 'أول 10 حسب الكمية', top.slice(0, 10)], ['الأقل مبيعًا', 'من اللي انباعوا', [...top].reverse().slice(0, 10)]].map(([title, sub, list]) =>
          chartCard(title, sub, bars(list.map((t) => ({ label: t.item_name, value: t.qty, text: fmtNum(t.qty), tip: `${t.item_name} · ${t.qty} · ${money(t.revenue)}` }))),
            ['الصنف', 'الكمية', 'الإيراد'], list.map((t) => [t.item_name, fmtNum(t.qty), money(t.revenue)])))}
      </div>
      ${secs.length ? html`<section class="sec-sum" style="margin-top:14px">
        <h3 style="margin:0 0 10px">مجموع البيع لكل قسم</h3>
        <div class="sec-grid">${secs.map((x) => {
          const t = x.prevQty ? Math.round(((x.qty - x.prevQty) / x.prevQty) * 100) : x.qty ? null : 0;
          return html`<article class="card sec-card${x.revenue ? '' : ' zero'}${cat === x.name ? ' is-on' : ''}">
            <header class="sec-head"><button class="sec-name" type="button" data-sec="${x.name}"><b>${x.name}</b></button><b class="num sec-total">${money(x.revenue)}</b></header>
            <p class="sec-meta muted"><span class="num">${fmtNum(x.qty)} قطعة</span><span class="num">${secShare(x)}% من الإيراد</span>
              <span class="num ${t > 0 ? 'up' : t < 0 ? 'down' : ''}">${t === null ? 'جديد' : t === 0 && !x.qty ? '' : `${t > 0 ? '▲' : t < 0 ? '▼' : '='} ${Math.abs(t)}%`}</span></p>
            ${x.list.length ? html`<ul class="sec-items">${x.list.map((it) => html`<li><span class="sec-item">${it.item_name}</span><span class="num sec-qty">× ${fmtNum(it.qty)}</span><span class="num">${money(it.revenue)}</span></li>`)}</ul>`
              : html`<p class="muted" style="margin:0;font-size:13px">لم يُبع شيء في هذه الفترة.</p>`}
          </article>`;
        })}</div>
        <p class="muted" style="font-size:12px;margin:6px 0 0">اضغط اسم القسم لعرض أصنافه فقط في الجدول، واضغطه مرة ثانية لإلغاء التصفية.</p>
      </section>` : ''}
      <div class="filters no-print" style="margin-top:14px">
        <input class="input" type="search" data-q placeholder="🔍 دوّر على صنف…" value="${q}" style="max-width:220px">
        <select class="input" data-cat style="width:auto"><option value="all">كل الأقسام</option>
          ${cats.map((c) => html`<option value="${c}" ${cat === c ? html`selected` : ''}>${c}</option>`)}</select>
        <select class="input" data-sort style="width:auto">${SORTS.map(([k, l]) => html`<option value="${k}" ${sort === k ? html`selected` : ''}>${l}</option>`)}</select>
      </div>
      ${list.length ? html`<div class="table-wrap"><table class="data items-report">
        <thead><tr><th>#</th><th>الصنف</th><th>القسم</th><th>الكمية</th><th>الإيراد</th><th>من الإيراد</th><th>طلبات</th><th>عن الفترة قبل</th><th>آخر بيع</th></tr></thead>
        <tbody>${list.map((it, i) => {
          const t = trend(it);
          return html`<tr class="${it.qty ? '' : 'zero'}">
            <td class="num muted">${i + 1}</td>
            <td><b>${it.item_name}</b>${it.manual ? html` <span class="badge">يدوي</span>` : it.hidden ? html` <span class="badge">مخفي</span>` : ''}</td>
            <td class="muted">${it.category_name}</td>
            <td class="num"><b>${fmtNum(it.qty)}</b></td>
            <td class="num">${money(it.revenue)}</td>
            <td><div class="share"><i style="inline-size:${Math.min(100, share(it) * 3)}%"></i><span class="num">${share(it)}%</span></div></td>
            <td class="num">${fmtNum(it.orders)}</td>
            <td class="num ${t > 0 ? 'up' : t < 0 ? 'down' : ''}">${t === null ? 'جديد' : t === 0 && !it.qty ? '—' : `${t > 0 ? '▲' : t < 0 ? '▼' : '='} ${Math.abs(t)}%`}<small class="muted"> (${fmtNum(it.qty_prev)})</small></td>
            <td class="muted">${it.last_sold ? fmtDateTime(it.last_sold) : '—'}</td></tr>`;
        })}</tbody>
        <tfoot><tr class="sum-row"><td></td><td><b>المجموع</b> <small class="muted">(${fmtNum(list.length)} صنف${cat !== 'all' ? ` · ${cat}` : ''})</small></td><td></td>
          <td class="num"><b>${fmtNum(tot.qty)}</b></td><td class="num"><b>${money(tot.revenue)}</b></td>
          <td class="num"><b>${data.total_revenue ? Math.round((tot.revenue / data.total_revenue) * 1000) / 10 : 0}%</b></td>
          <td class="num">${fmtNum(tot.orders)}</td><td class="num muted">(${fmtNum(tot.prev)})</td><td></td></tr></tfoot>
        </table></div>` : emptyTpl('ما في أصناف بهالاختيار')}
      <p class="muted" style="font-size:12px;margin-top:8px">«عن الفترة قبل» = مقارنة مع نفس عدد الأيام اللي قبل الفترة المختارة. الطلبات الملغاة ما بتنحسب.</p>`);
  }

  function exportCSV() {
    const out = [['تقرير الأصناف', `${from} → ${addDays(to, -1)}`], [],
      ['الصنف', 'القسم', 'الكمية', 'الإيراد', 'الخصم', 'عدد الطلبات', 'كمية الفترة السابقة', 'آخر بيع', 'السعر الحالي'],
      ...rows().map((it) => [it.item_name, it.category_name, it.qty, it.revenue, it.discount, it.orders, it.qty_prev, it.last_sold ? fmtDateTime(it.last_sold) : '', it.price ?? ''])];
    downloadCSV(`dailydose-items-${from}_${addDays(to, -1)}.csv`, out);
  }

  el.addEventListener('click', (e) => {
    const p = e.target.closest('[data-preset]');
    if (p) { preset = p.dataset.preset; [from, to] = presetRange(preset); load(); return; }
    if (e.target.closest('[data-apply]')) {
      const f = $('[data-from]', el).value, t = $('[data-to]', el).value;
      if (!f || !t || t < f) { toast('اختر فترة صحيحة (تاريخ النهاية بعد البداية).', 'error'); return; }
      preset = 'custom'; from = f; to = addDays(t, 1); load(); return;
    }
    if (e.target.closest('[data-retry]')) return load();
    const sec = e.target.closest('[data-sec]');
    if (sec && data) { cat = cat === sec.dataset.sec ? 'all' : sec.dataset.sec; render(); return; }
    if (e.target.closest('[data-csv]') && data) return exportCSV();
    if (e.target.closest('[data-print]')) window.print();
  });
  el.addEventListener('input', (e) => { if (e.target.matches('[data-q]') && data) { q = e.target.value.trim(); render(); $('[data-q]', el).focus(); } });
  el.addEventListener('change', (e) => {
    if (!data) return;
    if (e.target.matches('[data-cat]')) { cat = e.target.value; render(); }
    if (e.target.matches('[data-sort]')) { sort = e.target.value; render(); }
  });

  const detach = attachTips(el);
  load();
  return detach;
}
