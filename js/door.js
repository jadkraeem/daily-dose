// =========================================================
// Daily Dose — باب العمال (dd_0060): فتح الحساب برمز صاحب المحل، الدخول بالرمز السري أو البصمة،
// القفل خارج الشبكة أو خارج الدوام، وبطاقة «دوامي وراتبي». القفل الحقيقي في القاعدة (cafe_private.door).
// =========================================================
import { sb, html, raw, setHTML, $, toast, errMsg, withBusy, openModal, signOut, money, beep, forceSound, renderLogin } from './common.js?v=192';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js?v=192';
import { ic } from './icons.js?v=192';
import { SALARY_LABEL, dueDate } from './pay.js?v=192';

const NATIVE = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins : null;
const LIVE = NATIVE?.LivePush ?? null;
const DOOR = NATIVE?.Door ?? null;       // البصمة وإغلاق التطبيق (في تطبيق أندرويد)
const ME = 'dd-me', BIO = 'dd-bio', OPEN = 'dd-unlocked', LIVE_KEY = 'dd-live';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* بلا تخزين */ } };
const unlocked = (id) => { try { return sessionStorage.getItem(OPEN) === id; } catch { return true; } };
const unlock = (id) => { try { sessionStorage.setItem(OPEN, id); } catch { /* بلا تخزين */ } };
const device = () => { const u = navigator.userAgent; return `${NATIVE ? 'تطبيق ' : ''}${/iPhone|iPad/.test(u) ? 'آيفون' : /Android/.test(u) ? (u.match(/Android [^;]+; ([^;)]+)/)?.[1] || 'أندرويد') : 'حاسوب'}`.slice(0, 80); };

async function door(body) {
  const { data, error } = await sb.functions.invoke('staff-door', { body });
  if (!error) return data;
  let m = null;
  try { m = (await error.context.json()).error; } catch { /* بلا رد */ }
  throw new Error(m || 'تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.');
}
async function openSession(hash) {
  const { data, error } = await sb.auth.verifyOtp({ token_hash: hash, type: 'email' });
  if (error) throw new Error('تعذّر فتح الجلسة. حاول مرة أخرى.');
  unlock(data.user.id);
  return data.user;
}

// ---------- البصمة ----------
const toBuf = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0)).buffer;
const toB64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function bioReady() {
  try {
    if (DOOR) return !!(await DOOR.available()).ok;
    return !NATIVE && !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch { return false; }
}
const bioSaved = () => read(BIO, []);
const bioErr = (e) => (/NotAllowed|cancel|Abort|إلغاء/i.test(`${e?.name} ${e?.message}`) ? 'أُلغيت البصمة.' : /[\u0600-\u06FF]/.test(e?.message || '') ? e.message : 'تعذّرت قراءة البصمة على هذا الجهاز.');

async function bioEnable(user, name) {
  const s = await door({ action: 'bio-start' });
  let out;
  if (DOOR) out = { app: await DOOR.enroll({ challenge: s.options.challenge }) };
  else {
    const o = s.options;
    const c = await navigator.credentials.create({ publicKey: { ...o, challenge: toBuf(o.challenge), user: { ...o.user, id: toBuf(o.user.id) }, excludeCredentials: [] } });
    out = { response: { id: c.id, rawId: toB64(c.rawId), type: c.type, clientExtensionResults: {}, response: { clientDataJSON: toB64(c.response.clientDataJSON), attestationObject: toB64(c.response.attestationObject), transports: c.response.getTransports?.() ?? ['internal'] } } };
  }
  const r = await door({ action: 'bio-add', id: s.id, device: device(), ...out });
  write(BIO, [{ id: r.key, user, name }, ...bioSaved().filter((x) => x.user !== user)].slice(0, 5));
}
/** يعيد رمز الجلسة بعد البصمة. user: بصمة حساب بعينه فقط */
async function bioAsk(user) {
  const saved = bioSaved().filter((x) => !user || x.user === user);
  const s = await door({ action: 'bio-login-start', ids: saved.map((x) => x.id) });
  let out;
  if (DOOR) { const key = saved[0].id; out = { app: { key, ...(await DOOR.sign({ key, challenge: s.options.challenge })) } }; } else {
    const o = s.options;
    const c = await navigator.credentials.get({ publicKey: { ...o, challenge: toBuf(o.challenge), allowCredentials: o.allowCredentials.map((x) => ({ ...x, id: toBuf(x.id) })) } });
    out = { response: { id: c.id, rawId: toB64(c.rawId), type: c.type, clientExtensionResults: {}, response: { clientDataJSON: toB64(c.response.clientDataJSON), authenticatorData: toB64(c.response.authenticatorData), signature: toB64(c.response.signature), userHandle: c.response.userHandle ? toB64(c.response.userHandle) : undefined } } };
  }
  return (await door({ action: 'bio-login', id: s.id, ...out })).token_hash;
}
/** زر «الدخول بالبصمة» على شاشة الدخول إن كانت مفعّلة على هذا الجهاز */
export async function mountBio(slot, onErr) {
  if (!slot || !bioSaved().length || !(await bioReady()) || !slot.isConnected) return;
  setHTML(slot, html`<button class="btn bio-btn" type="button">${raw(ic('fingerprint'))}الدخول بالبصمة</button>`);
  slot.firstElementChild.onclick = (e) => withBusy(e.currentTarget, async () => {
    try { await openSession(await bioAsk()); } catch (x) { onErr(bioErr(x)); }
  });
}

// ---------- الإشعارات على هذا الجهاز ----------
const webPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export async function pushOn() {
  try {
    if (LIVE) { const st = await LIVE.status(); return !!(st.granted && st.running); }
    return webPush() && Notification.permission === 'granted' && !!(await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription());
  } catch { return false; }
}
async function pushEnable() {
  const save = async (args) => { const { error } = await sb.rpc('duty_device', args); if (error) throw new Error(errMsg(error)); };
  if (LIVE) {
    if (!(await LIVE.requestPermission()).granted) throw new Error('اسمح بالإشعارات من إعدادات الجوال لهذا التطبيق.');
    let s = localStorage.getItem(LIVE_KEY);
    if (!/^[A-Za-z0-9_-]{40,64}$/.test(s || '')) { s = toB64(crypto.getRandomValues(new Uint8Array(32))); localStorage.setItem(LIVE_KEY, s); }
    await save({ p_secret: s });
    await LIVE.start({ url: SUPABASE_URL, key: SUPABASE_PUBLISHABLE_KEY, secret: s });
    await LIVE.batteryExempt();
    return;
  }
  if (await Notification.requestPermission() !== 'granted') throw new Error('الإشعارات ممنوعة. اسمح بها لهذا الموقع من إعدادات المتصفح.');
  const { data, error } = await sb.functions.invoke('notify-waiters', { body: { action: 'key' } });
  if (error || !data?.publicKey) throw new Error('تعذّر الاتصال بخدمة الإشعارات.');
  const pm = (await navigator.serviceWorker.ready).pushManager;
  const j = (await pm.getSubscription() || await pm.subscribe({ userVisibleOnly: true, applicationServerKey: toBuf(data.publicKey) })).toJSON();
  await save({ p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
}

/** الخروج: يتوقف هذا الجهاز عن استقبال إشعارات الحساب */
export async function leave() {
  try {
    const s = LIVE && localStorage.getItem(LIVE_KEY);
    if (s) { await sb.rpc('remove_push', { p_endpoint: 'rt:' + s }); await LIVE.stop(); localStorage.removeItem(LIVE_KEY); }
    const sub = webPush() && await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    if (sub) { await sb.rpc('remove_push', { p_endpoint: sub.endpoint }); await sub.unsubscribe(); }
  } catch { /* تجاهل */ }
  return signOut();
}

// ---------- لوحة الأرقام ----------
const brand = html`<span class="brand">Daily Dose<small>CAFE & MORE</small></span>`;
/** onPin(pin) ترمي خطأ عند الرفض. الفحص بعد الرقم السادس */
function padScreen(el, { title, hint, extra, onPin }) {
  let pin = '', busy = false;
  setHTML(el, html`<div class="login-screen"><div class="login-box card pin-box">${brand}<h2>${title}</h2>
    <div class="pin-dots" data-dots role="status" aria-label="أرقام الرمز">${Array.from({ length: 6 }, () => html`<i></i>`)}</div>
    <p class="form-error" role="alert"></p>
    <div class="pin-pad" dir="ltr">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'مسح', 0, '⌫'].map((k) => html`<button type="button" class="btn" data-key="${k}">${k}</button>`)}</div>
    ${hint ? html`<p class="muted pin-hint">${hint}</p>` : ''}<div data-bio></div>${extra || ''}</div></div>`);
  const err = $('.form-error', el);
  const paint = () => el.querySelectorAll('[data-dots] i').forEach((d, n) => d.classList.toggle('on', n < pin.length));
  async function press(k) {
    if (busy) return;
    if (k === 'مسح') pin = ''; else if (k === '⌫') pin = pin.slice(0, -1); else if (pin.length < 6) pin += k;
    paint();
    if (pin.length < 6) return;
    busy = true; err.textContent = '';
    try { await onPin(pin); } catch (e) { err.textContent = e.message; pin = ''; if (el.querySelector('.pin-pad')) paint(); }
    busy = false;
  }
  const pad = $('.pin-pad', el);
  pad.addEventListener('click', (e) => { const b = e.target.closest('[data-key]'); if (b) press(b.dataset.key); });
  const onKey = (e) => {
    if (!pad.isConnected) { removeEventListener('keydown', onKey); return; }
    if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('⌫');
  };
  addEventListener('keydown', onKey);
  return { err: (m) => { err.textContent = m; } };
}

// ---------- الدخول وفتح الحساب ----------
export function loginFlow(el, { title, emailLink = false }) {
  const links = (...l) => html`<div class="pin-links">${l.filter(Boolean).map(([k, t]) => html`<button type="button" class="btn btn-sm btn-ghost" data-go="${k}">${t}</button>`)}</div>`;
  const go = { code: askCode, who: askWho, email: () => renderLogin(el, title), other: () => { write(ME, null); askWho(); } };
  const wire = () => el.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => go[b.dataset.go](); });
  const mail = emailLink && ['email', 'دخول الإدارة بالبريد'];

  function askCode() {
    const s = padScreen(el, { title: 'افتح حسابك', hint: 'أدخل الرمز الذي أعطاك إياه صاحب المحل.', extra: links(['who', 'لديّ حساب'], mail),
      onPin: async (code) => { const p = await door({ action: 'code', code }); register(code, p); } });
    wire(); mountBio($('[data-bio]', el), s.err);
  }
  function askPin(me) {
    const s = padScreen(el, { title: `مرحباً ${me.name || ''}`.trim(), hint: 'أدخل رمزك السري.', extra: links(['other', 'حساب آخر'], ['code', 'رمز جديد من صاحب المحل'], mail),
      onPin: async (pin) => { const r = await door({ action: 'enter', who: me.who, pin }); await openSession(r.token_hash); } });
    wire(); mountBio($('[data-bio]', el), s.err);
  }
  function form(titleText, body, submit, extra) {
    setHTML(el, html`<div class="login-screen"><form class="login-box card reg-box" novalidate autocomplete="off">${brand}<h2>${titleText}</h2>${body}
      <p class="form-error" role="alert"></p><button class="btn btn-gold" type="submit">متابعة</button>${extra || ''}</form></div>`);
    const f = $('form', el);
    f.onsubmit = (e) => { e.preventDefault(); $('.form-error', f).textContent = ''; withBusy($('[type=submit]', f), async () => { try { await submit(f); } catch (x) { $('.form-error', f).textContent = x.message; } }); };
    wire();
    return f;
  }
  function askWho() {
    form(title, html`<div class="field"><label for="dw">رقم الجوال أو البريد</label><input class="input" id="dw" name="who" dir="ltr" autocomplete="username" maxlength="200" placeholder="09xxxxxxxx"></div>`, async (f) => {
      const who = digits(f.who.value).trim().toLowerCase();
      if (!who) throw new Error('اكتب رقمك أو بريدك.');
      askPin({ who, name: '' });
    }, links(['code', 'أول مرة: لديّ رمز من صاحب المحل'], mail));
  }
  function register(code, p) {
    let kind = 'phone';
    const f = form(`أهلاً ${p.name}`, html`
      <div class="seg seg-full"><button type="button" data-kind="phone" class="on">رقم الجوال</button><button type="button" data-kind="email">البريد الإلكتروني</button></div>
      <div class="field" data-for="phone"><label for="rg-phone">رقم جوالك</label><input class="input num" id="rg-phone" name="phone" type="tel" dir="ltr" inputmode="numeric" maxlength="20" placeholder="09xxxxxxxx" autocomplete="tel"></div>
      <div data-for="email" class="hidden"><div class="field"><label for="rg-mail">بريدك الإلكتروني</label><input class="input" id="rg-mail" name="email" type="email" dir="ltr" maxlength="200" autocomplete="email"></div>
        <div class="field"><label for="rg-pass">كلمة سر جديدة لهذا الحساب (ليست كلمة سر بريدك)</label><input class="input" id="rg-pass" name="password" type="password" dir="ltr" maxlength="72" autocomplete="new-password"></div></div>
      <div class="field"><label for="rg-pin">اختر رمزاً سرياً من 6 أرقام</label><input class="input num" id="rg-pin" name="pin" type="password" dir="ltr" inputmode="numeric" maxlength="6" autocomplete="off"></div>
      <div class="field"><label for="rg-pin2">أعد كتابة الرمز</label><input class="input num" id="rg-pin2" name="pin2" type="password" dir="ltr" inputmode="numeric" maxlength="6" autocomplete="off"></div>
      <p class="muted pin-hint">يرى صاحب المحل رقمك أو بريدك ورمزك السري، ولا يرى كلمة السر. لا تستعمل رمزاً تستعمله في مكان آخر.</p>`, async (x) => {
      const value = kind === 'phone' ? digits(x.phone.value).replace(/[\s-]/g, '').replace(/^(\+|00)?963/, '0') : x.email.value.trim();
      const pin = digits(x.pin.value);
      if (kind === 'phone' && !/^09\d{8}$/.test(value)) throw new Error('رقم الجوال يبدأ بـ09 ويتكوّن من 10 أرقام.');
      if (kind === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Error('البريد الإلكتروني غير صالح.');
      if (kind === 'email' && x.password.value.length < 8) throw new Error('كلمة السر 8 أحرف على الأقل.');
      if (!/^\d{6}$/.test(pin)) throw new Error('الرمز السري 6 أرقام.');
      if (pin !== digits(x.pin2.value)) throw new Error('الرمزان غير متطابقين.');
      const r = await door({ action: 'open', code, kind, value, password: x.password.value, pin, device: device() });
      write(ME, { who: value.toLowerCase(), name: p.name });
      await openSession(r.token_hash);
    });
    f.querySelectorAll('[data-kind]').forEach((b) => { b.onclick = () => {
      kind = b.dataset.kind;
      f.querySelectorAll('[data-kind]').forEach((y) => y.classList.toggle('on', y === b));
      f.querySelectorAll('[data-for]').forEach((y) => y.classList.toggle('hidden', y.dataset.for !== kind));
    }; });
  }
  const me = read(ME, null);
  if (me?.who) askPin(me); else askCode();
}
const digits = (s) => String(s || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

// ---------- الدوام والراتب ----------
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const hm = (v) => { const [h, m] = String(v).split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`; };
const tz = (o) => new Intl.DateTimeFormat('ar-SY-u-nu-latn', { timeZone: 'Asia/Damascus', ...o });
const at = (ts) => hm(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Damascus', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ts)));
const ymd = (ts) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Damascus' }).format(new Date(ts));
const dayName = (s) => new Intl.DateTimeFormat('ar-SY-u-nu-latn', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${s}T12:00:00Z`));
const daysText = (d) => (d.length === 7 ? 'كل أيام الأسبوع' : [6, 0, 1, 2, 3, 4, 5].filter((x) => d.includes(x)).map((x) => DAYS[x]).join('، '));

/** سطر الدوام القادم أو الحالي */
export function shiftLine(w) {
  if (!w?.next) return '';
  const now = Date.parse(w.now), s = Date.parse(w.next.s), today = ymd(w.now) === ymd(w.next.s);
  return `${now >= s ? 'دوامك الآن' : today ? 'دوامك اليوم' : `دوامك القادم ${tz({ weekday: 'long' }).format(s)}`}: ${at(w.next.s)} – ${at(w.next.e)}`;
}
/** موعد القبض: { date, late } */
function payDate(p) {
  const d = dueDate(p, p.today);
  if (p.left > 0) return { date: d, late: d < p.today };
  const n = new Date(`${d}T12:00:00Z`);
  if (p.pay_period === 'monthly') { const t = p.today.slice(0, 7).split('-').map(Number); const next = new Date(Date.UTC(t[0], t[1], 1, 12)).toISOString().slice(0, 10); return { date: dueDate(p, next), late: false }; }
  n.setUTCDate(n.getUTCDate() + (p.pay_period === 'weekly' ? 7 : 1));
  return { date: n.toISOString().slice(0, 10), late: false };
}
const row = (k, v, cls = '') => html`<div class="dt-row ${cls}"><span>${k}</span><b class="num">${v}</b></div>`;
function workTpl(w) {
  const p = w.pay, due = p && payDate(p);
  return html`
    <section class="dt-card"><h4>الدوام</h4>${w.shift ? html`${row('الساعات', `${hm(w.shift.from)} – ${hm(w.shift.to)}`)}${row('الأيام', daysText(w.shift.days))}${w.next ? row(...(() => { const l = shiftLine(w), i = l.indexOf(':'); return [l.slice(0, i), l.slice(i + 1).trim()]; })()) : ''}`
      : html`<p class="muted">لم يحدد صاحب المحل ساعات دوامك بعد.</p>`}</section>
    ${p ? html`<section class="dt-card"><h4>الراتب</h4>${row(SALARY_LABEL[p.pay_period], money(p.salary))}
      ${p.bonus ? row('مكافآت', `+ ${money(p.bonus)}`) : ''}${p.deduction ? row('خصومات', `− ${money(p.deduction)}`) : ''}${p.advance ? row('سلف', `− ${money(p.advance)}`) : ''}${p.salary_paid ? row('المدفوع', `− ${money(p.salary_paid)}`) : ''}
      ${row('الباقي لك', money(p.left), 'is-total')}${row(due.late ? 'مستحق منذ' : 'موعد القبض', due.date === p.today ? 'اليوم' : dayName(due.date))}
      ${p.last.length ? html`<details class="more"><summary>آخر الحركات</summary>${p.last.map((x) => row(`${{ salary: 'راتب', advance: 'سلفة', bonus: 'مكافأة', deduction: 'خصم' }[x.kind] || x.kind} · ${tz({ day: 'numeric', month: 'short' }).format(new Date(x.at))}`, money(x.amount)))}</details>` : ''}</section>` : ''}`;
}

export function openDuty(profile) {
  const m = openModal('دوامي وراتبي', html`<div class="state"><div class="spinner"></div></div>`);
  const paint = async () => {
    const [{ data: w, error }, push, bio] = await Promise.all([sb.rpc('my_work'), pushOn(), bioReady()]);
    if (!m.body.isConnected) return;
    if (error || !w) { setHTML(m.body, html`<p class="form-error">${errMsg(error)}</p>`); return; }
    profile.work = w;
    const mine = bioSaved().some((x) => x.user === profile.id);
    setHTML(m.body, html`<div class="dt">${workTpl(w)}
      <section class="dt-card"><h4>هذا الجهاز</h4>
        <div class="dt-row"><span>الإشعارات والتذكير بالدوام</span>${push ? html`<b>مفعّلة</b>` : html`<button class="btn btn-sm btn-gold" data-d="push" type="button">تفعيل</button>`}</div>
        ${w.bio && (bio || mine) ? html`<div class="dt-row"><span>الدخول بالبصمة</span><button class="btn btn-sm ${mine ? '' : 'btn-gold'}" data-d="${mine ? 'bio-off' : 'bio'}" type="button">${mine ? 'إيقاف' : 'تفعيل'}</button></div>` : ''}
        ${w.contact ? html`<div class="dt-row"><span>حسابي</span><b dir="ltr">${w.contact}</b></div><div class="dt-row"><span>الرمز السري</span><button class="btn btn-sm" data-d="pin" type="button">تغيير</button></div>` : ''}</section></div>`);
  };
  m.body.onclick = (e) => {
    const b = e.target.closest('[data-d]');
    if (!b) return;
    withBusy(b, async () => {
      try {
        if (b.dataset.d === 'push') { if (!LIVE && !webPush()) throw new Error('هذا المتصفح لا يدعم الإشعارات. استعمل تطبيق ديلي دوز أو كروم.'); await pushEnable(); toast('فُعّلت الإشعارات', 'success'); }
        if (b.dataset.d === 'bio') { await bioEnable(profile.id, profile.full_name).catch((x) => { throw new Error(bioErr(x)); }); toast('فُعّلت البصمة على هذا الجهاز', 'success'); }
        if (b.dataset.d === 'bio-off') { write(BIO, bioSaved().filter((x) => x.user !== profile.id)); toast('أوقفت البصمة على هذا الجهاز', 'success'); }
        if (b.dataset.d === 'pin') { changePin(); return; }
        await paint();
      } catch (x) { toast(x.message, 'error', 6000); }
    });
  };
  paint();
}
function changePin() {
  const f = (n, t) => html`<div class="field"><label for="cp-${n}">${t}</label><input class="input num" id="cp-${n}" name="${n}" type="password" dir="ltr" inputmode="numeric" maxlength="6" autocomplete="off"></div>`;
  const m = openModal('تغيير الرمز السري', html`<form novalidate>${f('old', 'الرمز الحالي')}${f('pin', 'الرمز الجديد (6 أرقام)')}${f('again', 'أعد كتابة الرمز الجديد')}<p class="form-error" role="alert"></p><button class="btn btn-gold" type="submit">حفظ</button></form>`);
  const form = $('form', m.body);
  form.onsubmit = (e) => { e.preventDefault(); withBusy($('[type=submit]', form), async () => {
    const pin = digits(form.pin.value);
    const { error } = pin !== digits(form.again.value) ? { error: { message: 'الرمزان غير متطابقين.' } } : await sb.rpc('my_pin_change', { p_old: digits(form.old.value), p_new: pin });
    if (error) { $('.form-error', form).textContent = errMsg(error); return; }
    m.close(); toast('تغيّر الرمز السري', 'success');
  }); };
}

// ---------- فحص الباب عند فتح أي شاشة ----------
function closedScreen(root, w, profile) {
  const net = w.state === 'network';
  const ended = (() => { try { const v = sessionStorage.getItem('dd-ended'); sessionStorage.removeItem('dd-ended'); return v; } catch { return null; } })();
  setHTML(root, html`<div class="login-screen"><div class="login-box card dt closed">${brand}
    <h2>${net ? 'اتصل بشبكة المحل' : ended ? 'انتهى دوامك' : 'خارج وقت الدوام'}</h2>
    <p class="muted">${net ? 'يعمل التطبيق من شبكة الواي فاي في المحل فقط. أوقف بيانات الجوال والـVPN، ثم أعد المحاولة.' : ended ? 'شكراً لك. يفتح التطبيق من جديد قبل دوامك القادم بنصف ساعة.' : 'يفتح التطبيق قبل دوامك بنصف ساعة. للدخول الآن اطلب سماحاً من صاحب المحل.'}</p>
    ${workTpl(w)}
    <div class="row" style="justify-content:center"><button class="btn btn-gold" data-again type="button">إعادة المحاولة</button><button class="btn btn-ghost" data-out type="button">خروج</button></div></div></div>`);
  $('[data-again]', root).onclick = () => location.reload();
  $('[data-out]', root).onclick = () => leave();
  if (ended && DOOR) setTimeout(() => DOOR.close().catch(() => {}), 15000);
  const again = async () => { if (document.hidden) return; const { data } = await sb.rpc('my_work'); if (data && !data.state) location.reload(); };
  setInterval(again, 60000);
  document.addEventListener('visibilitychange', again);
}
function askUnlock(root, w, profile) {
  return new Promise((done) => {
    const ok = () => { unlock(profile.id); done(); };
    const s = padScreen(root, { title: `مرحباً ${profile.full_name}`, hint: 'أدخل رمزك السري لفتح التطبيق.', extra: html`<div class="pin-links"><button type="button" class="btn btn-sm btn-ghost" data-out>خروج</button></div>`,
      onPin: async (pin) => { const { data, error } = await sb.rpc('my_pin_ok', { p_pin: pin }); if (error) throw new Error(errMsg(error)); if (!data) throw new Error('الرمز غير صحيح.'); ok(); } });
    $('[data-out]', root).onclick = () => leave();
    const slot = $('[data-bio]', root);
    bioReady().then((yes) => {
      if (!yes || !w.bio || !slot.isConnected || !bioSaved().some((x) => x.user === profile.id)) return;
      setHTML(slot, html`<button class="btn bio-btn" type="button">${raw(ic('fingerprint'))}فتح بالبصمة</button>`);
      slot.firstElementChild.onclick = (e) => withBusy(e.currentTarget, async () => { try { await bioAsk(profile.id); ok(); } catch (x) { s.err(bioErr(x)); } });
      if (DOOR) slot.firstElementChild.click();   // في التطبيق تظهر نافذة البصمة مباشرة
    });
  });
}
function askPush(root) {
  return new Promise((done) => {
    setHTML(root, html`<div class="login-screen"><div class="login-box card pin-box">${brand}<h2>فعّل الإشعارات للمتابعة</h2>
      <p class="muted">طلب صاحب المحل تفعيل الإشعارات حتى تصلك الطلبات والنداءات ومواعيد الدوام.</p><p class="form-error" role="alert"></p>
      <button class="btn btn-gold" data-on type="button">تفعيل الإشعارات</button><button class="btn btn-sm btn-ghost" data-out type="button">خروج</button></div></div>`);
    $('[data-out]', root).onclick = () => leave();
    $('[data-on]', root).onclick = (e) => withBusy(e.currentTarget, async () => { try { await pushEnable(); done(); } catch (x) { $('.form-error', root).textContent = x.message; } });
  });
}
/** مراقبة الباب أثناء العمل: تنبيه قبل النهاية بخمس دقائق، ثم الإغلاق */
function watch(w) {
  let warned = false, cur = w;
  const check = async () => {
    const { data } = await sb.rpc('my_work');
    if (!data) return;
    cur = data;
    if (data.sound_must) forceSound(true);
    if (data.state) { try { if (data.state === 'off') sessionStorage.setItem('dd-ended', '1'); } catch { /* تجاهل */ } location.reload(); return; }
    const end = data.close && data.next && !data.allow_until ? Date.parse(data.next.e) + data.grace * 60000 - Date.parse(data.now) : Infinity;
    if (end < 5 * 60000 && !warned) { warned = true; beep(2); toast(`يُغلق التطبيق بعد ${Math.max(1, Math.ceil(end / 60000))} دقائق لانتهاء دوامك.`, 'info', 9000); }
    if (end < 60000) setTimeout(check, end + 1500);
  };
  setInterval(() => { if (!document.hidden || cur.close) check(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}

/** يعيد true إذا كان يستطيع المتابعة. لا يُطبَّق على صاحب المحل */
export async function doorCheck(root, profile) {
  if (profile.role === 'manager') return true;
  const { data: w, error } = await Promise.race([sb.rpc('my_work'), new Promise((r) => { setTimeout(() => r({ error: true }), 8000); })]);
  if (error || !w) return true;   // بلا إنترنت: الخادم نفسه يرفض أي عملية مغلقة
  profile.work = w;
  if (w.contact) write(ME, { who: w.contact, name: profile.full_name });
  if (w.state) { closedScreen(root, w, profile); return false; }
  if (w.pin_lock && !unlocked(profile.id)) await askUnlock(root, w, profile);
  if (w.push_must && (LIVE || webPush()) && !(await pushOn())) await askPush(root);
  if (w.sound_must) forceSound(true);
  watch(w);
  return true;
}
let current = null;
/** شريط الدوام مع زر «دوامي وراتبي» */
export const dutyBar = (profile) => { current = profile; return profile.role === 'manager' ? '' : html`<div class="duty-bar"><span>${shiftLine(profile.work) || profile.full_name}</span><button class="btn btn-sm" data-duty type="button">دوامي وراتبي</button></div>`; };
document.addEventListener('click', (e) => { if (e.target.closest('[data-duty]') && current) openDuty(current); });
