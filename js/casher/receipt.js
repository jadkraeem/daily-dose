// قوالب الطباعة: فاتورة الزبون وورقة المطبخ
import { sb, html, money, fmtNum, fmtDateTime, fmtTime, toast, errMsg } from '../common.js?v=148';
import { orderPlace } from '../orders-feed.js?v=148';
import { printThermal } from './thermal.js?v=148';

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

export function receiptTpl(o, settings) {
  return html`<div class="receipt">
    <h1>${settings?.cafe_name || 'Daily Dose'} ☕</h1>
    ${settings?.address ? html`<div class="center small">${settings.address}</div>` : ''}
    ${settings?.phone ? html`<div class="center small">${settings.phone}</div>` : ''}
    <div class="big">${orderPlace(o)}</div>
    <div class="center small">فاتورة #${o.id} · ${fmtDateTime(o.created_at)}</div>
    ${o.customer_phone ? html`<div class="center small">${o.customer_phone}</div>` : ''}
    <hr>
    <table class="items">
      <thead><tr><th>الصنف</th><th>السعر</th><th>العدد</th><th>الإجمالي</th></tr></thead>
      <tbody>${groupLines(o.order_items).map((l) => html`<tr>
        <td>${l.item_name}${l.note ? html`<div class="note">✎ ${l.note}</div>` : ''}</td>
        <td class="n">${fmtNum(unitOf(l))}</td><td class="n">${l.qty}</td><td class="n">${fmtNum(unitOf(l) * Number(l.qty))}</td></tr>`)}</tbody>
    </table>
    <hr>
    <div class="line"><span>عدد القطع</span><span>${(o.order_items || []).reduce((a, l) => a + Number(l.qty), 0)}</span></div>
    ${o.discount || o.service || o.tax ? html`<div class="line"><span>المجموع</span><span>${money(o.subtotal)}</span></div>` : ''}
    ${o.discount ? html`<div class="line"><span>الخصم</span><span>− ${money(o.discount)}</span></div>` : ''}
    ${o.service ? html`<div class="line"><span>الخدمة</span><span>${money(o.service)}</span></div>` : ''}
    ${o.tax ? html`<div class="line"><span>الضريبة</span><span>${money(o.tax)}</span></div>` : ''}
    <div class="line total"><span>إجمالي الفاتورة</span><span>${money(o.total)}</span></div>
    ${o.payment_method ? html`
      <div class="line"><span>الدفع</span><span>${METHOD[o.payment_method]}</span></div>
      ${o.payment_method === 'cash' ? html`
        <div class="line"><span>المستلم</span><span>${money(o.amount_received)}</span></div>
        <div class="line"><span>الباقي</span><span>${money(o.change_due)}</span></div>` : ''}`
    : html`<div class="line"><span>الحالة</span><span>غير مدفوع</span></div>`}
    <div class="end">شكراً لزيارتكم ديلي دوز!</div>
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

/**
 * ورقة المطبخ: بتنطبع (إذا print)، وبيتسجّل إنها انطبعت. طلب الطاولة بعدها بينضم
 * لطلب الطاولة المفتوح، فبيصير الحساب بفاتورة وحدة. بيرجّع { order_id, merged } أو null.
 */
export async function printKitchen(order, ctx, { print = true } = {}) {
  if (print) printThermal(kitchenTpl(order));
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
}
