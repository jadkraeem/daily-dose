// نافذة التحصيل (مشتركة: الطلبات، نقطة البيع، الرئيسية)
import { sb, html, setHTML, $, $$, money, fmtNum, errMsg, toast, withBusy, openModal } from '../common.js?v=191';
import { orderPlace } from '../orders-feed.js?v=191';
import { roundUp, loadRoundStep } from '../price-round.js?v=191';
import { printInvoice, printInvoiceOffline } from './receipt.js?v=191';
import { isOffline, isNetworkError, markDown, enqueuePay, isPaidLocally } from '../offline.js?v=191';

/** فئات تقريب سريعة للمبلغ المستلم */
function quickAmounts(total) {
  const steps = [100, 500, 1000, 5000];   // أسعار ديلي دوز
  const set = new Set([total]);
  steps.forEach((s) => set.add(Math.ceil(total / s) * s));
  return [...set].filter((v) => v >= total).sort((a, b) => a - b).slice(0, 5);
}

const quickTpl = (total) => quickAmounts(total).map((v) => html`<button class="btn btn-sm" type="button" data-amt="${v}">${fmtNum(v)}</button>`);

/**
 * يفتح نافذة التحصيل. يعيد Promise بنتيجة الدفع أو null عند الإلغاء.
 * order: كائن الطلب (id, total, ...)
 */
export function openPayment(order, ctx) {
  return new Promise((resolve) => {
    let method = 'cash';
    let done = false;
    // خصم نسبة على الفاتورة (اختياري، مع السبب). لا يُطبَّق شيء وحده
    // إن أُضيف خصم من «تعديل الطلب» يظهر هنا جاهزاً، والمبلغ الأساسي قبل الخصم
    const had = Number(order.pay_discount_pct) > 0;
    const disc = { on: had, pct: had ? Number(order.pay_discount_pct) : 0, reason: had ? order.pay_discount_reason || '' : '' };
    const base = Number(order.total) + (had ? Number(order.pay_discount || 0) : 0);
    // الإجمالي بعد الخصم مقرَّب للأعلى بخطوة المحل (نفس الخادم: dd_0049)
    const cut = () => (disc.on && disc.pct > 0 ? base - Math.min(base, roundUp(base - Math.round((base * disc.pct) / 100))) : 0);
    loadRoundStep(sb);
    const net = () => base - cut();
    const m = openModal(`تحصيل — طلب #${order.id}`, html`
      <p class="muted" style="text-align:center">${orderPlace(order)}</p>
      <div class="pay-total num" data-total>${money(order.total)}</div>
      <p class="pay-was muted num hidden" data-was></p>
      <div class="pay-disc">
        <button class="link-btn" type="button" data-disc-open>+ إضافة خصم على الفاتورة</button>
        <div class="pay-disc-box hidden" data-disc-box>
          <div class="pay-quick">${[5, 10, 15, 20, 25, 50].map((p) => html`<button class="btn btn-sm" type="button" data-pct="${p}">${p}%</button>`)}</div>
          <div class="row">
            <div class="field" style="flex:0 0 110px"><label for="pay-pct">النسبة %</label><input class="input num" id="pay-pct" type="number" min="1" max="90" step="1" inputmode="numeric" value="${had ? disc.pct : ''}"></div>
            <div class="field" style="flex:1"><label for="pay-reason">سبب الخصم</label><input class="input" id="pay-reason" maxlength="120" placeholder="مثلاً: زبون دائم، جائزة عجلة الحظ" value="${disc.reason}"></div>
          </div>
          <button class="link-btn" type="button" data-disc-close>إلغاء الخصم</button>
        </div>
      </div>
      ${!ctx.shift ? html`<p class="form-error" style="text-align:center">لا توجد وردية مفتوحة. افتح وردية أولاً من "الوردية والصندوق".</p>` : ''}
      <div style="text-align:center;margin-bottom:14px">
        <div class="seg" role="radiogroup" aria-label="طريقة الدفع">
          <button type="button" class="on" data-method="cash">💵 كاش</button>
          <button type="button" data-method="card">💳 بطاقة</button>
        </div>
      </div>
      <div data-cash>
        <div class="field"><label for="pay-recv">المبلغ المستلم من الزبون</label>
          <input class="input num" id="pay-recv" type="number" min="0" step="1" inputmode="numeric" value="${order.total}"></div>
        <div class="pay-quick" data-quick>${quickTpl(base)}</div>
        <div class="pay-change num" data-change>الباقي للزبون: ${money(0)}</div>
      </div>
      <p class="form-error" data-err></p>
      <div class="row">
        <button class="btn btn-gold" data-confirm type="button" style="flex:1;min-height:50px;font-size:16px" ${ctx.shift ? '' : html`disabled`}>تأكيد الدفع ✓</button>
        <button class="btn" data-close type="button">إلغاء</button>
      </div>`);

    const recv = $('#pay-recv', m.body);
    const changeBox = $('[data-change]', m.body);
    const discBox = $('[data-disc-box]', m.body), discOpen = $('[data-disc-open]', m.body);
    const pctIn = $('#pay-pct', m.body), reasonIn = $('#pay-reason', m.body);
    const paintDisc = () => {
      discBox.classList.toggle('hidden', !disc.on); discOpen.classList.toggle('hidden', disc.on);
      $$('[data-pct]', m.body).forEach((b) => b.classList.toggle('on', Number(b.dataset.pct) === disc.pct));
      $('[data-total]', m.body).textContent = money(net());
      const was = $('[data-was]', m.body);
      was.classList.toggle('hidden', !cut());
      was.textContent = cut() ? `قبل الخصم ${money(base)} · خصم ${disc.pct}%: − ${money(cut())}` : '';
      setHTML($('[data-quick]', m.body), quickTpl(net()));
      recv.value = net(); updateChange();
    };
    pctIn.addEventListener('input', () => { disc.pct = Math.min(90, Math.max(0, Math.trunc(Number(pctIn.value) || 0))); paintDisc(); });
    reasonIn.addEventListener('input', () => { disc.reason = reasonIn.value; });
    const updateChange = () => {
      const c = Number(recv.value || 0) - net();
      changeBox.textContent = c >= 0 ? `الباقي للزبون: ${money(c)}` : `ناقص: ${money(-c)}`;
      changeBox.classList.toggle('bad', c < 0);
    };
    if (had) paintDisc(); else updateChange();
    recv.addEventListener('input', updateChange);
    recv.select();

    m.body.addEventListener('click', async (e) => {
      const mb = e.target.closest('[data-method]');
      if (mb) {
        method = mb.dataset.method;
        $$('[data-method]', m.body).forEach((b) => b.classList.toggle('on', b === mb));
        $('[data-cash]', m.body).classList.toggle('hidden', method !== 'cash');
        return;
      }
      if (e.target.closest('[data-disc-open]')) { disc.on = true; paintDisc(); pctIn.focus(); return; }
      if (e.target.closest('[data-disc-close]')) { disc.on = false; disc.pct = 0; pctIn.value = ''; paintDisc(); return; }
      const pb = e.target.closest('[data-pct]');
      if (pb) { disc.pct = Number(pb.dataset.pct); pctIn.value = disc.pct; paintDisc(); return; }
      const amt = e.target.closest('[data-amt]');
      if (amt) { recv.value = amt.dataset.amt; updateChange(); return; }
      const ok = e.target.closest('[data-confirm]');
      if (!ok) return;
      const err = $('[data-err]', m.body);
      err.textContent = '';
      const received = method === 'cash' ? Number(recv.value || 0) : null;
      const withDisc = disc.on && disc.pct > 0;
      if (withDisc && disc.reason.trim().length < 3) { err.textContent = 'اكتب سبب الخصم.'; reasonIn.focus(); return; }
      // الخصم المحفوظ من «تعديل الطلب» بلا تغيير محسوب في الإجمالي أصلاً، فيمكن التحصيل بلا إنترنت
      const same = had && withDisc && disc.pct === Number(order.pay_discount_pct);
      if ((withDisc && !same) || (had && !withDisc)) {
        if (typeof order.id !== 'number' || isOffline()) { err.textContent = 'تغيير الخصم على الفاتورة يحتاج إلى الإنترنت.'; return; }
      }
      if (method === 'cash' && (!Number.isInteger(received) || received < net())) {
        err.textContent = 'المبلغ المستلم أقل من الإجمالي.'; return;
      }
      await withBusy(ok, async () => {
        const local = typeof order.id !== 'number';   // طلب محفوظ على الجهاز ولسا ما ارتفع
        if (isPaidLocally(local ? order.ref : order.id)) { err.textContent = 'هالطلب محصّل على هالجهاز وناطر يرتفع.'; return; }
        let data = null, error = null;
        if (!local && !isOffline() && had && !withDisc) {   // أُلغي خصم كان مضافاً من «تعديل الطلب»
          const off = await sb.rpc('set_order_discount', { p_order_id: order.id, p_pct: 0 });
          if (off.error) { err.textContent = errMsg(off.error); return; }
          Object.assign(order, { total: base, pay_discount: 0, pay_discount_pct: null, pay_discount_reason: null });
        }
        if (!local && !isOffline()) {
          ({ data, error } = await sb.rpc('pay_order', withDisc
            ? { p_order_id: order.id, p_method: method, p_received: received, p_pct: disc.pct, p_reason: disc.reason.trim() }
            : { p_order_id: order.id, p_method: method, p_received: received }));
          if (error && withDisc && isNetworkError(error)) { err.textContent = 'انقطع الإنترنت: الخصم يحتاج إلى الإنترنت. جرّب مرة أخرى.'; return; }
          if (error && isNetworkError(error)) { markDown(true); error = null; data = null; }
          else if (error) { err.textContent = errMsg(error); return; }
        }
        if (!data) {   // بدون نت: الدفعة بتنحفظ على الجهاز وبترتفع لحالها
          const recv = method === 'cash' ? received : Number(order.total);
          try {
            enqueuePay({ ref: crypto.randomUUID(), order_id: local ? null : order.id, order_ref: local ? order.ref : null, no: String(order.id),
              method, received: method === 'cash' ? received : null, total: Number(order.total), at: new Date().toISOString() });
          } catch { err.textContent = 'ما قدرنا نحفظ الدفعة على هالجهاز. سجّلها على ورقة.'; return; }
          data = { order_id: order.id, total: Number(order.total), received: recv, change: recv - Number(order.total), method, offline: true };
        }
        done = true;
        if (data.discount) Object.assign(order, { total: data.total, pay_discount: data.discount, pay_discount_pct: data.pct, pay_discount_reason: disc.reason.trim() });
        if (typeof order.id === 'number') ctx.feed?.patch(order.id, { paid_at: new Date().toISOString(), payment_method: method, amount_received: data.received, change_due: data.change,
          ...(data.discount ? { total: data.total, pay_discount: data.discount, pay_discount_pct: data.pct, pay_discount_reason: disc.reason.trim() } : {}) });
        ctx.refreshShift?.();
        setHTML_done(m, order, data, ctx);
        printPaid(order, data, ctx);   // الطبعة التانية: فاتورة الزبون وقت التحصيل
        resolve(data);
      });
    });
    new MutationObserver((_, obs) => {
      if (!m.root.isConnected) { obs.disconnect(); if (!done) resolve(null); }
    }).observe(document.body, { childList: true });
  });
}

const printPaid = (order, data, ctx) => {
  const full = (typeof order.id === 'number' && ctx.feed?.get(order.id)) || order;
  const paid = { ...full, ...(data.discount ? { total: data.total, pay_discount: data.discount, pay_discount_pct: data.pct } : {}), payment_method: data.method, amount_received: data.received, change_due: data.change };
  // بدون نت: منطبع من الجهاز، وتسجيل «انطبعت» بيصير وقت ترتفع الدفعة
  if (data.offline) return printInvoiceOffline(paid, ctx);
  return printInvoice(paid, ctx);
};

function setHTML_done(m, order, data, ctx) {
  const body = m.body;
  body.innerHTML = '';
  const box = document.createElement('div');
  box.style.textAlign = 'center';
  box.innerHTML = html`
    <div style="font-size:46px">✅</div>
    <h3 style="margin:6px 0">تم الدفع</h3>
    ${data.offline ? html`<p class="badge badge-warn" style="margin-bottom:6px">💾 محفوظ على الجهاز، وبيرتفع لما يرجع النت</p>` : ''}
    <p class="muted">${data.method === 'cash' ? 'كاش' : 'بطاقة'} · ${money(data.total)}</p>
    ${data.method === 'cash' && data.change > 0 ? html`<div class="pay-change num">أعطِ الزبون الباقي: ${money(data.change)}</div>` : ''}
    <div class="row" style="justify-content:center;margin-top:12px">
      <button class="btn" data-print type="button">🖨 إعادة طباعة الفاتورة</button>
      <button class="btn btn-gold" data-close type="button">تم</button>
    </div>`.toString();
  body.appendChild(box);
  $('[data-print]', box).onclick = () => printPaid(order, data, ctx);
  toast(`تم تحصيل الطلب #${order.id}`, 'success');
}
