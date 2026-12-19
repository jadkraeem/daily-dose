// «الدوام والدخول» (لصاحب المحل): التحكم بتطبيق العمال كله — الدخول والقفل، والدوام، والإشعارات والتذكير، وبيانات كل عامل (dd_0060)
import { sb, html, setHTML, $, toast, errMsg, withBusy, openModal, confirmDialog, money, ROLE_LABELS } from '../common.js?v=192';
import { PERIODS } from '../pay.js?v=192';
import { loadingTpl, errorTpl, emptyTpl, switchTpl } from './util.js?v=192';

const DAYS = [[6, 'السبت'], [0, 'الأحد'], [1, 'الاثنين'], [2, 'الثلاثاء'], [3, 'الأربعاء'], [4, 'الخميس'], [5, 'الجمعة']];
const hm = (v) => { const [h, m] = v.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`; };
const fmtAt = (ts) => new Intl.DateTimeFormat('ar-SY-u-nu-latn', { timeZone: 'Asia/Damascus', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(ts));

const SECTIONS = {
  workers: 'العمال',
  login: 'الدخول والقفل',
  duty: 'الدوام والراتب',
  nag: 'الإشعارات والتذكير',
};
const SWITCHES = {
  login: [
    ['net_lock', 'قفل الشبكة', 'لا يعمل تطبيق العمال إلا من شبكة الواي فاي في المحل.'],
    ['pin_lock', 'طلب الرمز السري عند فتح التطبيق', 'لكل عامل فتح حسابه ووضع رمزه.'],
    ['bio', 'الدخول بالبصمة', 'يفعّلها العامل على جواله من «دوامي وراتبي». إيقافها يلغيها عند الجميع.'],
  ],
  duty: [
    ['close_end', 'إغلاق التطبيق عند انتهاء الدوام', 'يفتح قبل الدوام بنصف ساعة ويُغلق عند نهايته. خارج الدوام لا تصله طلبات ولا نداءات.'],
    ['show_pay', 'يرى العامل راتبه', 'المبلغ والباقي له وموعد القبض، لحسابه المربوط في «الموظفين والرواتب».'],
  ],
  nag: [
    ['push_must', 'الإشعارات إجبارية', 'لا يفتح التطبيق قبل تفعيل الإشعارات على الجوال.'],
    ['sound_must', 'الصوت إجباري', 'لا يستطيع العامل إطفاء صوت التنبيه داخل التطبيق.'],
    ['remind', 'تذكير قبل بدء الدوام', 'إشعار على جوال العامل قبل موعده.'],
    ['nag', 'تكرار الإشعار حتى يستلم العامل الطلب', 'يتوقف عند الضغط على «استلام» أو «تمّ».'],
    ['nag_parts', 'تكرار طلبات أقسامه', 'مثل طلبات الأراكيل.', 'nag'],
    ['nag_calls', 'تكرار نداءات الطاولات', 'النادل والفحم والفاتورة، حتى خمس دقائق.', 'nag'],
    ['nag_kitchen', 'تكرار الطلبات التي لم يبدأ المطبخ تحضيرها', 'لأجهزة المطبخ التي فُعّلت عليها الإشعارات.', 'nag'],
  ],
};
const NUMBERS = {
  duty: [['grace_min', 'مهلة بعد نهاية الدوام', [0, 5, 10, 15, 30, 60], (n) => (n ? `${n} دقيقة` : 'بلا مهلة'), 'close_end']],
  nag: [['remind_min', 'التذكير قبل الدوام بـ', [5, 10, 15, 30, 45, 60], (n) => `${n} دقيقة`, 'remind'],
    ['nag_min', 'تكرار الإشعار كل', [1, 2, 3, 5, 10], (n) => (n === 1 ? 'دقيقة' : n === 2 ? 'دقيقتين' : n <= 10 ? `${n} دقائق` : `${n} دقيقة`), 'nag'],
    ['nag_max', 'أقصى عدد للتكرار', [3, 5, 10, 15, 30], (n) => `${n} ${n <= 10 ? 'مرات' : 'مرة'}`, 'nag']],
};

export function mount(el) {
  let d = null, open = 'workers';

  async function load() {
    if (!d) setHTML(el, loadingTpl());
    const { data, error } = await sb.rpc('door_info');
    if (error) { setHTML(el, errorTpl(error)); return; }
    d = data; render();
  }
  const shiftText = (u) => (u.from ? `${hm(u.from)} – ${hm(u.to)}${u.days.length < 7 ? ` · ${u.days.length} أيام` : ''}` : 'بلا دوام محدد');
  const card = (u) => html`<article class="dw ${u.active ? '' : 'off'}" data-u="${u.id}">
    <header><div><b>${u.name}</b><small class="muted">${ROLE_LABELS[u.role]}</small></div>
      ${!u.active ? html`<span class="badge badge-danger">موقوف</span>` : u.allow_until ? html`<span class="badge badge-ok">سماح مؤقت</span>` : u.off ? html`<span class="badge">خارج الدوام</span>` : ''}</header>
    <dl><dt>الدوام</dt><dd>${shiftText(u)}</dd>
      ${u.role === 'cashier' ? '' : u.reg ? html`<dt>${u.reg.kind === 'phone' ? 'الجوال' : 'البريد'}</dt><dd><bdi dir="ltr">${u.reg.contact}</bdi></dd>
        <dt>الرمز السري</dt><dd><button class="pin-show num" data-pin="${u.reg.pin}" type="button" aria-label="إظهار الرمز السري">••••••</button></dd><dt>فتح حسابه</dt><dd>${fmtAt(u.reg.at)}${u.reg.device ? ` · ${u.reg.device}` : ''}</dd>`
        : html`<dt>الحساب</dt><dd>${u.code ? 'لم يفتح حسابه بعد' : 'بلا رمز'}</dd>`}
      ${u.salary?.amount ? html`<dt>الراتب</dt><dd class="num">${money(u.salary.amount)} ${PERIODS[u.salary.period] || ''}</dd>` : ''}
      <dt>جواله</dt><dd>${u.push ? 'الإشعارات مفعّلة' : 'الإشعارات غير مفعّلة'}${u.bio ? ' · بصمة' : ''}</dd></dl>
    <footer><button class="btn btn-sm btn-gold" data-a="shift" type="button">الدوام</button>
      ${u.role !== 'cashier' ? html`<button class="btn btn-sm" data-a="code" type="button">توليد رمز</button>` : ''}
      <button class="btn btn-sm" data-a="allow" type="button">${u.allow_until ? 'إلغاء السماح' : 'سماح مؤقت'}</button></footer></article>`;

  function panel() {
    if (open === 'workers') return d.users.length ? html`<div class="dw-list">${d.users.map(card)}</div>` : emptyTpl('لا يوجد عمال بعد', 'أضفهم من «حسابات الدخول».');
    const s = d.settings;
    return html`<section class="card perm-group">
      ${SWITCHES[open].map(([k, t, h, need]) => html`<div class="set-row ${need && !s[need] ? 'is-dim' : ''}"><span><b>${t}</b><small class="muted">${h}</small></span>${switchTpl(html`data-s="${k}"`, s[k], !!need && !s[need], t)}</div>`)}
      ${(NUMBERS[open] || []).map(([k, t, list, f, need]) => html`<label class="set-row ${need && !s[need] ? 'is-dim' : ''}"><b>${t}</b><select class="input" data-n="${k}" ${need && !s[need] ? html`disabled` : ''}>${[...new Set([...list, s[k]])].sort((a, b) => a - b).map((n) => html`<option value="${n}" ${n === s[k] ? html`selected` : ''}>${f(n)}</option>`)}</select></label>`)}
      ${open === 'login' ? html`<p class="muted set-note">${d.networks ? (d.my_net ? 'جهازك الآن على شبكة المحل المسجّلة.' : 'جهازك الآن ليس على شبكة المحل المسجّلة. تأكد من العنوان في «تتبع الشبكة» قبل تفعيل القفل.') : 'لم تُسجَّل شبكة المحل بعد. أضفها من «تتبع الشبكة».'}</p>` : ''}
      ${open !== 'nag' ? html`<p class="muted set-note">لا يُقفل حسابك أبداً. والكاشير لا يخضع للقفل إلا إذا فعّلته له من زر «الدوام» في بطاقته.</p>` : ''}</section>`;
  }
  function render() {
    setHTML(el, html`<div class="page-head"><div><h2>الدوام والدخول</h2><p class="muted">تحكّم بتطبيق العمال: من يدخل، ومتى، وما الذي يصله.</p></div></div>
      <div class="perm-layout"><nav class="perm-nav card" aria-label="الأقسام">${Object.entries(SECTIONS).map(([k, t]) => html`<button type="button" data-nav="${k}" class="${k === open ? 'on' : ''}" aria-current="${k === open}"><span>${t}</span></button>`)}</nav>
      <div class="perm-groups">${panel()}</div></div>`);
  }
  async function save(patch) {
    const { data, error } = await sb.rpc('door_settings', { p: patch });
    if (error) toast(errMsg(error), 'error', 6000); else { d.settings = data; toast('تم الحفظ', 'success', 1800); }
    render();
  }

  function shiftModal(u) {
    const m = openModal(`دوام ${u.name}`, html`<form novalidate>
      <div class="two"><div class="field"><label for="sf">من</label><input class="input num" id="sf" name="from" type="time" value="${u.from || ''}"></div>
        <div class="field"><label for="st">إلى</label><input class="input num" id="st" name="to" type="time" value="${u.to || ''}"></div></div>
      <p class="muted set-note">إذا انتهى الدوام بعد منتصف الليل فاكتب الساعة كما هي، مثل 6:00 م إلى 2:00 ص. كل الأوقات بتوقيت سوريا.</p>
      <fieldset class="days"><legend>أيام الدوام</legend>${DAYS.map(([n, t]) => html`<label><input type="checkbox" name="day" value="${n}" ${u.days.includes(n) ? html`checked` : ''}><span>${t}</span></label>`)}</fieldset>
      <div class="set-row"><span><b>يخضع للقفل والإغلاق</b><small class="muted">${u.role === 'cashier' ? 'انتبه: إذا أُغلق حساب الكاشير قبل إغلاق الوردية فلن يستطيع إكمالها.' : 'قفل الشبكة والإغلاق بعد الدوام، إذا كانا مفعّلين.'}</small></span>${switchTpl(html`name="strict"`, u.strict, false, 'يخضع للقفل والإغلاق')}</div>
      <p class="form-error" role="alert"></p>
      <div class="row"><button class="btn btn-gold" type="submit">حفظ</button>${u.from ? html`<button class="btn" data-clear type="button">بلا دوام محدد</button>` : ''}</div></form>`);
    const f = $('form', m.body);
    const put = (btn, from, to) => withBusy(btn, async () => {
      const { error } = await sb.rpc('door_shift', { p_user: u.id, p_from: from || null, p_to: to || null, p_days: [...f.querySelectorAll('[name=day]:checked')].map((x) => Number(x.value)), p_strict: f.strict.checked });
      if (error) { $('.form-error', f).textContent = errMsg(error); return; }
      m.close(); toast('حُفظ الدوام', 'success'); load();
    });
    f.onsubmit = (e) => { e.preventDefault(); put(f.querySelector('[type=submit]'), f.from.value, f.to.value); };
    f.querySelector('[data-clear]')?.addEventListener('click', (e) => put(e.currentTarget, '', ''));
  }
  async function newCode(u, btn) {
    if ((u.reg || u.code) && !(await confirmDialog(u.reg ? `توليد رمز جديد لـ${u.name}؟ يُلغى حسابه ورمزه السري وبصمته، ويفتح حسابه من جديد بالرمز.` : `توليد رمز جديد لـ${u.name}؟ يتوقف الرمز السابق.`, { okLabel: 'توليد' }))) return;
    await withBusy(btn, async () => {
      const pin = String((crypto.getRandomValues(new Uint32Array(1))[0] % 900000) + 100000);
      const { error } = await sb.functions.invoke('pin-login', { body: { action: 'set', account_id: u.id, pin } });
      if (error) { let m = null; try { m = (await error.context.json()).error; } catch { /* بلا رد */ } toast(m || 'تعذّر توليد الرمز. حاول مرة أخرى.', 'error', 6000); return; }
      const link = new URL('app.html', location.href).href;
      const text = `مرحباً ${u.name}، افتح حسابك في Daily Dose:\n${link}\nرمز الفتح: ${pin}`;
      const md = openModal(`رمز ${u.name}`, html`<div class="code-out"><b class="num" dir="ltr">${pin}</b><p class="muted">يُستعمل مرة واحدة. يفتح العامل التطبيق، ويُدخل الرمز، ثم يسجّل رقمه أو بريده ويضع رمزه السري. تظهر بياناته هنا مباشرة.</p>
        <div class="row"><button class="btn btn-gold" data-copy type="button">نسخ الرسالة</button><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">إرسال واتساب</a></div></div>`);
      $('[data-copy]', md.body).onclick = async () => { try { await navigator.clipboard.writeText(text); toast('نُسخت الرسالة', 'success'); } catch { toast('انسخ الرمز يدوياً.', 'error'); } };
      load();
    });
  }

  el.addEventListener('change', async (e) => {
    const s = e.target.closest('[data-s]'), n = e.target.closest('[data-n]');
    if (n) return save({ [n.dataset.n]: Number(n.value) });
    if (!s) return undefined;
    if (s.dataset.s === 'net_lock' && s.checked && d.networks && !d.my_net && !(await confirmDialog('جهازك ليس على شبكة المحل المسجّلة. إذا كنت داخل المحل الآن فالعنوان المسجّل خاطئ، ولن يستطيع العمال الدخول. المتابعة؟', { okLabel: 'متابعة', danger: true }))) { s.checked = false; return undefined; }
    return save({ [s.dataset.s]: s.checked });
  });
  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-retry]')) return load();
    const nav = e.target.closest('[data-nav]');
    if (nav) { open = nav.dataset.nav; render(); return undefined; }
    const p = e.target.closest('[data-pin]');
    if (p) { p.textContent = p.textContent.startsWith('•') ? p.dataset.pin : '••••••'; return undefined; }
    const b = e.target.closest('[data-a]');
    if (!b) return undefined;
    const u = d.users.find((x) => x.id === b.closest('[data-u]').dataset.u);
    if (b.dataset.a === 'shift') return shiftModal(u);
    if (b.dataset.a === 'code') return newCode(u, b);
    return withBusy(b, async () => {
      const { error } = await sb.rpc('door_allow', { p_user: u.id, p_minutes: u.allow_until ? 0 : 120 });
      if (error) toast(errMsg(error), 'error'); else toast(u.allow_until ? 'أُلغي السماح' : `يستطيع ${u.name} الدخول لمدة ساعتين من أي مكان.`, 'success');
      load();
    });
  });
  // عامل فتح حسابه للتو: تظهر بياناته دون إعادة فتح الصفحة
  const t = setInterval(() => { if (!document.hidden && open === 'workers' && !document.querySelector('.modal-backdrop')) load(); }, 20000);
  load();
  return () => clearInterval(t);
}
