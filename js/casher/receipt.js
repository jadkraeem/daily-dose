// قوالب الطباعة: فاتورة الزبون وورقة المطبخ
import { sb, html, money, fmtNum, fmtDateTime, fmtTime, toast, errMsg } from '../common.js?v=188';
import { orderPlace } from '../orders-feed.js?v=188';
import { printThermal } from './thermal.js?v=188';
import { logPrint } from './printlog.js?v=188';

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

/** سعر الواحدة قبل الخصم */
const unitOf = (l) => (l.unit_price != null ? Number(l.unit_price) : Math.round(Number(l.line_total || 0) / Math.max(1, Number(l.qty))));

/**
 * أسطر الفاتورة مع السعر قبل الخصم (was) وبعده (unit): خصم العرض على الصنف وخصم الفاتورة معاً.
 * خصم الفاتورة يُوزَّع على الأسطر بحيث يساوي مجموعها المبلغ المطلوب تماماً رغم التقريب.
 */
export function pricedLines(o) {
  const pay = Number(o.pay_discount) || 0, factor = pay > 0 ? Number(o.total) / (Number(o.total) + pay) : 1;
  let exact = 0, given = 0;
  return groupLines(o.order_items).map((l) => {
    const was = unitOf(l), qty = Number(l.qty);
    exact += (was - Number(l.unit_discount || 0)) * qty * factor;
    const sum = Math.round(exact) - given; given += sum;
    return { ...l, was, unit: Math.round(sum / Math.max(1, qty)), sum };
  });
}
/** نسبة الخصم بجانب المبلغ المحسوم، برقم عشري واحد عند الحاجة */
const pctOf = (cut, base) => `${Math.round((Number(cut) / Math.max(1, Number(base))) * 1000) / 10}%`;
const wasTpl = (was, now) => (was > now ? html`<del>${fmtNum(was)}</del>` : '');

// شكل الفاتورة (من «إعدادات الطباعة»، محفوظ بإعدادات المحل)
export const RECEIPT_STYLES = { classic: 'الكلاسيكي', lines: 'خطوط عريضة', boxed: 'إطارات', simple: 'بسيط' };
/** السعر بعد الخصم: تحت السعر الأصلي المشطوب، أو في عمود مستقل */
export const RECEIPT_DISC = { same: 'في العمود نفسه (الأصلي مشطوب)', col: 'في عمود ثالث «بعد الخصم»' };
export const RECEIPT_DEFAULT = {
  style: 'classic', title: '', titleSize: 'normal', header: '', footer: 'شكراً لزيارتكم ديلي دوز!', footer2: '',
  cup: true, address: true, phone: true, price: true, count: true, totalDark: false, disc: 'same',
};
export function receiptDesign(raw) {
  const d = { ...RECEIPT_DEFAULT };
  Object.keys(d).forEach((k) => { if (typeof raw?.[k] === typeof d[k]) d[k] = raw[k]; });
  if (!RECEIPT_STYLES[d.style]) d.style = 'classic';
  if (!RECEIPT_DISC[d.disc]) d.disc = 'same';
  if (d.titleSize !== 'big') d.titleSize = 'normal';
  return d;
}
/** نص بأكتر من سطر */
const linesTpl = (text, cls) => String(text || '').split('\n').map((t) => t.trim()).filter(Boolean).map((t) => html`<div class="${cls}">${t}</div>`);

export function receiptTpl(o, settings) {
  const d = receiptDesign(settings?.receipt);
  const lines = pricedLines(o);
  const col = d.price && d.disc === 'col' && lines.some((l) => l.was > l.unit);   // عمود «بعد الخصم» عند وجود خصم فقط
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
      <thead><tr><th>الصنف</th>${d.price ? html`<th>السعر</th>` : ''}${col ? html`<th>بعد الخصم</th>` : ''}<th>العدد</th><th>الإجمالي</th></tr></thead>
      <tbody>${lines.map((l) => html`<tr>
        <td>${l.item_name}${l.note ? html`<div class="note">✎ ${l.note}</div>` : ''}</td>
        ${d.price ? html`<td class="n">${col ? fmtNum(l.was) : html`${wasTpl(l.was, l.unit)}${fmtNum(l.unit)}`}</td>` : ''}${col ? html`<td class="n">${fmtNum(l.unit)}</td>` : ''}<td class="n">${l.qty}</td><td class="n">${d.price ? '' : wasTpl(l.was * Number(l.qty), l.sum)}${fmtNum(l.sum)}</td></tr>`)}</tbody>
    </table>
    <hr>
    ${d.count ? html`<div class="line"><span>عدد القطع</span><span>${(o.order_items || []).reduce((a, l) => a + Number(l.qty), 0)}</span></div>` : ''}
    ${o.discount || o.service || o.tax ? html`<div class="line"><span>${o.discount ? 'المجموع قبل الخصم' : 'المجموع'}</span><span>${money(o.subtotal)}</span></div>` : ''}
    ${o.discount ? html`<div class="line"><span>الخصم</span><span>(${pctOf(o.discount, o.subtotal)}) − ${money(o.discount)}</span></div>` : ''}
    ${o.service ? html`<div class="line"><span>الخدمة</span><span>${money(o.service)}</span></div>` : ''}
    ${o.tax ? html`<div class="line"><span>الضريبة</span><span>${money(o.tax)}</span></div>` : ''}
    ${Number(o.pay_discount) > 0 ? html`<div class="line"><span>قبل خصم الفاتورة</span><span>${money(Number(o.total) + Number(o.pay_discount))}</span></div>
      <div class="line"><span>خصم الفاتورة</span><span>(${o.pay_discount_pct}%) − ${money(o.pay_discount)}</span></div>` : ''}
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
