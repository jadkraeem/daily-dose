// استرجاع نسخة احتياطية (لصاحب المحل فقط): من ملف، أو تراجع إلى وضع حُفظ على الخادم قبل استرجاع سابق.
// الخادم يستبدل البيانات كلها دفعة واحدة أو لا يغيّر شيئاً (dd_0058)
import { sb, html, setHTML, $, toast, errMsg, withBusy, openModal, fmtDateTime, fmtNum } from '../common.js?v=191';
import { isOffline } from '../offline.js?v=191';

const WORD = 'استرجاع';
const NAMES = {
  menu_items: 'الأصناف', categories: 'الأقسام', orders: 'الطلبات', shifts: 'الورديات', expenses: 'المصاريف', employees: 'الموظفون',
  salary_payments: 'دفعات الرواتب', ingredients: 'المواد', loyalty_cards: 'بطاقات الولاء', credit_customers: 'زبائن الديون', suppliers: 'الموردون',
  preorders: 'الطلبات المسبقة', table_reservations: 'الحجوزات', offers: 'العروض', events: 'الفعاليات',
};

/** نافذة التأكيد: محتوى النسخة وكتابة كلمة قبل التنفيذ */
function ask(title, at, counts, run) {
  const { body } = openModal(title, html`
    <form data-restore novalidate>
      <p>البيانات كما كانت في <b>${fmtDateTime(at)}</b>:</p>
      <div class="table-wrap" style="margin-block:10px"><table class="data"><tbody>
        ${Object.entries(NAMES).filter(([k]) => counts[k] > 0).map(([k, l]) => html`<tr><td>${l}</td><td class="num">${fmtNum(counts[k])}</td></tr>`)}</tbody></table></div>
      <p class="badge-warn" style="padding:10px 12px;border-radius:var(--r-sm);margin-bottom:12px">سيُحذف كل ما سُجّل بعد هذا التاريخ من طلبات ومصاريف وتعديلات. لا تتغيّر الحسابات والصلاحيات.</p>
      <div class="field"><label for="rs-word">للتأكيد اكتب كلمة «${WORD}»</label><input class="input" id="rs-word" autocomplete="off"></div>
      <div class="row" style="gap:8px"><button class="btn btn-danger" type="submit" disabled>استرجاع البيانات</button>
        <button class="btn" data-close type="button">إلغاء</button></div>
    </form>`);
  const f = $('[data-restore]', body), word = $('#rs-word', body), ok = $('[type=submit]', body);
  word.addEventListener('input', () => { ok.disabled = word.value.trim() !== WORD; });
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    if (ok.disabled) return;
    if (isOffline()) { toast('الاسترجاع يحتاج إلى الإنترنت.', 'error'); return; }
    withBusy(ok, async () => {
      const { error } = await run();
      if (error) { toast(errMsg(error), 'error', 7000); return; }
      toast('تم الاسترجاع. جارٍ إعادة فتح الصفحة…', 'success');
      setTimeout(() => location.reload(), 1200);   // كل الأقسام تقرأ البيانات من جديد
    });
  });
}

/** بطاقة الاسترجاع في تبويب النسخ الاحتياطي */
export async function mountRestore(box) {
  let points = [];
  const draw = () => setHTML(box, html`
    <section class="card" style="margin-top:14px">
      <h3 style="margin-bottom:6px">استرجاع نسخة</h3>
      <p class="muted" style="margin-bottom:10px">تعود البيانات كما كانت وقت النسخة، ويُحذف ما سُجّل بعدها. قبل كل استرجاع يُحفظ الوضع الحالي تلقائياً لتتمكن من التراجع.</p>
      <input type="file" accept=".json,application/json" data-rs-file hidden aria-label="ملف النسخة">
      <button class="btn" data-rs-pick type="button">اختيار ملف النسخة</button>
      ${points.length ? html`<h4 style="margin-block:14px 6px">محفوظ قبل آخر استرجاع</h4>
        ${points.map((p) => html`<div class="row" style="gap:8px;justify-content:space-between;flex-wrap:wrap;padding-block:6px">
          <span>${fmtDateTime(p.at)} <small class="muted">${p.by_name}</small></span><button class="btn" data-rs-undo="${p.id}" type="button">تراجع إلى هذا الوضع</button></div>`)}` : ''}
    </section>`);
  draw();
  box.addEventListener('click', (e) => {
    if (e.target.closest('[data-rs-pick]')) { $('[data-rs-file]', box).click(); return; }
    const p = points.find((x) => String(x.id) === e.target.closest('[data-rs-undo]')?.dataset.rsUndo);
    if (p) ask('التراجع إلى وضع سابق', p.at, p.counts, () => sb.rpc('backup_undo', { p_point: p.id }));
  });
  box.addEventListener('change', async (e) => {
    const inp = e.target.closest('[data-rs-file]'), file = inp?.files[0];
    if (!file) return;
    inp.value = '';
    let data = null;
    try { data = JSON.parse(await file.text()); } catch { /* ليس ملف نسخة */ }
    if (data?.format !== 'dailydose-backup' || !data.tables || !data.created_at) { toast('هذا ليس ملف نسخة احتياطية من هذا النظام.', 'error'); return; }
    const counts = Object.fromEntries(Object.entries(data.tables).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0]));
    ask('استرجاع نسخة من ملف', data.created_at, counts, () => sb.rpc('backup_restore', { p_data: data }));
  });
  if (isOffline()) return;
  const { data } = await sb.rpc('backup_points');
  if (data?.length) { points = data; draw(); }
}
