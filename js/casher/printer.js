// تبويب إعدادات الطباعة: ورقة المطبخ والفاتورة، كل وحدة بقياسها
import { html, setHTML, $, toast, formData } from '../common.js?v=153';
import { kitchenTpl, receiptTpl } from './receipt.js?v=153';
import { printThermal, measureThermal, getPaper, setPaper, cleanPaper, PAPER_DEFAULT, LIMITS } from './thermal.js?v=153';

// طلب وهمي للتجربة (ما بينحفظ بالنظام)
const sample = () => ({
  id: 'تجربة', order_type: 'table', table_number: 5, created_at: new Date().toISOString(),
  subtotal: 650, discount: 0, service: 0, tax: 0, total: 650, payment_method: 'cash', amount_received: 1000, change_due: 350,
  order_items: [{ item_name: 'قهوة تركية', qty: 2, note: 'بلا سكر', unit_price: 150, unit_discount: 0, line_total: 300 }, { item_name: 'بان كيك', qty: 1, note: null, unit_price: 350, unit_discount: 0, line_total: 350 }],
});
const KINDS = { kitchen: '🎫 ورقة المطبخ', invoice: '🧾 فاتورة الزبون' };
const FIELDS = { font: 'حجم الخط %', min: 'أقل طول للورقة (ملم)', extra: 'فراغ بآخر الورقة (ملم)' };

export function mount(el, ctx) {
  const tpl = (kind) => (kind === 'kitchen' ? kitchenTpl(sample()) : receiptTpl(sample(), ctx.settings));

  function render() {
    const p = getPaper();
    setHTML(el, html`
      <div class="page-head"><h2>إعدادات الطباعة</h2></div>
      <p class="muted" style="margin-bottom:12px">بتنحفظ على <b>هالجهاز</b> بس، فاضبطها على الكمبيوتر الموصولة فيه الطابعة.</p>
      <form novalidate style="max-width:760px">
        <div class="card" style="margin-bottom:12px"><div class="field" style="margin:0"><label for="pr-width">عرض ورق الطابعة</label>
          <select class="input" id="pr-width" name="width">
            <option value="80" ${p.width === 80 ? html`selected` : ''}>80 ملم (العريض)</option>
            <option value="58" ${p.width === 58 ? html`selected` : ''}>58 ملم (الضيق)</option></select></div></div>
        <div class="grid-2">
          ${Object.entries(KINDS).map(([k, title]) => html`<section class="card" data-kind="${k}">
            <h3 style="margin-bottom:10px">${title}</h3>
            ${Object.entries(FIELDS).map(([f, label]) => html`<div class="field"><label for="pr-${k}-${f}">${label}</label>
              <input class="input num" id="pr-${k}-${f}" name="${k}_${f}" type="number" inputmode="numeric" min="${LIMITS[f][0]}" max="${LIMITS[f][1]}" step="1" value="${p[k][f]}"></div>`)}
            <p class="muted" style="font-size:13px;margin-bottom:10px">طول ورقة التجربة: <b class="num" data-len></b> ملم</p>
            <button class="btn btn-sm" type="button" data-test="${k}">🖨️ اطبع تجربة</button>
          </section>`)}
        </div>
        <p class="muted" style="font-size:13px;margin:12px 0">أقصر ورقة هي عرض الورق + ١ (يعني ٨١ ملم على ورق ٨٠)، لأن الأقصر بتطلع بالعرض. بنافذة الطباعة اختار الهوامش «بلا». وبتعريف الطابعة بالويندوز اختار ورق اللفة المستمرة (S80 x 3276).</p>
        <div class="row"><button class="btn btn-gold" type="submit">حفظ</button>
          <button class="btn" type="button" data-reset>رجّع الأصلي</button></div>
      </form>
      <section class="card kiosk-card" style="max-width:760px;margin-top:14px">
        <h3 style="margin-bottom:6px">⚡ طباعة مباشرة بدون نافذة</h3>
        <p class="muted" style="margin-bottom:10px">بتخلّي الفواتير وأوراق المطبخ تنطبع لحالها بلا ما تطلع نافذة الطباعة. بتنعمل مرة وحدة على لابتوب الكاشير، وبتشتغل مع التطبيق المثبّت.</p>
        <ol class="kiosk-steps">
          <li>نزّل الأداة: <a class="btn btn-sm btn-gold" href="downloads/daily-dose-print.bat" download>⬇ أداة الطباعة المباشرة</a></li>
          <li>افتح الملف اللي نزل (دبل كليك). إذا طلع تحذير أزرق من ويندوز: «More info» ← «Run anyway».</li>
          <li>سكّر كل نوافذ Chrome و Edge، وخلّي طابعة الفواتير هي <b>الطابعة الافتراضية</b> بويندوز.</li>
          <li>افتح الكاشير من أيقونته واطبع «تجربة» من فوق: لازم تنطبع بلا نافذة.</li>
        </ol>
        <p class="muted" style="font-size:12px;margin-top:8px">بدك ترجع النافذة؟ <a href="downloads/daily-dose-print-undo.bat" download>نزّل أداة الرجوع</a> وشغّلها بنفس الطريقة.</p>
      </section>`);
    lengths();
  }

  const read = () => {
    const d = formData($('form', el));
    return cleanPaper({ width: d.width, ...Object.fromEntries(Object.keys(KINDS).map((k) => [k, Object.fromEntries(Object.keys(FIELDS).map((f) => [f, d[`${k}_${f}`]]))])) });
  };
  function lengths() {
    const p = read();
    Object.keys(KINDS).forEach((k) => { $(`[data-kind="${k}"] [data-len]`, el).textContent = measureThermal(tpl(k), p); });
  }
  function save(p, msg) {
    try { setPaper(p); toast(msg, 'success'); } catch { toast('ما قدرنا نحفظ على هالجهاز.', 'error'); }
    render();
  }

  el.addEventListener('input', lengths);
  el.addEventListener('submit', (e) => { e.preventDefault(); save(read(), 'انحفظت إعدادات الطباعة'); });
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-reset]')) return save(PAPER_DEFAULT, 'رجعت الإعدادات الأصلية');
    const t = e.target.closest('[data-test]');
    if (!t) return undefined;
    try { setPaper(read()); } catch { /* تجاهل */ }   // التجربة بتنطبع بالقيم المكتوبة، وبتنحفظ
    render();
    return printThermal(tpl(t.dataset.test));
  });
  render();
}
