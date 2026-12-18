// تبويب إعدادات الطباعة: ورقة المطبخ والفاتورة، كل وحدة بقياسها
import { sb, html, setHTML, $, toast, formData, errMsg, withBusy } from '../common.js?v=190';
import { kitchenTpl, receiptTpl, receiptDesign, RECEIPT_DEFAULT, RECEIPT_DISC, RECEIPT_STYLES } from './receipt.js?v=190';
import { printThermal, measureThermal, previewThermal, getPaper, setPaper, cleanPaper, PAPER_DEFAULT, LIMITS } from './thermal.js?v=190';

// طلب وهمي للتجربة (ما بينحفظ بالنظام)
const sample = () => ({
  id: 'تجربة', order_type: 'table', table_number: 5, created_at: new Date().toISOString(),
  subtotal: 650, discount: 0, service: 0, tax: 0, pay_discount: 65, pay_discount_pct: 10, total: 585, payment_method: 'cash', amount_received: 1000, change_due: 415,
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
      ${ctx.isManager ? designTpl() : ''}
      <h3 style="margin-bottom:6px">📏 قياس الورق</h3>
      <p class="muted" style="margin-bottom:12px">بتنحفظ على <b>هالجهاز</b> بس، فاضبطها على الكمبيوتر الموصولة فيه الطابعة.</p>
      <form data-paper-form novalidate style="max-width:760px">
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
    paintPreview();
  }

  // ---------- شكل الفاتورة وعبارة النهاية (لصاحب المحل، لكل الأجهزة) ----------
  let design = receiptDesign(ctx.settings?.receipt);
  const FLAGS = { cup: 'رمز الفنجان ☕ جنب الاسم', address: 'العنوان', phone: 'رقم المحل', price: 'عمود سعر الواحدة', count: 'عدد القطع', totalDark: 'الإجمالي بخلفية سودا' };
  function designTpl() {
    const d = design;
    return html`<section class="card receipt-design">
      <form data-design novalidate>
        <h3>🧾 شكل الفاتورة وعبارة النهاية</h3>
        <p class="muted" style="font-size:13px;margin-bottom:12px">بتنحفظ للمحل كله: بتوصل لكل أجهزة الكاشير.</p>
        <div class="field"><label>الشكل</label><div class="seg seg-wide" data-styles>
          ${Object.entries(RECEIPT_STYLES).map(([k, l]) => html`<button type="button" class="${d.style === k ? 'on' : ''}" data-style="${k}">${l}</button>`)}</div></div>
        <div class="field"><label for="rc-title">الاسم اللي فوق</label>
          <input class="input" id="rc-title" name="title" maxlength="40" value="${d.title}" placeholder="${ctx.settings?.cafe_name || 'Daily Dose'}"></div>
        <div class="field"><label for="rc-size">حجم الاسم</label><select class="input" id="rc-size" name="titleSize">
          <option value="normal" ${d.titleSize === 'normal' ? html`selected` : ''}>عادي</option><option value="big" ${d.titleSize === 'big' ? html`selected` : ''}>كبير</option></select></div>
        <div class="field"><label for="rc-head">عبارة تحت الاسم (اختياري)</label>
          <textarea class="input" id="rc-head" name="header" rows="2" maxlength="120" placeholder="مثلًا: أهلًا وسهلًا">${d.header}</textarea></div>
        <div class="field"><label for="rc-foot">عبارة النهاية</label>
          <textarea class="input" id="rc-foot" name="footer" rows="2" maxlength="200">${d.footer}</textarea></div>
        <div class="field"><label for="rc-foot2">سطر صغير تحتها (اختياري)</label>
          <textarea class="input" id="rc-foot2" name="footer2" rows="2" maxlength="200" placeholder="مثلًا: تابعونا على إنستغرام daily_dose_cafesy">${d.footer2}</textarea></div>
        <div class="field"><label for="rc-disc">السعر بعد الخصم</label><select class="input" id="rc-disc" name="disc">
          ${Object.entries(RECEIPT_DISC).map(([k, l]) => html`<option value="${k}" ${d.disc === k ? html`selected` : ''}>${l}</option>`)}</select></div>
        <div class="field"><label>شو يبين بالفاتورة</label><div class="rc-flags">
          ${Object.entries(FLAGS).map(([k, l]) => html`<label class="check"><input type="checkbox" name="${k}" ${d[k] ? html`checked` : ''}> ${l}</label>`)}</div></div>
        <p class="form-error" role="alert"></p>
        <div class="row"><button class="btn btn-gold" type="submit">💾 حفظ شكل الفاتورة</button>
          <button class="btn" type="button" data-design-test>🖨️ اطبع تجربة</button>
          <button class="btn btn-ghost" type="button" data-design-reset>رجّع الأصلي</button></div>
      </form>
      <div class="rc-preview"><small class="muted">معاينة</small><div data-preview></div></div>
    </section>`;
  }
  function readDesign() {
    const f = $('[data-design]', el);
    const d = { style: $('[data-style].on', f)?.dataset.style };
    Object.keys(RECEIPT_DEFAULT).filter((k) => k !== 'style').forEach((k) => {
      d[k] = typeof RECEIPT_DEFAULT[k] === 'boolean' ? f.elements[k].checked : f.elements[k].value;
    });
    return receiptDesign(d);
  }
  const designed = () => receiptTpl(sample(), { ...ctx.settings, receipt: design });
  function paintPreview() {
    const host = $('[data-preview]', el);
    if (host) previewThermal(designed(), getPaper(), host);
  }
  async function saveDesign(btn) {
    const err = $('[data-design] .form-error', el);
    err.textContent = '';
    await withBusy(btn, async () => {
      const { error } = await sb.from('settings').update({ receipt: design }).eq('id', 1);
      if (error) { err.textContent = errMsg(error); return; }
      ctx.settings.receipt = design;
      await ctx.loadSettings().catch(() => {});
      toast('انحفظ شكل الفاتورة', 'success');
    });
  }

  const read = () => {
    const d = formData($('[data-paper-form]', el));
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

  const onDesign = () => { design = readDesign(); paintPreview(); };
  el.addEventListener('input', (e) => (e.target.closest('[data-design]') ? onDesign() : lengths()));
  el.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.matches('[data-design]')) { design = readDesign(); return saveDesign(e.target.querySelector('[type=submit]')); }
    return save(read(), 'انحفظت إعدادات الطباعة');
  });
  el.addEventListener('click', (e) => {
    const st = e.target.closest('[data-style]');
    if (st) { el.querySelectorAll('[data-style]').forEach((b) => b.classList.toggle('on', b === st)); return onDesign(); }
    if (e.target.closest('[data-design-test]')) { design = readDesign(); return printThermal(designed()); }
    if (e.target.closest('[data-design-reset]')) { design = { ...RECEIPT_DEFAULT }; render(); return toast('رجع الشكل الأصلي بالمعاينة. اضغط «حفظ» لتثبيته.'); }
    if (e.target.closest('[data-reset]')) return save(PAPER_DEFAULT, 'رجعت الإعدادات الأصلية');
    const t = e.target.closest('[data-test]');
    if (!t) return undefined;
    try { setPaper(read()); } catch { /* تجاهل */ }   // التجربة بتنطبع بالقيم المكتوبة، وبتنحفظ
    render();
    return printThermal(tpl(t.dataset.test));
  });
  render();
}
