// التقرير اليومي إشعاراً على جوال صاحب المحل (dd_0056): بطاقة في «الإعدادات»، ومطفأ حتى يُفعَّل.
import { sb, html, setHTML, $, toast, errMsg, withBusy } from '../common.js?v=191';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '../config.js?v=191';

const LIVE = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.LivePush : null;
const LIVE_KEY = 'dd-live';      // نفس رمز شاشة الصالة: جهاز واحد برمز واحد
const FLAG = 'dd-report';        // only = الجهاز للتقرير فقط، also = تصله نداءات الطاولات أيضاً
const flag = () => { try { return localStorage.getItem(FLAG); } catch { return null; } };
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const currentSub = async () => (supported() ? (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null : null);

function liveSecret() {
  let s = localStorage.getItem(LIVE_KEY);
  if (!s || !/^[A-Za-z0-9_-]{40,64}$/.test(s)) {
    s = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    localStorage.setItem(LIVE_KEY, s);
  }
  return s;
}
const toBytes = (b64) => Uint8Array.from(atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function deviceOn() {
  if (!flag()) return false;
  if (LIVE) { const st = await LIVE.status(); return !!(st.granted && st.running); }
  return supported() && Notification.permission === 'granted' && !!(await currentSub());
}

async function register(args, had) {
  const { error } = await sb.rpc('report_device', args);
  if (error) throw new Error(errMsg(error));
  if (!flag()) localStorage.setItem(FLAG, had ? 'also' : 'only');
}

async function enableDevice() {
  if (LIVE) {
    const st = await LIVE.status(), had = !!(st.granted && st.running);
    if (!(await LIVE.requestPermission()).granted) throw new Error('اسمح بالإشعارات من إعدادات الجوال لهذا التطبيق.');
    const secret = liveSecret();
    await register({ p_secret: secret }, had);
    await LIVE.start({ url: SUPABASE_URL, key: SUPABASE_PUBLISHABLE_KEY, secret });
    if (!st.exempt) await LIVE.batteryExempt();
    return;
  }
  if (await Notification.requestPermission() !== 'granted') throw new Error('اسمح بالإشعارات لهذا الموقع ثم أعد المحاولة.');
  const { data, error } = await sb.functions.invoke('notify-waiters', { body: { action: 'key' } });
  if (error || !data?.publicKey) throw new Error('تعذّر الاتصال بخدمة الإشعارات.');
  const old = await currentSub();
  const sub = old || await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(data.publicKey) });
  const j = sub.toJSON();
  await register({ p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth }, !!old);
}

async function removeDevice() {
  if (LIVE) {
    const s = localStorage.getItem(LIVE_KEY);
    if (s) await sb.rpc('remove_push', { p_endpoint: 'rt:' + s });
    await LIVE.stop();
    localStorage.removeItem(LIVE_KEY);
    return;
  }
  const sub = await currentSub();
  if (sub) { await sb.rpc('remove_push', { p_endpoint: sub.endpoint }); await sub.unsubscribe(); }
}

// عند خروج صاحب المحل من الكاشير: لا تبقى أرقام المحل تصل إلى هذا الجهاز
export async function reportLogout() {
  if (!flag()) return;
  try { await removeDevice(); } catch { /* الخروج لا يتوقف */ }
  localStorage.removeItem(FLAG);
}

const hourLabel = (h) => `${h % 12 || 12} ${h < 12 ? 'صباحاً' : 'مساءً'}`;

export async function mountReport(box) {
  const { data, error } = await sb.rpc('report_pref');
  if (error || !box.isConnected) return;
  const on = data.hour != null;
  let here = false;
  try { here = await deviceOn(); } catch { /* يُعرض كغير مفعّل */ }
  const can = LIVE || (supported() && Notification.permission !== 'denied');
  const hint = can ? '' : supported() ? 'الإشعارات ممنوعة لهذا الموقع. اسمح بها من إعدادات المتصفح ثم أعد فتح الصفحة.'
    : isIOS && !installed() ? 'على الآيفون: اضغط «مشاركة» ثم «إضافة إلى الشاشة الرئيسية»، وافتح التطبيق من الأيقونة.' : 'هذا المتصفح لا يدعم الإشعارات. استخدم كروم أو تطبيق Daily Dose.';
  setHTML(box, html`<div class="card" style="max-width:560px;margin-top:16px">
    <h3 style="margin-bottom:6px">التقرير اليومي على الجوال</h3>
    <p class="muted" style="font-size:13px;margin-bottom:12px">إشعار كل يوم فيه المبيعات والمصاريف والصافي وعدد الطلبات وفرق الصندوق. يوم العمل من 6 صباحاً إلى 6 صباح اليوم التالي. قبل الساعة 11 صباحاً يصلك تقرير اليوم السابق.</p>
    <div class="field"><label for="rp-hour">ساعة الإرسال</label>
      <select class="input" id="rp-hour">${Array.from({ length: 24 }, (_, h) => html`<option value="${h}" ${h === (data.hour ?? 10) ? html`selected` : ''}>${hourLabel(h)}</option>`)}</select></div>
    ${on ? html`<p style="margin-bottom:12px" data-state>${here ? 'مفعّل على هذا الجهاز.' : 'مفعّل، لكن هذا الجهاز لا يستقبله.'}</p>` : ''}
    ${hint && !here ? html`<p class="muted" style="font-size:13px;margin-bottom:12px">${hint}</p>` : ''}
    <div style="display:flex;flex-wrap:wrap;gap:8px">
      ${!here && can ? html`<button class="btn btn-gold" data-rp="on" type="button">تفعيل على هذا الجهاز</button>` : ''}
      ${on ? html`${here ? html`<button class="btn" data-rp="now" type="button">أرسل التقرير الآن</button>` : ''}
        <button class="btn btn-ghost" data-rp="off" type="button">إيقاف التقرير</button>` : ''}</div></div>`);

  const hour = () => Number($('#rp-hour', box).value);
  const call = async (fn, args) => { const r = await sb.rpc(fn, args); if (r.error) throw new Error(errMsg(r.error)); return r.data; };
  const run = async (fn) => { try { await fn(); } catch (e) { toast(e.message || 'تعذّر التنفيذ.', 'error', 7000); } };
  if (on) $('#rp-hour', box).onchange = () => run(async () => { await call('report_pref', { p_on: true, p_hour: hour() }); toast('تم حفظ ساعة التقرير', 'success'); });
  box.onclick = (e) => {
    const b = e.target.closest('[data-rp]');
    if (!b) return;
    withBusy(b, () => run(async () => {
      if (b.dataset.rp === 'now') {
        const sent = await call('report_now');
        toast(sent ? 'أُرسل التقرير إلى أجهزتك' : 'لا توجد حركة في هذا اليوم، فلم يُرسل شيء.', sent ? 'success' : 'info');
        return;
      }
      if (b.dataset.rp === 'on') {
        const h = hour();
        await enableDevice();
        await call('report_pref', { p_on: true, p_hour: h });
        toast('تم تفعيل التقرير اليومي', 'success');
      } else {
        await call('report_pref', { p_on: false });
        if (flag() === 'only') await removeDevice();
        localStorage.removeItem(FLAG);
        toast('توقف التقرير اليومي', 'success');
      }
      await mountReport(box);
    }));
  };
}
