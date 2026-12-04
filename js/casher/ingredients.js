// المواد الخام: الوحدات وتنسيق الكميات ونافذة التوريد/التالف/الجرد (بتستعملها «التكلفة والمقادير» و«المخزون والكميات»)
import { sb, html, $, toast, errMsg, withBusy, openModal, formData, fmtNum } from '../common.js?v=160';

/** الوحدة الأساسية لكل مادة، والوحدة الكبيرة إلها (كيلو، لتر) */
export const UNITS = {
  g: { short: 'غ', label: 'غرام', hint: 'للأشياء اللي بتنوزن (بن، سكر، شوكولا)', big: { key: 'kg', short: 'كغ', label: 'كيلو', f: 1000 } },
  ml: { short: 'مل', label: 'مل', hint: 'للسوائل (حليب، سيروب، عصير)', big: { key: 'l', short: 'لتر', label: 'لتر', f: 1000 } },
  pc: { short: 'حبة', label: 'حبة', hint: 'للقطع (كاسات، علب، خبز، بيض)', big: null },
};

const trim2 = (n) => fmtNum(Math.round(Number(n) * 100) / 100);

/** كمية بالوحدة الأساسية ← نص مقروء («1.5 كغ»، «300 مل»، «12 حبة») */
export function fmtQty(q, unit) {
  const u = UNITS[unit] || UNITS.pc, n = Number(q) || 0;
  if (u.big && Math.abs(n) >= u.big.f) return `${trim2(n / u.big.f)} ${u.big.short}`;
  return `${trim2(n)} ${u.short}`;
}

/** تكلفة الوحدة الأساسية (ليرة لكل غرام/مل/حبة) */
export const unitCost = (i) => (Number(i.pack_price) || 0) / (Number(i.pack_size) || 1);

/** سعر صغير بفواصل عشرية إذا لزم (16.5 ل.س) */
export function fmtCost(n, cur) {
  const v = Number(n) || 0;
  const s = v >= 100 ? fmtNum(Math.round(v)) : v >= 1 ? trim2(v) : fmtNum(Math.round(v * 1000) / 1000);
  return cur ? `${s} ${cur}` : s;
}

/** خيارات الإدخال لمادة: الوحدة الكبيرة والصغيرة، وكمان «عبوة» إذا معروفة */
export function entryUnits(unit, packSize) {
  const u = UNITS[unit] || UNITS.pc;
  const list = [];
  if (packSize && Number(packSize) !== 1) list.push({ key: 'pack', label: `عبوة (${fmtQty(packSize, unit)})`, f: Number(packSize) });
  if (u.big) list.push({ key: u.big.key, label: u.big.label, f: u.big.f });
  list.push({ key: unit, label: u.label, f: 1 });
  return list;
}

/** حقل كمية + اختيار الوحدة */
export const qtyFieldTpl = (id, name, label, unit, packSize, value = '', pick = null) => {
  const opts = entryUnits(unit, packSize);
  const sel = pick || opts[0].key;
  return html`<div class="field"><label for="${id}">${label}</label>
    <div class="qty-unit"><input class="input num" id="${id}" name="${name}" type="number" min="0" step="any" inputmode="decimal" value="${value}">
    <select class="input" name="${name}_u" aria-label="الوحدة">${opts.map((o) => html`<option value="${o.key}" data-f="${o.f}" ${o.key === sel ? html`selected` : ''}>${o.label}</option>`)}</select></div></div>`;
};

/** قراءة حقل الكمية بالوحدة الأساسية (أو null إذا فاضي/غلط) */
export function readQty(form, name) {
  const v = String(form.elements[name]?.value ?? '').trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(',', '.');
  if (v === '') return null;
  const n = Number(v);
  const sel = form.elements[name + '_u'];
  const f = Number(sel?.selectedOptions?.[0]?.dataset.f || 1);
  return Number.isFinite(n) ? Math.round(n * f * 100) / 100 : NaN;
}

export function levelOf(i) {
  if (!(Number(i.low_threshold) > 0)) return 'ok';   // بلا حد تنبيه (خلطة بيتية، مبلغ ثابت…): ما منزعج
  if (Number(i.stock_qty) <= 0) return 'out';
  if (Number(i.stock_qty) <= Number(i.low_threshold)) return 'low';
  return 'ok';
}
export const levelBadge = (i) => {
  const l = levelOf(i);
  if (!(Number(i.low_threshold) > 0) && Number(i.stock_qty) <= 0) return html`<span class="muted">بلا تنبيه</span>`;
  return l === 'out' ? html`<span class="badge badge-danger">خلصت</span>` : l === 'low' ? html`<span class="badge badge-warn">قرّبت تخلص</span>` : html`<span class="badge badge-ok">جيد</span>`;
};

/** توريد / تالف / جرد فعلي لمادة خام. بيرجّع true إذا انحفظ */
export function moveIngredientForm(i, act, { isManager = false, currency = '', onDone } = {}) {
  const titles = { restock: `توريد — ${i.name}`, waste: `تسجيل تالف — ${i.name}`, adjust: `جرد فعلي — ${i.name}` };
  const label = act === 'adjust' ? 'الكمية الموجودة فعليًا هلق' : act === 'waste' ? 'الكمية التالفة' : 'الكمية اللي وصلت';
  const m = openModal(titles[act], html`<form novalidate>
      <p class="muted" style="margin-bottom:12px">بالنظام هلق: <b class="num">${fmtQty(i.stock_qty, i.unit)}</b></p>
      ${qtyFieldTpl('mi-qty', 'qty', label, i.unit, i.pack_size)}
      ${act === 'restock' && isManager ? html`<div class="field"><label for="mi-price">سعر العبوة الجديد (إذا تغيّر) — ${fmtQty(i.pack_size, i.unit)}</label>
        <input class="input num" id="mi-price" name="price" type="number" min="0" step="1" inputmode="numeric" placeholder="${i.pack_price != null ? fmtNum(i.pack_price) : ''}"></div>` : ''}
      <div class="field"><label for="mi-note">ملاحظة (اختياري)</label><input class="input" id="mi-note" name="note" maxlength="200" placeholder="${act === 'restock' ? 'مثلًا: فاتورة المورّد' : ''}"></div>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-gold" type="submit">حفظ</button>
    </form>`);
  const form = $('form', m.body);
  const err = $('.form-error', form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = readQty(form, 'qty');
    if (q === null || !Number.isFinite(q) || q < 0 || (act !== 'adjust' && q === 0)) { err.textContent = 'اكتب كمية صحيحة.'; return; }
    const change = act === 'restock' ? q : act === 'waste' ? -q : Math.round((q - Number(i.stock_qty)) * 100) / 100;
    if (change === 0) { err.textContent = 'الكمية مطابقة للنظام، ما في شي يتصحّح.'; return; }
    const f = formData(form);
    const price = f.price !== undefined && String(f.price).trim() !== '' ? Number(f.price) : null;
    if (price !== null && (!Number.isInteger(price) || price < 0)) { err.textContent = 'السعر غير صحيح.'; return; }
    await withBusy(form.querySelector('[type=submit]'), async () => {
      const { error } = await sb.rpc('move_ingredient', { p_id: i.id, p_change: change, p_reason: act, p_note: (f.note || '').trim() || null, p_pack_price: price });
      if (error) { err.textContent = errMsg(error); return; }
      m.close();
      toast(act === 'restock' ? `انضاف ${fmtQty(q, i.unit)} ${i.name}${price !== null ? ` · السعر الجديد ${fmtNum(price)} ${currency}` : ''}` : 'تم تحديث الكمية', 'success');
      onDone?.();
    });
  });
}
