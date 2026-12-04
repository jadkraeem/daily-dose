// سجل التتبع (صاحب المحل): مين عمل شو وإيمتى. للقراءة فقط
import { sb, html, setHTML, $, fmtDateTime, ROLE_LABELS, todayYMD, dayStart, addDays, downloadCSV } from '../common.js?v=158';
import { loadingTpl, errorTpl, emptyTpl } from './util.js?v=158';

export function mount(el) {
  let day = todayYMD();
  let rows = [];
  let search = '';
  let who = '';
  let what = '';
  let oldest = false;

  async function load() {
    setHTML(el, loadingTpl());
    const { data, error } = await sb.from('audit_log').select('*')
      .gte('at', dayStart(day).toISOString()).lt('at', dayStart(addDays(day, 1)).toISOString())
      .order('id', { ascending: false }).limit(1000);
    if (error) { setHTML(el, errorTpl(error)); return; }
    rows = data;
    setHTML(el, html`
      <div class="page-head"><h2>سجل التتبع</h2>
        <div class="row">
          <input class="input" type="date" data-day value="${day}" max="${todayYMD()}" aria-label="اليوم" style="width:180px">
          <select class="input" data-who aria-label="مين" style="width:170px">${options('كل الأشخاص', rows.map((r) => r.by_name), who)}</select>
          <select class="input" data-what aria-label="العملية" style="width:190px">${options('كل العمليات', rows.map((r) => r.action), what)}</select>
          <button class="btn btn-sm" data-order type="button">${oldest ? '⬆ الأقدم أولاً' : '⬇ الأحدث أولاً'}</button>
          <input class="input" type="search" data-search value="${search}" placeholder="ابحث بالاسم أو العملية" aria-label="بحث" style="width:220px">
          <button class="btn btn-sm" data-csv type="button">⬇ CSV</button>
        </div></div>
      <p class="muted" style="margin-bottom:12px">هذا السجل بينكتب لحاله، وما بيقدر أي حساب يعدّله أو يمسحه.</p>
      <div data-list></div>`);
    list();
  }

  const options = (all, values, sel) => html`<option value="">${all}</option>${[...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'))
    .map((v) => html`<option value="${v}" ${v === sel ? html`selected` : ''}>${v}</option>`)}`;

  function filtered(q = search.trim()) {
    const out = rows.filter((r) => (!who || r.by_name === who) && (!what || r.action === what) && (!q || `${r.by_name} ${r.action} ${r.subject} ${r.details}`.includes(q)));
    return oldest ? out.reverse() : out;
  }

  function list() {
    const q = search.trim();
    const shown = filtered(q);
    setHTML($('[data-list]', el), shown.length ? html`<div class="table-wrap"><table class="data">
      <thead><tr><th>الوقت</th><th>مين</th><th>العملية</th><th>على</th><th>التفاصيل</th></tr></thead>
      <tbody>${shown.map((r) => html`<tr>
        <td class="num" style="font-size:12px">${fmtDateTime(r.at)}</td>
        <td><b>${r.by_name}</b>${r.by_role ? html`<div class="muted" style="font-size:11px">${ROLE_LABELS[r.by_role]}</div>` : ''}</td>
        <td><span class="badge ${/إلغاء|حذف|رفض/.test(r.action) ? 'badge-danger' : ''}">${r.action}</span></td>
        <td class="wrap">${r.subject}</td><td class="wrap">${r.details}</td></tr>`)}</tbody></table></div>`
      : emptyTpl('لا توجد عمليات'));
  }

  el.addEventListener('change', (e) => {
    if (e.target.matches('[data-day]')) { day = e.target.value || todayYMD(); who = ''; what = ''; load(); }
    if (e.target.matches('[data-who]')) { who = e.target.value; list(); }
    if (e.target.matches('[data-what]')) { what = e.target.value; list(); }
  });
  el.addEventListener('input', (e) => { if (e.target.matches('[data-search]')) { search = e.target.value; list(); } });
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-retry]')) return load();
    const ob = e.target.closest('[data-order]');
    if (ob) { oldest = !oldest; ob.textContent = oldest ? '⬆ الأقدم أولاً' : '⬇ الأحدث أولاً'; return list(); }
    if (e.target.closest('[data-csv]')) {
      return downloadCSV(`dailydose-log-${day}.csv`, [['الوقت', 'مين', 'العملية', 'على', 'التفاصيل'],
        ...filtered().map((r) => [fmtDateTime(r.at), r.by_name, r.action, r.subject, r.details])]);
    }
  });
  load();
}
