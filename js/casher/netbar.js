// شريط حالة الاتصال فوق لوحة الكاشير، وقائمة الطلبات الناطرة الرفع
import { html, setHTML, openModal, money, fmtTime } from '../common.js?v=135';
import { orderPlace } from '../orders-feed.js?v=135';
import { onOfflineChange, syncState, syncNow, recall, quoteLocal } from '../offline.js?v=135';
import { kitchenTpl } from './receipt.js?v=135';
import { printThermal } from './thermal.js?v=135';

const place = (e) => orderPlace({ order_type: e.type, table_number: e.table });

export function mountNetBar(bar, ctx) {
  function paint() {
    const s = syncState();
    const n = s.queue.length;
    const failed = s.queue.filter((e) => e.error).length;
    bar.classList.toggle('hidden', !s.offline && !n);
    bar.classList.toggle('off', s.offline || failed > 0);
    const text = s.offline ? `🔴 بدون نت — الطلبات بتنحفظ على هالجهاز وبترتفع لحالها${n ? ` · ناطرة: ${n}` : ''}`
      : s.needsUpdate ? `🟡 ${n} طلب ناطر: القاعدة بدها ملف التحديث`
        : s.syncing ? `🟡 عم نرفع الطلبات… (${n})`
          : failed ? `🔴 ${failed} طلب ما ارتفع، شوف السبب`
            : `🟡 ${n} طلب ناطر الرفع`;
    setHTML(bar, html`<span>${text}</span><span class="row">
      ${n ? html`<button class="btn btn-sm" data-list type="button">الطلبات الناطرة</button>` : ''}
      ${n && !s.offline ? html`<button class="btn btn-sm btn-gold" data-sync type="button">ارفع هلق</button>` : ''}</span>`);
  }

  // ارتفاع الشريط بينطرح من ارتفاع لوحة الطلب حتى تضل أزرارها ظاهرة
  const measure = () => document.documentElement.style.setProperty('--net-h', `${bar.offsetHeight}px`);
  new ResizeObserver(measure).observe(bar);

  function reprint(e) {
    const saved = recall('pos');
    if (!saved) return;
    const q = quoteLocal({ items: saved.items, offers: saved.offers, settings: ctx.settings }, e.items.filter((l) => saved.items.some((i) => i.id === l.item_id)));
    printThermal(kitchenTpl({ id: e.no, order_type: e.type, table_number: e.table, created_at: e.at, order_items: q.lines }));
  }

  function list() {
    const q = syncState().queue;
    const m = openModal('طلبات ناطرة الرفع', html`
      <p class="muted" style="margin-bottom:6px">محفوظة على هالجهاز. لا تمسح بيانات المتصفح قبل ما ترتفع.</p>
      ${q.map((e) => html`<div class="pending-order">
        <div class="row" style="justify-content:space-between"><b>${e.no} · ${place(e)}</b><span class="num">${fmtTime(e.at)} · ${money(e.total)}</span></div>
        <div style="font-size:13px">${e.names.join('، ')}</div>
        ${e.error ? html`<p class="form-error">${e.error}</p>` : ''}
        <button class="btn btn-sm" data-print="${e.ref}" type="button">🎫 طباعة ورقة المطبخ</button></div>`)}
      ${q.some((e) => e.error) ? html`<button class="btn btn-gold" data-retry-sync type="button" style="margin-top:10px">أعد المحاولة</button>` : ''}`);
    m.body.addEventListener('click', (ev) => {
      const p = ev.target.closest('[data-print]');
      if (p) reprint(q.find((e) => e.ref === p.dataset.print));
      if (ev.target.closest('[data-retry-sync]')) { m.close(); syncNow({ retryFailed: true }); }
    });
  }

  bar.addEventListener('click', (e) => {
    if (e.target.closest('[data-list]')) list();
    if (e.target.closest('[data-sync]')) syncNow({ retryFailed: true });
  });
  onOfflineChange(paint);
}
