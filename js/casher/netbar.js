// شريط حالة الاتصال فوق لوحة الكاشير، وقائمة الطلبات الناطرة الرفع
import { html, setHTML, openModal, money, fmtTime, confirmDialog } from '../common.js?v=187';
import { orderPlace } from '../orders-feed.js?v=187';
import { onOfflineChange, syncState, syncNow, recall, quoteLocal, dropEntry, isOrderEntry } from '../offline.js?v=187';
import { EXPENSE_CATS } from './expenses.js?v=187';
import { openPayment } from './payment.js?v=187';
import { printTicket } from './receipt.js?v=187';

const place = (e) => orderPlace({ order_type: e.type, table_number: e.table });

export function mountNetBar(bar, ctx) {
  function paint() {
    const s = syncState();
    const n = s.queue.length;
    const pays = s.queue.filter((e) => e.kind === 'pay').length;
    const exps = s.queue.filter((e) => e.kind === 'expense').length;
    const ords = n - pays - exps;
    const failed = s.queue.filter((e) => e.error).length;
    bar.classList.toggle('hidden', !s.offline && !n);
    bar.classList.toggle('off', s.offline || failed > 0);
    const what = [ords ? `${ords} طلب` : '', pays ? `${pays} تحصيل` : '', exps ? `${exps} مصروف` : ''].filter(Boolean).join(' و');
    const text = s.offline ? `🔴 بدون إنترنت — الطلبات والتحصيل والمصاريف تُحفظ على هذا الجهاز وتُرفع وحدها${n ? ` · بانتظار الرفع: ${what}` : ''}`
      : s.needsUpdate ? `🟡 ${n} طلب ناطر: القاعدة بدها ملف التحديث`
        : s.syncing ? `🟡 عم نرفع… (${what})`
          : failed ? `🔴 ${failed} عملية ما ارتفعت، شوف السبب`
            : `🟡 ناطر الرفع: ${what}`;
    setHTML(bar, html`<span>${text}</span><span class="row">
      ${n ? html`<button class="btn btn-sm" data-list type="button">الناطر الرفع</button>` : ''}
      ${n && !s.offline ? html`<button class="btn btn-sm btn-gold" data-sync type="button">ارفع هلق</button>` : ''}</span>`);
  }

  // ارتفاع الشريط بينطرح من ارتفاع لوحة الطلب حتى تضل أزرارها ظاهرة
  const measure = () => document.documentElement.style.setProperty('--net-h', `${bar.offsetHeight}px`);
  new ResizeObserver(measure).observe(bar);

  function reprint(e) {
    const saved = recall('pos');
    if (!saved) return;
    const q = quoteLocal({ items: saved.items, offers: saved.offers, cats: saved.cats, settings: ctx.settings, type: e.type }, e.items.filter((l) => saved.items.some((i) => i.id === l.item_id)));
    printTicket({ id: e.no, order_type: e.type, table_number: e.table, created_at: e.at, order_items: q.lines });
  }

  function list() {
    const q = syncState().queue;
    const orders = q.filter(isOrderEntry);
    const pays = q.filter((e) => e.kind === 'pay');
    const exps = q.filter((e) => e.kind === 'expense');
    const paid = (e) => pays.some((p) => p.order_ref === e.ref);
    const METHOD = { cash: 'كاش', card: 'بطاقة' };
    const m = openModal('ناطر الرفع', html`
      <p class="muted" style="margin-bottom:6px">محفوظ على هالجهاز. لا تمسح بيانات المتصفح قبل ما يرتفع.</p>
      ${orders.length ? html`<h4 style="margin:8px 0 4px">🧾 طلبات</h4>` : ''}
      ${orders.map((e) => html`<div class="pending-order">
        <div class="row" style="justify-content:space-between"><b>${e.no} · ${place(e)}</b><span class="num">${fmtTime(e.at)} · ${money(e.total)}</span></div>
        <div style="font-size:13px">${e.names.join('، ')}</div>
        ${e.error ? html`<p class="form-error">${e.error}</p>` : ''}
        <div class="row" style="gap:6px;margin-top:6px">
          ${paid(e) ? html`<span class="badge badge-ok">💵 محصّل</span>` : html`<button class="btn btn-sm btn-gold" data-pay-local="${e.ref}" type="button">💵 تحصيل</button>`}
          <button class="btn btn-sm" data-print="${e.ref}" type="button">🎫 ورقة المطبخ</button>
          ${e.error ? html`<button class="btn btn-sm btn-red" data-drop="${e.ref}" type="button">شيل من القائمة</button>` : ''}</div></div>`)}
      ${pays.length ? html`<h4 style="margin:12px 0 4px">💵 تحصيل</h4>` : ''}
      ${pays.map((p) => html`<div class="pending-order">
        <div class="row" style="justify-content:space-between"><b>طلب ${p.order_id ? `#${p.order_id}` : p.no}</b><span class="num">${fmtTime(p.at)} · ${money(p.total)} · ${METHOD[p.method]}</span></div>
        ${p.error ? html`<p class="form-error">${p.error}</p><button class="btn btn-sm btn-red" data-drop="${p.ref}" type="button">شيل من القائمة</button>` : ''}</div>`)}
      ${exps.length ? html`<h4 style="margin:12px 0 4px">💸 مصاريف</h4>` : ''}
      ${exps.map((x) => html`<div class="pending-order">
        <div class="row" style="justify-content:space-between"><b>${EXPENSE_CATS[x.category] || x.category}</b><span class="num">${fmtTime(x.at)} · ${money(x.amount)}${x.from_drawer ? ' · من الصندوق' : ''}</span></div>
        ${x.description ? html`<div style="font-size:13px">${x.description}</div>` : ''}
        ${x.error ? html`<p class="form-error">${x.error}</p><button class="btn btn-sm btn-red" data-drop="${x.ref}" type="button">احذف من القائمة</button>` : ''}</div>`)}
      ${q.some((e) => e.error) ? html`<button class="btn btn-gold" data-retry-sync type="button" style="margin-top:10px">أعد المحاولة</button>` : ''}`);
    m.body.addEventListener('click', async (ev) => {
      const p = ev.target.closest('[data-print]');
      if (p) reprint(orders.find((e) => e.ref === p.dataset.print));
      const pl = ev.target.closest('[data-pay-local]');
      if (pl) {
        const e = orders.find((x) => x.ref === pl.dataset.payLocal);
        m.close();
        await openPayment({ id: e.no, ref: e.ref, order_type: e.type, table_number: e.table, created_at: e.at, total: e.total, ...localLines(e) }, ctx);
        return;
      }
      const d = ev.target.closest('[data-drop]');
      if (d) {
        if (!(await confirmDialog('أكيد بدك تشيلها؟ ما رح ترتفع للنظام، فسجّلها بإيدك إذا لازم.', { danger: true, okLabel: 'شيل' }))) return;
        dropEntry(d.dataset.drop); m.close(); list();
        return;
      }
      if (ev.target.closest('[data-retry-sync]')) { m.close(); syncNow({ retryFailed: true }); }
    });
  }

  /** أسطر الطلب المحفوظ (للفاتورة) */
  function localLines(e) {
    const saved = recall('pos');
    if (!saved) return { order_items: [] };
    const q = quoteLocal({ items: saved.items, offers: saved.offers, cats: saved.cats, settings: ctx.settings, type: e.type }, e.items.filter((l) => saved.items.some((i) => i.id === l.item_id)));
    return { order_items: q.lines, subtotal: q.subtotal, discount: q.discount, service: q.service, tax: q.tax };
  }

  bar.addEventListener('click', (e) => {
    if (e.target.closest('[data-list]')) list();
    if (e.target.closest('[data-sync]')) syncNow({ retryFailed: true });
  });
  onOfflineChange(paint);
}
