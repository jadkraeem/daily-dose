// =========================================================
// Daily Dose — تطبيق الكرسون: نداءات الطاولات وإشعارات الموبايل
// =========================================================
import {
  sb, html, setHTML, $, staffGate, signOut, fmtTime, minutesSince, errMsg, toast, withBusy,
  soundButton, beep, themeButtonTpl, sectionOff, renderSectionOff, opens, screensTpl,
} from './common.js?v=192';
import { DB_SCHEMA, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js?v=192';
import { pinPad } from './pin-pad.js?v=192';
import { dutyBar } from './door.js?v=192';

const CALL = { waiter: '🙋 بدها الكرسون', charcoal: '🔥 بدها تغيير فحم', bill: '🧾 بدها الفاتورة' };
const LIFE_MS = 5 * 60000;   // النداء بينمسح لحاله بعد خمس دقايق
const root = $('#app');
let calls = [];
let mine = null;   // أنواع النداءات اللي بتخص هالحساب
const seen = new Set();
let showCalls = true;      // نداءات الطاولات مفتوحة لهذا الحساب
let parts = null;          // طلبات أقسامه (مثل الأراكيل)، أو null إذا لا يصله أي قسم (dd_0059)
const seenParts = new Set();

const partPlace = (l) => (l.order_type === 'takeaway' ? `سفري${l.customer_name ? ` · ${l.customer_name}` : ''}` : `طاولة ${l.table_number}`);
async function loadParts() {
  if (!parts) return;
  const { data, error } = await sb.rpc('my_part_lines');
  if (error || !Array.isArray(data)) return;
  const key = (l) => `${l.id}|${l.at}`;   // زيادة الكمية تعيد التنبيه
  parts = data;
  if (data.some((l) => !seenParts.has(key(l)))) { beep(3); if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([200, 100, 200]); }
  data.forEach((l) => seenParts.add(key(l)));
  renderParts();
}
function renderParts() {
  const box = $('#parts');
  if (!box || !parts) return;
  const orders = new Map();
  parts.forEach((l) => orders.set(l.order_id, [...(orders.get(l.order_id) || []), l]));
  setHTML(box, html`<h2 class="w-title">طلبات للتحضير ${parts.length ? html`<span class="badge num">${orders.size}</span>` : ''}</h2>
    ${orders.size ? [...orders].map(([id, ls]) => html`<article class="w-call w-part ${ls.some((l) => l.seen === false) ? '' : 'is-taken'}">
      <div><b>${partPlace(ls[0])}</b>
        ${ls.map((l) => html`<span class="w-line"><i class="num">${l.qty}×</i> ${l.name}${l.note ? html`<em>${l.note}</em>` : ''}</span>`)}
        <small class="num">#${id} · ${fmtTime(ls[0].at)} · منذ ${Math.max(0, Math.floor(minutesSince(ls[0].at)))} د</small></div>
      ${ls.some((l) => l.seen === false) ? html`<button class="btn btn-gold" data-take="${ls.map((l) => l.id).join(',')}" type="button">استلام</button>`
        : html`<button class="btn btn-ok" data-part="${ls.map((l) => l.id).join(',')}" type="button">✓ تمّ</button>`}</article>`)
    : html`<p class="muted w-none">لا توجد طلبات الآن. يظهر هنا كل طلب جديد من أقسامك.</p>`}`);
}

async function load() {
  if (!showCalls) return;
  const { data, error } = await sb.from('service_calls').select('id, table_number, kind, created_at')
    .is('done_at', null).gte('created_at', new Date(Date.now() - LIFE_MS).toISOString()).order('id');
  if (error) return;
  calls = mine ? data.filter((c) => mine.includes(c.kind)) : data;
  if (calls.some((c) => !seen.has(c.id))) { beep(3); if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([200, 100, 200]); }
  calls.forEach((c) => seen.add(c.id));
  render();
}

function render() {
  const box = $('#list');
  if (!box || !showCalls) return;
  const live = calls.filter((c) => Date.now() - Date.parse(c.created_at) < LIFE_MS);
  setHTML(box, live.length ? html`${live.map((c) => html`<article class="w-call">
      <div><b>طاولة ${c.table_number}</b><span>${CALL[c.kind]}</span>
        <small class="num">${fmtTime(c.created_at)} · من ${Math.max(0, Math.floor(minutesSince(c.created_at)))} د</small></div>
      <button class="btn btn-gold" data-done="${c.id}" type="button">✓ تمّ</button></article>`)}`
    : html`<div class="state"><h3>ما في نداءات هلق</h3><p>لما حدا يطلب من طاولته بيوصلك هون.</p></div>`);
}

// ---------- إشعارات تطبيق أندرويد (اتصال دائم من التطبيق نفسه، دون Google) ----------
const LIVE = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.LivePush : null;
const LIVE_KEY = 'dd-live';
function liveSecret() {
  let s = localStorage.getItem(LIVE_KEY);
  if (!s || !/^[A-Za-z0-9_-]{40,64}$/.test(s)) {
    const b = crypto.getRandomValues(new Uint8Array(32));
    s = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    localStorage.setItem(LIVE_KEY, s);
  }
  return s;
}
// جهاز صاحب المحل للتقرير اليومي فقط: لا تُفعَّل عليه النداءات إلا بضغطه زر التفعيل
const REPORT = 'dd-report';
const reportOnly = () => localStorage.getItem(REPORT) === 'only';
const callsOn = () => { if (reportOnly()) localStorage.setItem(REPORT, 'also'); };
async function liveStart() {
  const secret = liveSecret();
  const saved = await sb.rpc('save_push_live', { p_secret: secret });
  if (saved.error) throw new Error(errMsg(saved.error));
  callsOn();
  await LIVE.start({ url: SUPABASE_URL, key: SUPABASE_PUBLISHABLE_KEY, secret });
}
async function paintLive() {
  const box = $('#push');
  if (!box) return;
  const st = await LIVE.status();
  if (st.granted && st.running && !reportOnly()) {
    setHTML(box, st.exempt ? html`<p class="w-on">الإشعارات تعمل: تصلك فوراً حتى والتطبيق مغلق.</p>`
      : html`<div class="card w-enable"><p>الإشعارات تعمل. لتصل دون تأخير، اسمح للتطبيق بالعمل دون توفير البطارية.</p>
        <button class="btn btn-gold" data-battery type="button">السماح</button></div>`);
    return;
  }
  setHTML(box, html`<div class="card w-enable"><p>فعّل الإشعارات مرة واحدة على هذا الجوال.</p>
    <button class="btn btn-gold" data-enable type="button">تفعيل الإشعارات</button></div>`);
}

// ---------- الإشعارات ----------
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const toBytes = (b64) => {
  const raw = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

async function subscribe() {
  const { data, error } = await sb.functions.invoke('notify-waiters', { body: { action: 'key' } });
  if (error || !data) throw new Error('تعذّر الاتصال بخدمة الإشعارات.');
  if (!data.publicKey) throw new Error('هاي نسخة تجريبية: الإشعارات بتشتغل بعد ربط القاعدة الحقيقية.');
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription()
    || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(data.publicKey) });
  const j = sub.toJSON();
  const saved = await sb.rpc('save_push', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
  if (saved.error) throw new Error(errMsg(saved.error));
  callsOn();
}

async function paintPush() {
  if (LIVE) return paintLive();
  const box = $('#push');
  if (!box) return;
  let on = false;
  if (supported() && Notification.permission === 'granted' && !reportOnly()) {
    const reg = await navigator.serviceWorker.getRegistration();
    on = !!(await reg?.pushManager.getSubscription());
  }
  if (on) { setHTML(box, html`<p class="w-on">✅ الإشعارات شغّالة: بتوصلك حتى والتطبيق مسكّر.</p>`); return; }
  const help = !supported()
    ? (isIOS && !installed() ? 'على الآيفون: اضغط «مشاركة» ثم «إضافة إلى الشاشة الرئيسية»، وافتح التطبيق من الأيقونة ثم فعّل الإشعارات.' : 'هذا المتصفح ما بيدعم الإشعارات. استعمل كروم.')
    : Notification.permission === 'denied' ? 'الإشعارات ممنوعة من إعدادات الموبايل. اسمح بها لهذا التطبيق ثم ارجع.' : 'فعّلها مرة وحدة على هالموبايل.';
  setHTML(box, html`<div class="card w-enable"><p>${help}</p>
    ${supported() && Notification.permission !== 'denied' ? html`<button class="btn btn-gold" data-enable type="button">🔔 فعّل الإشعارات</button>` : ''}</div>`);
}

staffGate({
  root,
  login: (el) => pinPad(el, { title: 'دخول الصالة' }),
  allowed: ['waiter', 'shisha', 'manager', 'cashier'],
  open: opens.waiter,
  onReady: async (profile) => {
    const acc = profile.access;
    const off = acc ? acc.off.includes('calls') : await sectionOff(profile, 'calls');
    showCalls = !off && (['waiter', 'shisha', 'manager', 'cashier'].includes(profile.role) || !!acc?.tabs.includes('calls'));
    parts = acc?.cats.length ? [] : null;
    if (!showCalls && !parts) { renderSectionOff(root, profile, 'waiter'); return; }
    setHTML(root, html`
      <header class="topbar"><div class="topbar-in">
        <span class="brand">Daily Dose<small>CAFE & MORE</small></span>
        <span class="spacer"></span>${themeButtonTpl()}
        <button class="btn btn-sm" id="sound-btn" type="button">🔔</button>
        <button class="btn btn-sm btn-ghost" id="logout" type="button">خروج</button>
      </div></header>
      <main class="w-main">${dutyBar(profile)}<p class="muted w-me">${profile.full_name} · <span id="mine"></span></p>${acc && screensTpl(profile, 'waiter').length ? html`<nav class="w-screens">${screensTpl(profile, 'waiter', 'btn')}</nav>` : ''}
        <div id="push"></div><section id="parts" aria-live="assertive"></section><div id="list" role="alert"></div></main>`);
    renderParts();
    $('#logout').onclick = async () => {
      // موبايل خرج منه صاحبه ما بيضل يستقبل إشعارات
      if (LIVE) {
        try { await sb.rpc('remove_push', { p_endpoint: 'rt:' + liveSecret() }); await LIVE.stop(); } catch { /* تجاهل */ }
        localStorage.removeItem(LIVE_KEY);
      }
      try {
        const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
        if (sub) { await sb.rpc('remove_push', { p_endpoint: sub.endpoint }); await sub.unsubscribe(); }
      } catch { /* تجاهل */ }
      localStorage.removeItem(REPORT);
      signOut();
    };
    soundButton($('#sound-btn'));
    root.addEventListener('click', async (e) => {
      const bat = e.target.closest('[data-battery]');
      if (bat && LIVE) { await LIVE.batteryExempt(); setTimeout(paintPush, 1500); return; }
      const en = e.target.closest('[data-enable]');
      if (en && LIVE) {
        return withBusy(en, async () => {
          try {
            if (!(await LIVE.requestPermission()).granted) { toast('اسمح بالإشعارات من إعدادات الجوال لهذا التطبيق.', 'error', 7000); return; }
            await liveStart(); await LIVE.batteryExempt(); toast('تفعّلت الإشعارات', 'success');
          } catch (err) { toast(err.message || 'تعذّر تفعيل الإشعارات.', 'error', 7000); }
          paintPush();
        });
      }
      if (en) {
        return withBusy(en, async () => {
          try {
            if (await Notification.requestPermission() !== 'granted') { paintPush(); return; }
            await subscribe(); toast('تفعّلت الإشعارات', 'success');
          } catch (err) { toast(err.message || 'تعذّر تفعيل الإشعارات.', 'error', 7000); }
          paintPush();
        });
      }
      const take = e.target.closest('[data-take]');
      if (take) {
        return withBusy(take, async () => {
          const { error } = await sb.rpc('part_lines_seen', { p_ids: take.dataset.take.split(',').map(Number) });
          if (error) toast(errMsg(error), 'error');
          await loadParts();
        });
      }
      const part = e.target.closest('[data-part]');
      if (part) {
        return withBusy(part, async () => {
          const { error } = await sb.rpc('part_lines_done', { p_ids: part.dataset.part.split(',').map(Number) });
          if (error) toast(errMsg(error), 'error');
          await loadParts();
        });
      }
      const done = e.target.closest('[data-done]');
      if (done) {
        return withBusy(done, async () => {
          const { error } = await sb.rpc('resolve_call', { p_id: Number(done.dataset.done) });
          if (error) toast(errMsg(error), 'error');
          await load();
        });
      }
      return undefined;
    });
    sb.channel('waiter-calls').on('postgres_changes', { event: '*', schema: DB_SCHEMA, table: 'service_calls' }, load).subscribe();
    if (parts) sb.channel('part-lines').on('broadcast', { event: 'changed' }, loadParts).subscribe();
    setInterval(() => { load(); loadParts(); }, 15000);
    setInterval(() => { render(); renderParts(); }, 5000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); loadParts(); paintPush(); } });
    if (showCalls) sb.rpc('my_call_kinds').then(({ data }) => {
      const el = $('#mine');
      if (!el || !data) return;
      mine = data;
      el.textContent = data.length ? `بتوصلك: ${data.map((k) => ({ waiter: 'نداء الكرسون', charcoal: 'طلب الفحم', bill: 'طلب الفاتورة' })[k]).join(' و')}` : 'ما بتوصلك نداءات: اطلب من صاحب المحل يحدد وظيفتك';
      load();
    });
    load();
    loadParts();
    paintPush();
    // الاشتراك السابق بيتجدّد على السيرفر (إذا تبدّل الحساب على نفس الموبايل)
    if (reportOnly()) return;
    if (LIVE) LIVE.status().then((st) => st.granted && st.running && liveStart()).then(paintPush).catch(() => {});
    else if (supported() && Notification.permission === 'granted') subscribe().then(paintPush).catch(() => {});
  },
});
