// تبويب التقارير (المدير)
import {
  sb, html, setHTML, $, money, fmtNum, todayYMD, addDays, dayStart, downloadCSV, toast,
} from '../common.js?v=130';
import { loadingTpl, errorTpl, emptyTpl } from './util.js?v=130';
import { columns, bars, chartCard, attachTips } from './charts.js?v=130';

/** فترات جاهزة: تعيد [من, إلى) كتواريخ YYYY-MM-DD */
export function presetRange(key) {
  const t = todayYMD();
  const [y, m] = t.split('-').map(Number);
  const monthStart = `${y}-${String(m).padStart(2, '0')}-01`;
  const prevMonth = m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`;
  switch (key) {
    case 'today': return [t, addDays(t, 1)];
    case 'yesterday': return [addDays(t, -1), t];
    case 'week': return [addDays(t, -6), addDays(t, 1)];
    case 'month': return [monthStart, addDays(t, 1)];
    case 'last_month': return [prevMonth, monthStart];
    default: return [t, addDays(t, 1)];
  }
}

export const PRESETS = [
  ['today', 'اليوم'], ['yesterday', 'أمس'], ['week', 'آخر 7 أيام'], ['month', 'هذا الشهر'], ['last_month', 'الشهر الماضي'],
];

/** شريط اختيار الفترة (مشترك مع الجرد) */
export function rangeBarTpl(preset, from, toExcl) {
  return html`<div class="filters no-print">
    ${PRESETS.map(([k, l]) => html`<button class="btn btn-sm ${preset === k ? 'on' : ''}" data-preset="${k}" type="button">${l}</button>`)}
    <span class="muted" style="margin-inline-start:8px">من</span>
    <input class="input" type="date" data-from value="${from}" max="${todayYMD()}">
    <span class="muted">إلى</span>
    <input class="input" type="date" data-to value="${addDays(toExcl, -1)}" max="${todayYMD()}">
    <button class="btn btn-sm" data-apply type="button">عرض</button>
  </div>`;
}

export function mount(el, ctx) {
  let preset = 'today';
  let [from, to] = presetRange(preset);
  let data = null;
  let pnl = null;
  const CAT = { supplies: 'مواد خام ومشتريات', salaries: 'رواتب وأجور', rent: 'إيجار', utilities: 'فواتير', maintenance: 'صيانة', marketing: 'تسويق', other: 'أخرى' };

  async function load() {
    setHTML(el, html`${rangeBarTpl(preset, from, to)}<div id="r-body">${loadingTpl('جارٍ إعداد التقرير…')}</div>`);
    const range = { p_from: dayStart(from).toISOString(), p_to: dayStart(to).toISOString() };
    const [r1, r2] = await Promise.all([sb.rpc('report_sales', range), sb.rpc('report_pnl', range)]);
    const d = r1.data;
    const error = r1.error || r2.error;
    pnl = r2.data;
    const body = $('#r-body', el);
    if (!body) return;
    if (error) { setHTML(body, errorTpl(error)); return; }
    data = d;
    render(body);
  }

  function render(body) {
    const s = data.summary;
    const periodLabel = `${from} → ${addDays(to, -1)}`;
    if (!s.orders && !s.cancelled && !pnl.expenses && !pnl.revenue) {
      setHTML(body, emptyTpl('لا توجد مبيعات ولا مصاريف في هذه الفترة', periodLabel));
      return;
    }
    // المبيعات عبر الزمن: يوم واحد بيتعرض بالساعات، وأكتر من يوم بالأيام (حتى الأيام الفاضية)
    const days = [];
    for (let d = from; d < to && d <= todayYMD(); d = addDays(d, 1)) {
      const hit = data.by_day.find((x) => x.day === d);
      days.push({ day: d, orders: hit?.orders ?? 0, revenue: hit?.revenue ?? 0 });
    }
    const hh = (h) => `${String(h).padStart(2, '0')}:00`;
    const used = data.by_hour.map((h) => h.hour);
    const hours = [];
    for (let h = Math.min(...used, 9); h <= Math.max(...used, 23); h += 1) {
      const hit = data.by_hour.find((x) => x.hour === h);
      hours.push({ hour: h, orders: hit?.orders ?? 0, revenue: hit?.revenue ?? 0 });
    }
    const one = days.length <= 1;
    const salesPoints = one
      ? hours.map((h) => ({ label: h.hour, value: h.revenue, tip: `الساعة ${hh(h.hour)} · ${money(h.revenue)} · ${h.orders} طلب` }))
      : days.map((d) => ({ label: `${Number(d.day.slice(8))}/${Number(d.day.slice(5, 7))}`, value: d.revenue, tip: `${d.day} · ${money(d.revenue)} · ${d.orders} طلب` }));
    const best = [...data.by_hour].sort((a, b) => b.orders - a.orders)[0];
    const items = data.top_items.slice(0, 10);
    const catTotal = data.by_category.reduce((n, c) => n + c.revenue, 0);

    setHTML(body, html`
      <div class="page-head">
        <h2>تقرير المبيعات <span class="muted num" style="font-size:14px">${periodLabel}</span></h2>
        <div class="row no-print">
          <button class="btn btn-sm" data-csv type="button">⬇ تصدير CSV</button>
          <button class="btn btn-sm" data-print type="button">🖨 طباعة</button>
        </div>
      </div>
      <div class="kpis">
        <div class="kpi gold"><small>المحصّل</small><b>${money(pnl.revenue)}</b></div>
        <div class="kpi danger"><small>المصاريف</small><b>${money(pnl.expenses)}</b></div>
        <div class="kpi ${pnl.net_profit >= 0 ? 'ok' : 'danger'}"><small>صافي الربح</small><b>${money(pnl.net_profit)}</b></div>
        <div class="kpi"><small>عدد الطلبات</small><b>${fmtNum(s.orders)}</b></div>
        <div class="kpi"><small>متوسط الطلب</small><b>${money(s.avg_order)}</b></div>
        <div class="kpi ${pnl.unpaid_count ? 'warn' : ''}"><small>غير محصّل (${pnl.unpaid_count} طلب)</small><b>${money(pnl.unpaid_total)}</b></div>
      </div>

      <div class="ch-grid-2">
        ${chartCard(one ? 'المبيعات حسب الساعة' : 'المبيعات حسب اليوم', `المجموع ${money(s.revenue)}`,
          columns(salesPoints, { title: 'المبيعات' }), [one ? 'الساعة' : 'اليوم', 'الطلبات', 'المبيعات'],
          (one ? data.by_hour.map((h) => [hh(h.hour), h.orders, money(h.revenue)]) : days.map((d) => [d.day, d.orders, money(d.revenue)])), true)}

        ${chartCard('الربح والخسارة', 'حسب المبالغ المحصّلة فعلياً', bars([
          { label: 'المحصّل', value: pnl.revenue, text: money(pnl.revenue), tone: 'ok' },
          { label: 'المصاريف', value: pnl.expenses, text: money(pnl.expenses), tone: 'bad' },
          { label: pnl.net_profit >= 0 ? 'صافي الربح' : 'صافي الخسارة', value: pnl.net_profit, text: money(pnl.net_profit), tone: pnl.net_profit >= 0 ? 'ok' : 'bad' },
        ]), ['البند', 'المبلغ'], [['كاش', money(pnl.cash)], ['بطاقة', money(pnl.card)], ['المصاريف', money(pnl.expenses)], ['صافي الربح', money(pnl.net_profit)]])}

        ${chartCard('المصاريف حسب النوع', null, bars(pnl.expenses_by_category.map((e) => ({ label: CAT[e.category] ?? e.category, value: e.total, text: money(e.total) }))),
          ['النوع', 'العدد', 'المبلغ'], pnl.expenses_by_category.map((e) => [CAT[e.category] ?? e.category, e.count, money(e.total)]))}

        ${chartCard('الأصناف الأكثر مبيعاً', 'أول 10 حسب الكمية', bars(items.map((t) => ({ label: t.item_name, value: t.qty, text: fmtNum(t.qty), tip: `${t.item_name} · ${t.qty} · ${money(t.revenue)}` }))),
          ['الصنف', 'الكمية', 'المبيعات'], data.top_items.map((t) => [t.item_name, t.qty, money(t.revenue)]))}

        ${chartCard('المبيعات حسب القسم', null, bars(data.by_category.map((c) => ({ label: c.category, value: c.revenue, text: `${catTotal ? Math.round((c.revenue / catTotal) * 100) : 0}%`, tip: `${c.category} · ${money(c.revenue)} · ${c.qty} قطعة` }))),
          ['القسم', 'الكمية', 'المبيعات'], data.by_category.map((c) => [c.category, c.qty, money(c.revenue)]))}

        ${chartCard('أوقات الذروة', best ? `أزحم ساعة: ${hh(best.hour)} (${best.orders} طلب)` : null,
          columns(hours.map((h) => ({ label: h.hour, value: h.orders, tip: `الساعة ${hh(h.hour)} · ${h.orders} طلب` })), { title: 'عدد الطلبات حسب الساعة' }),
          ['الساعة', 'الطلبات', 'المبيعات'], data.by_hour.map((h) => [hh(h.hour), h.orders, money(h.revenue)]), true)}

        ${chartCard('المبيعات حسب الطاولة', null, bars([...data.by_table].sort((a, b) => b.revenue - a.revenue).slice(0, 10).map((t) => ({ label: t.table_number == null ? 'سفري' : `طاولة ${t.table_number}`, value: t.revenue, text: money(t.revenue), tip: `${t.orders} طلب · ${money(t.revenue)}` }))),
          ['الطاولة', 'الطلبات', 'المبيعات'], data.by_table.map((t) => [t.table_number ?? 'سفري', t.orders, money(t.revenue)]), true)}
      </div>

      <div class="kpis">
        <div class="kpi"><small>الأصناف المباعة</small><b>${fmtNum(s.items_sold)}</b></div>
        <div class="kpi"><small>الخصومات</small><b>${money(s.discount)}</b></div>
        <div class="kpi"><small>رسوم الخدمة</small><b>${money(s.service)}</b></div>
        <div class="kpi"><small>الضريبة</small><b>${money(s.tax)}</b></div>
        <div class="kpi"><small>طلبات محذوفة</small><b>${fmtNum(s.cancelled)}</b></div>
        <div class="kpi"><small>متوسط وقت التحضير</small><b>${s.avg_prep_min != null ? `${s.avg_prep_min} د` : '—'}</b></div>
      </div>`);
  }

  function exportCSV() {
    const s = data.summary;
    const cur = ctx.settings.currency;
    const rows = [
      ['تقرير مبيعات Daily Dose', `${from} إلى ${addDays(to, -1)}`],
      [],
      ['الملخص'],
      ['صافي الإيرادات', s.revenue], ['عدد الطلبات', s.orders], ['متوسط الطلب', s.avg_order],
      ['المجموع قبل الخصم', s.subtotal], ['الخصومات', s.discount], ['رسوم الخدمة', s.service], ['الضريبة', s.tax],
      ['الأصناف المباعة', s.items_sold], ['طلبات ملغاة', s.cancelled], ['متوسط وقت التحضير (دقيقة)', s.avg_prep_min ?? ''],
      ['العملة', cur],
      [], ['الأرباح والخسائر'],
      ['الإيرادات المحصّلة', pnl.revenue], ['كاش', pnl.cash], ['بطاقة', pnl.card], ['المصاريف', pnl.expenses], ['صافي الربح', pnl.net_profit],
      ['غير محصّل', pnl.unpaid_total],
      ...pnl.expenses_by_category.map((e) => ['مصروف: ' + (CAT[e.category] ?? e.category), e.total]),
      [], ['حسب اليوم'], ['اليوم', 'الطلبات', 'الإيراد'], ...data.by_day.map((d) => [d.day, d.orders, d.revenue]),
      [], ['حسب الساعة'], ['الساعة', 'الطلبات', 'الإيراد'], ...data.by_hour.map((h) => [h.hour, h.orders, h.revenue]),
      [], ['الأصناف الأكثر مبيعاً'], ['الصنف', 'الكمية', 'الإيراد'], ...data.top_items.map((t) => [t.item_name, t.qty, t.revenue]),
      [], ['حسب القسم'], ['القسم', 'الكمية', 'الإيراد'], ...data.by_category.map((c) => [c.category, c.qty, c.revenue]),
      [], ['حسب الطاولة'], ['الطاولة', 'الطلبات', 'الإيراد'], ...data.by_table.map((t) => [t.table_number, t.orders, t.revenue]),
    ];
    downloadCSV(`dailydose-sales-${from}_${addDays(to, -1)}.csv`, rows);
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
    if (e.target.closest('[data-csv]') && data) return exportCSV();
    if (e.target.closest('[data-print]')) window.print();
  });

  const detach = attachTips(el);
  load();
  return detach;
}
