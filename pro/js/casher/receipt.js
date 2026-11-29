// قوالب الطباعة: فاتورة الزبون وورقة المطبخ
import { sb, html, money, fmtDateTime, toast, errMsg } from '../common.js';
import { orderPlace } from '../orders-feed.js';
import { printThermal } from './thermal.js';

const METHOD = { cash: 'كاش', card: 'بطاقة' };

export function receiptTpl(o, settings) {
  return html`<div class="receipt">
    <h1>${settings?.cafe_name || 'Daily Dose'} ☕</h1>
    ${settings?.address ? html`<div class="center small">${settings.address}</div>` : ''}
    ${settings?.phone ? html`<div class="center small">${settings.phone}</div>` : ''}
    <div class="big">${orderPlace(o)}</div>
    <div class="center small">فاتورة #${o.id} · ${fmtDateTime(o.created_at)}</div>
    <hr>
    ${(o.order_items || []).map((l) => html`<div class="item"><div class="line"><span><b>${l.qty}×</b> ${l.item_name}</span><span>${money(l.line_total)}</span></div>
      ${l.note ? html`<div class="note">✎ ${l.note}</div>` : ''}</div>`)}
    <hr>
    ${o.discount || o.service || o.tax ? html`<div class="line"><span>المجموع</span><span>${money(o.subtotal)}</span></div>` : ''}
    ${o.discount ? html`<div class="line"><span>الخصم</span><span>− ${money(o.discount)}</span></div>` : ''}
    ${o.service ? html`<div class="line"><span>الخدمة</span><span>${money(o.service)}</span></div>` : ''}
    ${o.tax ? html`<div class="line"><span>الضريبة</span><span>${money(o.tax)}</span></div>` : ''}
    <div class="line total"><span>الإجمالي</span><span>${money(o.total)}</span></div>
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
    <div class="center small">طلب #${o.id} · ${fmtDateTime(o.created_at)}</div>
    <hr>
    ${(o.order_items || []).map((l) => html`<div class="item">${l.qty}× ${l.item_name}
      ${l.note ? html`<div class="note">✎ ${l.note}</div>` : ''}</div>`)}
    <div class="end">ورقة المطبخ</div>
  </div>`;
}

/** طباعة فاتورة الزبون: بتنسجّل على الطلب، وبعدها الكاشير ما عاد يقدر يحذفه */
export async function printInvoice(order, ctx) {
  const { error } = await sb.rpc('mark_printed', { p_order_id: order.id });
  if (error) { toast(errMsg(error), 'error'); return; }
  ctx.feed?.patch(order.id, { printed_at: new Date().toISOString() });
  printThermal(receiptTpl(order, ctx.settings));
}
