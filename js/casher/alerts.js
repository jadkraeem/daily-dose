// صفحة «الإخطارات»: كل التنبيهات التلقائية بمكان واحد (نداءات، طلبات جديدة، ورقة مطبخ، مخزون، طلبات حذف وتعديل)
// برّا هالصفحة ما في غير صوت ورقم على التبويب.
import { html, setHTML, money, fmtTime, withBusy } from '../common.js?v=192';
import { emptyTpl } from './util.js?v=192';
import { EXPENSE_CATS } from './expenses.js?v=192';

const GROUPS = [
  ['approve', '✅ بدها موافقة', ['cancel', 'edit', 'expense']],
  ['now', '🛎️ هلق', ['call', 'order', 'ticket']],
  ['stock', '📦 المخزون', ['stock']],
];

export function mount(el, ctx) {
  const actions = (n) => {
    switch (n.kind) {
      case 'call': return html`<button class="btn btn-sm btn-gold" data-act="call" type="button">✓ تم</button>`;
      case 'order': return html`<button class="btn btn-sm" data-act="go" data-go="orders" type="button">فتح الطلبات</button>
        <button class="btn btn-sm btn-gold" data-act="seen" type="button">✓ شفته</button>`;
      case 'ticket': return html`<button class="btn btn-sm btn-gold" data-act="ticket" type="button">🎫 اطبع للمطبخ</button>`;
      case 'stock': return n.key.startsWith('i') && ctx.can('inventory')
        ? html`<button class="btn btn-sm" data-act="go" data-go="costing" type="button">المواد الخام</button>`
        : html`<button class="btn btn-sm" data-act="go" data-go="inventory" type="button">المخزون</button>`;
      case 'cancel': return ctx.can('orders') ? html`<button class="btn btn-sm btn-danger" data-act="cancel-yes" type="button">موافقة على الحذف</button>
        <button class="btn btn-sm" data-act="cancel-no" type="button">رفض</button>` : '';
      case 'edit': return ctx.can('orders') ? html`<button class="btn btn-sm btn-gold" data-act="edit-yes" type="button">موافقة على التعديل</button>
        <button class="btn btn-sm" data-act="edit-no" type="button">رفض</button>` : '';
      case 'expense': return ctx.can('expenses') ? html`<button class="btn btn-sm btn-gold" data-act="expense-yes" type="button">موافقة</button>
        <button class="btn btn-sm" data-act="expense-no" type="button">رفض</button>` : '';
      default: return '';
    }
  };
  const expenseDiff = (r) => {
    if (r.changes.void) return html`<div class="notice-detail"><p>إلغاء المصروف كامل: <b class="num">${money(r.before.amount)}</b> · ${EXPENSE_CATS[r.before.category]}${r.before.description ? ` · ${r.before.description}` : ''}</p></div>`;
    const a = r.before, b = r.changes;
    return html`<div class="notice-detail">
      <p class="num">المبلغ: ${money(a.amount)}${b.amount !== a.amount ? html` ← <b>${money(b.amount)}</b>` : ''}</p>
      <p>النوع: ${EXPENSE_CATS[a.category]}${b.category !== a.category ? html` ← <b>${EXPENSE_CATS[b.category]}</b>` : ''}</p>
      ${(a.description ?? '') !== (b.description ?? '') ? html`<p>الوصف: ${a.description || '—'} ← <b>${b.description || '—'}</b></p>` : a.description ? html`<p>الوصف: ${a.description}</p>` : ''}
      ${a.from_drawer !== b.from_drawer ? html`<p>من الصندوق: ${a.from_drawer ? 'نعم' : 'لا'} ← <b>${b.from_drawer ? 'نعم' : 'لا'}</b></p>` : ''}</div>`;
  };
  const detail = (n) => {
    if (n.kind === 'edit') {
      const r = n.req;
      return html`<div class="notice-detail">${r.summary ? html`<p>${r.summary}</p>` : ''}
        <p class="num">الإجمالي: ${money(r.old_total)} ← <b>${money(r.new_total)}</b>${r.new_total !== r.old_total ? ` (${r.new_total > r.old_total ? '+' : '−'}${money(Math.abs(r.new_total - r.old_total))})` : ''}</p></div>`;
    }
    if (n.kind === 'expense') return expenseDiff(n.req);
    if (n.kind === 'cancel') return html`<div class="notice-detail"><p class="num">قيمة الطلب: ${money(n.req.total)}</p></div>`;
    return '';
  };

  function paint(list) {
    setHTML(el, html`<div class="page-head"><h2>🔔 الإخطارات <span class="muted num">(${list.length})</span></h2></div>
      ${list.length ? GROUPS.map(([key, title, kinds]) => {
        const part = list.filter((n) => kinds.includes(n.kind));
        return part.length ? html`<section class="notice-group" data-group="${key}"><h3>${title} <span class="muted num">(${part.length})</span></h3>
          <div class="notice-list">${part.map((n) => html`<article class="card notice ${n.kind}" data-key="${n.key}">
            <div class="notice-head"><b>${n.title}</b>${n.at ? html`<small class="muted num">${fmtTime(n.at)}</small>` : ''}</div>
            <span>${n.text}</span>${detail(n)}
            <div class="row notice-actions">${actions(n)}</div></article>`)}</div></section>` : '';
      }) : emptyTpl('ما في إخطارات هلق', 'أي نداء أو طلب أو تنبيه مخزون أو طلب موافقة بيطلع هون لحاله.')}`);
  }

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const n = ctx.notices.find((x) => x.key === b.closest('[data-key]').dataset.key);
    if (!n) return;
    await withBusy(b, () => ctx.noticeAction(b.dataset.act, { ...n, go: b.dataset.go }));
  });
  ctx.noticeListeners.add(paint);
  paint(ctx.notices);
  return () => ctx.noticeListeners.delete(paint);
}
