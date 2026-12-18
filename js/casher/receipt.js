// قوالب الطباعة: فاتورة الزبون وورقة المطبخ
import { sb, html, money, fmtNum, fmtDateTime, fmtTime, toast, errMsg } from '../common.js?v=186';
import { orderPlace } from '../orders-feed.js?v=186';
import { printThermal } from './thermal.js?v=186';
import { logPrint } from './printlog.js?v=186';

const METHOD = { cash: 'كاش', card: 'بطاقة' };

/**
 * الأصناف المتطابقة بسطر واحد: بعد ضم طلبات الطاولة (بعد ورقة المطبخ) نفس الصنف بنفس السعر بيصير سطر وحد
 * بكمية مجموعة، والملاحظات المختلفة بتنكتب تحته.
 */
export function groupLines(lines) {
  const map = new Map();
  (lines || []).forEach((l) => {
    const key = `${l.item_id ?? l.item_name}|${l.unit_price ?? ''}|${l.unit_discount ?? 0}`;
    const g = map.get(key);
    if (!g) { map.set(key, { ...l, qty: Number(l.qty), line_total: Number(l.line_total || 0), notes: l.note ? [l.note] : [] }); return; }
    g.qty += Number(l.qty);
    g.line_total += Number(l.line_total || 0);
    if (l.note && !g.notes.includes(l.note)) g.notes.push(l.note);
  });
  return [...map.values()].map((g) => ({ ...g, note: g.notes.join(' · ') || null }));
}

/** سعر الواحدة قبل الخصم (الخصم بينكتب تحت لحالو) */
const unitOf = (l) => (l.unit_price != null ? Number(l.unit_price) : Math.round(Number(l.line_total || 0) / Math.max(1, Number(l.qty))));

// شكل الفاتورة (من «إعدادات الطباعة»، محفوظ بإعدادات المحل)
export const RECEIPT_STYLES = { classic: 'الكلاسيكي', lines: 'خطوط عريضة', boxed: 'إطارات', simple: 'بسيط' };
export const RECEIPT_DEFAULT = {
  style: 'classic', title: '', titleSize: 'normal', header: '', footer: 'شكراً لزيارتكم ديلي دوز!', footer2: '',
  cup: true, address: true, phone: true, price: true, count: true, totalDark: false,
};
export function receiptDesign(raw) {
  const d = { ...RECEIPT_DEFAULT };
  Object.keys(d).forEach((k) => { if (typeof raw?.[k] === typeof d[k]) d[k] = raw[k]; });
  if (!RECEIPT_STYLES[d.style]) d.style = 'classic';
  if (d.titleSize !== 'big') d.titleSize = 'normal';
  return d;
}
/** نص بأكتر من سطر */
const linesTpl = (text, cls) => String(text || '').split('\n').map((t) => t.trim()).filter(Boolean).map((t) => html`<div class="${cls}">${t}</div>`);

export function receiptTpl(o, settings) {
  const d = receiptDesign(settings?.receipt);
  return html`<div class="receipt st-${d.style} ${d.totalDark ? 'total-dark' : ''}">
    <h1 class="${d.titleSize === 'big' ? 'huge' : ''}">${d.title || settings?.cafe_name || 'Daily Dose'}${d.cup ? ' ☕' : ''}</h1>
    ${d.address && settings?.address ? html`<div class="center small">${settings.address}</div>` : ''}
    ${d.phone && settings?.phone ? html`<div class="center small">${settings.phone}</div>` : ''}
    ${linesTpl(d.header, 'center head-note')}
    <div class="big place">${orderPlace(o)}</div>
    <div class="center small">فاتورة #${o.id} · ${fmtDateTime(o.created_at)}</div>
    ${o.customer_phone ? html`<div class="center small">${o.customer_phone}</div>` : ''}
    <hr>
    <table class="items">
      <thead><tr><th>الصنف</th>${d.price ? html`<th>السعر</th>` : ''}<th>العدد</th><th>الإجمالي</th></tr></thead>
      <tbody>${groupLines(o.order_items).map((l) => html`<tr>
        <td>${l.item_name}${l.note ? html`<div class="note">✎ ${l.note}</div>` : ''}</td>
        ${d.price ? html`<td class="n">${fmtNum(unitOf(l))}</td>` : ''}<td class="n">${l.qty}</td><td class="n">${fmtNum(unitOf(l) * Number(l.qty))}</td></tr>`)}</tbody>
    </table>
    <hr>
    ${d.count ? html`<div class="line"><span>عدد القطع</span><span>${(o.order_items || []).reduce((a, l) => a + Number(l.qty), 0)}</span></div>` : ''}
    ${o.discount || o.service || o.tax ? html`<div class="line"><span>المجموع</span><span>${money(o.subtotal)}</span></div>` : ''}
    ${o.discount ? html`<div class="line"><span>الخصم</span><span>− ${money(o.discount)}</span></div>` : ''}
    ${o.service ? html`<div class="line"><span>الخدمة</span><span>${money(o.service)}</span></div>` : ''}
    ${o.tax ? html`<div class="line"><span>الضريبة</span><span>${money(o.tax)}</span></div>` : ''}
    ${Number(o.pay_discount) > 0 ? html`<div class="line"><span>قبل خصم الفاتورة</span><span>${money(Number(o.total) + Number(o.pay_discount))}</span></div>
      <div class="line"><span>خصم ${o.pay_discount_pct}%</span><span>− ${money(o.pay_discount)}</span></div>` : ''}
    <div class="line total"><span>إجمالي الفاتورة</span><span>${money(o.total)}</span></div>
    ${o.payment_method ? html`
      <div class="line"><span>الدفع</span><span>${METHOD[o.payment_method]}</span></div>
      ${o.payment_method === 'cash' ? html`
        <div class="line"><span>المستلم</span><span>${money(o.amount_received)}</span></div>
        <div class="line"><span>الباقي</span><span>${money(o.change_due)}</span></div>` : ''}`
    : html`<div class="line"><span>الحالة</span><span>غير مدفوع</span></div>`}
    ${d.footer.trim() || d.footer2.trim() ? html`<div class="end">${linesTpl(d.footer, 'thanks')}${linesTpl(d.footer2, 'small')}</div>` : ''}
  </div>`;
}

/** ورقة المطبخ: المكان والأصناف والملاحظات، بلا أسعار */
export function kitchenTpl(o) {
  return html`<div class="ticket">
    <div class="big">${orderPlace(o)}</div>
    <div class="center small">ورقة المطبخ · طلب #${o.id} · ${fmtTime(o.created_at)}</div>
    <hr>
    ${(o.order_items || []).map((l) => html`<div class="item">${l.qty}× ${l.item_name}
      ${l.note ? html`<div class="note">✎ ${l.note}</div>` : ''}</div>`)}
  </div>`;
}

/** تقرير الوردية */
export const shiftTpl = (s) => html`<div class="receipt">
    <h1>تقرير وردية #${s.id}</h1>
    <div class="line"><span>الفتح</span><span>${fmtDateTime(s.opened_at)}</span></div>
    <div class="line"><span>الإغلاق</span><span>${s.closed_at ? fmtDateTime(s.closed_at) : '—'}</span></div>
    <hr>
    <div class="line"><span>بداية الصندوق</span><span>${money(s.opening_cash)}</span></div>
    <div class="line"><span>مبيعات كاش</span><span>${money(s.cash_sales)}</span></div>
    <div class="line"><span>مبيعات بطاقة</span><span>${money(s.card_sales)}</span></div>
    <div class="line"><span>مصاريف من الصندوق</span><span>${money(s.cash_expenses)}</span></div>
    ${s.other_in ? html`<div class="line"><span>عربون الطلبات المسبقة</span><span>${money(s.other_in)}</span></div>` : ''}
    <hr>
    <div class="line"><span>المتوقع</span><span>${money(s.expected_cash)}</span></div>
    <div class="line"><span>المعدود</span><span>${s.counted_cash != null ? money(s.counted_cash) : '—'}</span></div>
    <div class="line total"><span>الفرق</span><span>${s.difference != null ? money(s.difference) : '—'}</span></div>
    ${s.note ? html`<p>ملاحظة: ${s.note}</p>` : ''}
  </div>`;

/** ورقة مطبخ بلا تسجيل على الطلب (إعادة طباعة، أو طلب محفوظ بدون نت) */
export function printTicket(order) {
  printThermal(kitchenTpl(order));
  logPrint('kitchen', order);
}

/**
 * ورقة المطبخ: بتنطبع (إذا print)، وبيتسجّل إنها انطبعت. طلب الطاولة بعدها بينضم
 * لطلب الطاولة المفتوح، فبيصير الحساب بفاتورة وحدة. بيرجّع { order_id, merged } أو null.
 */
export async function printKitchen(order, ctx, { print = true } = {}) {
  if (print) printTicket(order);
  if (typeof order.id !== 'number') return null;   // طلب محفوظ بدون نت: بيتسجّل وقت يرتفع
  const { data, error } = await sb.rpc('mark_ticket', { p_order_id: order.id });
  if (error) { if (error.code !== 'PGRST202') toast(errMsg(error), 'error'); return null; }
  ctx.feed?.patch(order.id, { ticket_at: new Date().toISOString() });
  if (data.merged) {
    toast(`انضم لطلب الطاولة #${data.order_id}: فاتورة وحدة`, 'success', 6000);
    await ctx.feed?.reload();
  }
  return data;
}

/** طباعة فاتورة الزبون: بتنسجّل على الطلب، وبعدها الكاشير ما عاد يقدر يحذفه */
export async function printInvoice(order, ctx) {
  const { error } = await sb.rpc('mark_printed', { p_order_id: order.id });
  if (error) { toast(errMsg(error), 'error'); return; }
  ctx.feed?.patch(order.id, { printed_at: new Date().toISOString() });
  printThermal(receiptTpl(order, ctx.settings));
  logPrint('invoice', order);
}

/** فاتورة بدون نت: بتنطبع من الجهاز، وبتتسجّل بالسجل لما يرجع النت */
export function printInvoiceOffline(order, ctx) {
  printThermal(receiptTpl(order, ctx.settings));
  logPrint('invoice', order, { offline: true });
}
