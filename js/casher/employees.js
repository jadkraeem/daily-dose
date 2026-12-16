// الموظفون والرواتب (صاحب المحل): بيانات الموظف، يوم القبض، السلف والمكافآت والخصومات
import { sb, html, setHTML, $, money, fmtNum, fmtDateTime, errMsg, toast, withBusy, openModal, confirmDialog, formData, todayYMD, downloadCSV, ROLE_LABELS } from '../common.js?v=163';
import { loadingTpl, errorTpl, emptyTpl, intOr } from './util.js?v=163';
import { askReason } from './reason.js?v=163';
import { PERIODS, SALARY_LABEL, NOW_LABEL, WEEKDAYS, periodOf, dueDate, periodAccount } from '../pay.js?v=163';

const KINDS = { salary: 'راتب', advance: 'سلفة', bonus: 'مكافأة', deduction: 'خصم' };
// الوظيفة بتحدد تلقائيًا شو بيوصله (وبتقدر تغيّره بإيدك)
const JOBS = { 'كرسون': [true, false], 'مسؤول أراكيل': [false, true], 'كرسون وأراكيل': [true, true], 'كاشير': [false, false], 'باريستا': [false, false], 'مطبخ': [false, false], 'عامل': [false, false] };
// طريقة دخول كل وظيفة: الكاشير بإيميل، والمطبخ والصالة برمز PIN، والباقي بلا دخول
const loginKind = (job) => (job === 'كاشير' ? 'email' : ['كرسون', 'مسؤول أراكيل', 'كرسون وأراكيل', 'مطبخ', 'باريستا'].includes(job) ? 'pin' : null);
const loginPage = (job) => (job === 'كاشير' ? 'صفحة الكاشير' : ['مطبخ', 'باريستا'].includes(job) ? 'شاشة المطبخ' : 'تطبيق الصالة');
const randomPin = () => String((crypto.getRandomValues(new Uint32Array(1))[0] % 900000) + 100000);
const dutyText = (e) => [e.recv_waiter && '🙋 كرسون', e.recv_charcoal && '🔥 فحم'].filter(Boolean).join(' · ');
const monthName = (m) => new Intl.DateTimeFormat('ar-SY-u-nu-latn', { month: 'long', year: 'numeric' }).format(new Date(`${m}-15T12:00:00`));
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// تطبيق الفريق الموحّد «برايم تيم» (برايم فيو): المدير يدخله مالكاً لفريق ديلي دوز دون أي رمز من أحد.
// القاعدة المركزية تتحقق من جلستك هنا عبر جسر ديلي دوز، ثم تفتح التطبيق بدعوة مالك لمرة واحدة.
const HUB_TEAM = 'https://wsgpvqwapdpmpqsdjbks.supabase.co/functions/v1/team';
const HUB_KEY = 'sb_publishable_NRLTHP1jIdH_DYL7-jtOCw_XXe8s4Tf';   // مفتاح عام (publishable) وليس سرياً
const TEAM_APP = 'https://jadkraeem.github.io/primecash/staff/';
async function teamLink() {
  const win = window.open('', '_blank');   // نفتح النافذة فوراً عند الضغط كي لا يمنعها المتصفح
  try {
    const { data } = await sb.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('انتهت جلستك. ادخل من جديد.');
    const r = await fetch(HUB_TEAM, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: HUB_KEY }, body: JSON.stringify({ action: 'link_owner', project: 'dailydose', ext_token: token }) });
    const out = await r.json().catch(() => ({}));
    if (!r.ok || !out.code) throw new Error(out.error || 'تعذّر الربط. حاول بعد قليل.');
    const url = `${TEAM_APP}join?c=${encodeURIComponent(out.code)}`;
    if (win) win.location.href = url; else location.href = url;
    toast('افتح تطبيق الفريق وسجّل برقمك أو بريدك ورمز سري، فتصبح مالك فريق ديلي دوز.', 'success', 7000);
  } catch (err) {
    win?.close();
    toast(err.message || 'تعذّر الربط.', 'error', 6000);
  }
}

export function mount(el, ctx) {
  let staff = [];
  let pays = [];
  let accounts = [];
  let pinned = [];   // أرقام الموظفين اللي إلهم رمز دخول
  let month = todayYMD().slice(0, 7);
  let period = 'all';   // فلتر: كل الموظفين أو يومي/أسبوعي/شهري
  let sortBy = (() => { try { return localStorage.getItem('ddpro-emp-sort') || 'due'; } catch { return 'due'; } })();

  async function load() {
    const [e, p, a] = await Promise.all([
      sb.from('employees').select('*').order('active', { ascending: false }).order('name'),
      sb.from('salary_payments').select('*').order('paid_at', { ascending: false }).limit(2000),
      sb.from('profiles').select('id, full_name, role, active').order('full_name'),
    ]);
    const err = e.error || p.error || a.error;
    if (err) { setHTML(el, errorTpl(err)); return; }
    [staff, pays, accounts] = [e.data, p.data, a.data];
    pinned = (await sb.rpc('pin_employees')).data || [];
    render();
  }

  const isNow = () => month === todayYMD().slice(0, 7);
  /** التاريخ اللي منحسب فترته: اليوم، أو آخر يوم بالشهر المختار */
  const refDate = () => {
    if (isNow()) return todayYMD();
    const [y, m] = month.split('-').map(Number);
    return `${month}-${new Date(y, m, 0).getDate()}`;
  };
  const account = (emp) => periodAccount(emp, pays, refDate());

  function dueBadge(emp, a) {
    if (!emp.active) return html`<span class="badge">متوقف</span>`;
    if (a.left <= 0) return html`<span class="badge badge-ok">مقبوض ✓</span>`;
    const d = daysBetween(todayYMD(), dueDate(emp, refDate()));
    if (d < 0) return html`<span class="badge badge-danger">متأخر ${-d} يوم</span>`;
    if (d === 0) return html`<span class="badge badge-warn">القبض اليوم</span>`;
    return html`<span class="badge ${d <= 3 ? 'badge-warn' : ''}">بعد ${d} يوم</span>`;
  }

  function render() {
    const alive = staff.filter((s) => !s.deleted_at);   // المحذوفين بيضل اسمهم بس بجدول الدفعات
    const accAll = new Map(alive.map((s) => [s.id, account(s)]));
    const SORTS = {
      due: (a, b) => dueDate(a, refDate()).localeCompare(dueDate(b, refDate())) || a.name.localeCompare(b.name, 'ar'),
      name: (a, b) => a.name.localeCompare(b.name, 'ar'),
      new: (a, b) => String(b.hired_at || b.created_at || '').localeCompare(String(a.hired_at || a.created_at || '')),
    };
    const shown = alive.filter((s) => period === 'all' || periodOf(s) === period).sort((a, b) => (b.active - a.active) || SORTS[sortBy](a, b));
    const leftOf = (p) => alive.filter((s) => s.active && periodOf(s) === p).reduce((n, s) => n + Math.max(0, accAll.get(s.id).left), 0);
    const countOf = (p) => alive.filter((s) => p === 'all' || periodOf(s) === p).length;
    const active = shown.filter((s) => s.active);
    const acc = new Map(staff.map((s) => [s.id, account(s)]));
    const total = active.reduce((a, s) => a + acc.get(s.id).due, 0);
    const paid = pays.filter((x) => x.month === month && !x.voided_at && ['salary', 'advance'].includes(x.kind)).reduce((a, x) => a + Number(x.amount), 0);
    const left = active.reduce((a, s) => a + Math.max(0, acc.get(s.id).left), 0);
    const soon = active.filter((s) => acc.get(s.id).left > 0 && daysBetween(todayYMD(), dueDate(s, refDate())) <= 3);
    const monthPays = pays.filter((x) => x.month === month);
    setHTML(el, html`
      <div class="page-head"><h2>الموظفون والرواتب</h2>
        <div class="row">
          <label class="sr-only" for="emp-month">الشهر</label>
          <input class="input" type="month" id="emp-month" value="${month}" style="width:180px">
          ${ctx.isManager ? html`<button class="btn" data-team-link type="button" title="إدارة الموظفين ودوامهم وإشعاراتهم من تطبيق برايم تيم">فريق العمل</button>` : ''}
          <button class="btn btn-gold" data-add type="button">+ موظف</button>
        </div></div>
      <div class="kpis">
        <div class="kpi ${leftOf('daily') ? 'warn' : 'ok'}"><small>يومي · الباقي اليوم</small><b>${money(leftOf('daily'))}</b></div>
        <div class="kpi ${leftOf('weekly') ? 'warn' : 'ok'}"><small>أسبوعي · الباقي هالأسبوع</small><b>${money(leftOf('weekly'))}</b></div>
        <div class="kpi ${leftOf('monthly') ? 'warn' : 'ok'}"><small>شهري · الباقي هالشهر</small><b>${money(leftOf('monthly'))}</b></div>
      </div>
      <div class="kpis">
        <div class="kpi"><small>المستحق للفترة الحالية</small><b>${money(total)}</b></div>
        <div class="kpi ok"><small>المدفوع بـ${monthName(month)} (مع السلف)</small><b>${money(paid)}</b></div>
        <div class="kpi ${left ? 'warn' : 'ok'}"><small>الباقي للدفع</small><b>${money(left)}</b></div>
        <div class="kpi ${soon.length ? 'danger' : ''}"><small>قبضهم خلال 3 أيام أو متأخر</small><b class="num">${soon.length}</b></div>
      </div>
      <div class="filters">
        ${[['all', 'الكل'], ['daily', 'يومي'], ['weekly', 'أسبوعي'], ['monthly', 'شهري']].map(([k, l]) => html`<button class="btn btn-sm ${period === k ? 'on' : ''}" data-period="${k}" type="button">${l} <span class="num">(${countOf(k)})</span></button>`)}
        <select class="input sort-select" data-emp-sort aria-label="الفرز">
          ${[['due', 'حسب موعد القبض'], ['name', 'حسب الاسم (أ ← ي)'], ['new', 'الأحدث أولاً']].map(([k, l]) => html`<option value="${k}" ${sortBy === k ? html`selected` : ''}>↕ ${l}</option>`)}</select>
      </div>
      ${shown.length ? html`<div class="table-wrap"><table class="data">
        <thead><tr><th>الموظف</th><th>الدوام</th><th>الأجر</th><th>سلف</th><th>مكافآت / خصم</th><th>الباقي</th><th>موعد القبض</th><th></th></tr></thead>
        <tbody>${shown.map((s) => { const a = acc.get(s.id); return html`<tr data-id="${s.id}">
          <td class="wrap"><b>${s.name}</b><div class="muted" style="font-size:12px">${[s.job, s.phone].filter(Boolean).join(' · ')}</div>
            ${dutyText(s) ? html`<div style="font-size:12px"><span class="badge ${s.account_id || pinned.includes(s.id) ? 'badge-ok' : 'badge-warn'}">${dutyText(s)}${pinned.includes(s.id) ? ' · 🔢 رمز مفعّل' : s.account_id ? '' : ' · بدون رمز دخول'}</span></div>` : ''}</td>
          <td class="wrap">${s.shift_hours || '—'}</td>
          <td class="num">${money(s.salary)}<div class="muted" style="font-size:12px">${PERIODS[periodOf(s)]}</div></td>
          <td class="num">${a.advance ? money(a.advance) : '—'}</td>
          <td class="num">${a.bonus ? `+${fmtNum(a.bonus)}` : ''} ${a.deduction ? `−${fmtNum(a.deduction)}` : ''}${!a.bonus && !a.deduction ? '—' : ''}</td>
          <td class="num"><b>${money(a.left)}</b><div class="muted" style="font-size:12px">${isNow() ? NOW_LABEL[periodOf(s)] : ''}</div></td>
          <td><div class="num" style="font-size:12px">${dueDate(s, refDate())}</div>${dueBadge(s, a)}</td>
          <td><div class="row">
            ${s.active ? html`<button class="btn btn-sm btn-ok" data-pay type="button">دفعة</button>` : ''}
            ${s.active && (s.recv_waiter || s.recv_charcoal || ['مطبخ', 'باريستا'].includes(s.job)) ? html`<button class="btn btn-sm" data-pin type="button">🔢 رمز الدخول</button>` : ''}
            <button class="btn btn-sm" data-edit type="button">تعديل</button>
            <button class="btn btn-sm btn-danger" data-emp-del type="button">حذف</button></div></td></tr>`; })}
        </tbody></table></div>` : emptyTpl(alive.length ? 'ما في موظفين بهالنوع' : 'ما في موظفين بعد', 'أضف الموظف مع أجره وموعد قبضه (يومي، أسبوعي أو شهري)، والنظام بيذكّرك.')}
      <div class="section"><div class="page-head"><h3>دفعات ${monthName(month)}</h3>
          ${monthPays.length ? html`<button class="btn btn-sm" data-csv type="button">⬇ CSV</button>` : ''}</div>
        ${monthPays.length ? html`<div class="table-wrap"><table class="data">
          <thead><tr><th>التاريخ</th><th>الموظف</th><th>النوع</th><th>المبلغ</th><th>من الصندوق</th><th>ملاحظة</th><th></th></tr></thead>
          <tbody>${monthPays.map((p) => html`<tr data-pay-id="${p.id}">
            <td class="num" style="font-size:12px">${fmtDateTime(p.paid_at)}</td>
            <td>${staff.find((s) => s.id === p.employee_id)?.name ?? '—'}</td>
            <td>${KINDS[p.kind]}</td><td class="num">${money(p.amount)}</td><td>${p.from_drawer ? 'نعم' : '—'}</td>
            <td class="wrap">${p.voided_at ? html`<span class="badge badge-danger">ملغاة</span> ${p.void_reason}` : p.note || ''}</td>
            <td>${p.voided_at ? '' : html`<button class="btn btn-sm btn-danger" data-void type="button">إلغاء</button>`}</td></tr>`)}
          </tbody></table></div>` : emptyTpl('لا توجد دفعات بهالشهر')}
      </div>`);
  }

  /** إضافة أو تعديل موظف. حساب دخوله بينعمل بنفس الخطوة حسب وظيفته */
  function empForm(s = null) {
    let current = s;   // إذا انحفظ الموظف وفشل حساب الدخول، المحاولة التانية بتعدّل نفس الموظف
    const hasLogin = !!s?.account_id;
    const free = accounts.filter((a) => a.id === s?.account_id || (a.active && !staff.some((x) => x.account_id === a.id)));
    const m = openModal(s ? `تعديل — ${s.name}` : 'موظف جديد', html`
      <form novalidate autocomplete="off">
        <div class="field"><label for="m-name">الاسم</label><input class="input" id="m-name" name="name" maxlength="60" value="${s?.name ?? ''}" required></div>
        <div class="field"><label for="m-job">الوظيفة</label><select class="input" id="m-job" name="job">
          <option value="">-- اختر --</option>
          ${[...new Set([...Object.keys(JOBS), s?.job].filter(Boolean))].map((j) => html`<option value="${j}" ${s?.job === j ? html`selected` : ''}>${j}</option>`)}</select></div>
        ${hasLogin ? html`<p class="muted" style="font-size:13px;margin-bottom:10px">✓ إله حساب دخول. تغيير رمزه من زر «رمز الدخول»، وكلمة سر الكاشير من «حسابات الدخول».</p>` : html`
          <fieldset class="duties hidden" data-login="email"><legend>دخوله على صفحة الكاشير</legend>
            <div class="field"><label for="m-email">البريد الإلكتروني</label><input class="input" id="m-email" name="email" type="email" dir="ltr" maxlength="254" autocomplete="off"></div>
            <div class="field"><label for="m-pass">كلمة السر (8 أحرف على الأقل)</label><input class="input" id="m-pass" name="password" type="text" dir="ltr" maxlength="72" autocomplete="off"></div>
          </fieldset>
          <fieldset class="duties hidden" data-login="pin"><legend data-pin-title>رمز دخوله</legend>
            <div class="field"><label for="m-pin">رمز PIN (٦ أرقام)</label>
              <div class="row"><input class="input num" id="m-pin" name="pin" inputmode="numeric" maxlength="6" dir="ltr" autocomplete="off" style="flex:1">
              <button class="btn btn-sm" type="button" data-gen>🎲 ولّد</button></div></div>
          </fieldset>`}
        <div class="field"><label for="m-period">موعد القبض</label><select class="input" id="m-period" name="pay_period">
          ${Object.entries(PERIODS).map(([k, v]) => html`<option value="${k}" ${periodOf(s || {}) === k ? html`selected` : ''}>${v}</option>`)}</select></div>
        <div class="field"><label for="m-salary" data-salary-label></label><input class="input num" id="m-salary" name="salary" type="number" min="0" step="1" inputmode="numeric" value="${s?.salary ?? ''}" required></div>
        <div class="field" data-day="monthly"><label for="m-day">يوم القبض من كل شهر (1 – 31)</label><input class="input num" id="m-day" name="pay_day" type="number" min="1" max="31" step="1" inputmode="numeric" value="${s?.pay_day ?? 1}"></div>
        <div class="field" data-day="weekly"><label for="m-week">يوم القبض من كل أسبوع</label><select class="input" id="m-week" name="week_day">
          ${WEEKDAYS.map((w, i) => html`<option value="${i + 1}" ${(periodOf(s || {}) === 'weekly' ? s.pay_day : 6) === i + 1 ? html`selected` : ''}>${w}</option>`)}</select></div>
        <details class="more" ${s ? html`open` : ''}><summary>تفاصيل إضافية (اختياري)</summary>
          <div class="field"><label for="m-phone">رقم الجوال</label><input class="input" id="m-phone" name="phone" maxlength="20" inputmode="tel" dir="ltr" value="${s?.phone ?? ''}"></div>
          <div class="field"><label for="m-hours">مواعيد الدوام وتسليم الوردية</label><input class="input" id="m-hours" name="shift_hours" maxlength="60" value="${s?.shift_hours ?? ''}" placeholder="مثال: 9 صباحًا – 4 عصرًا (التسليم 4)"></div>
          <div class="field"><label for="m-hired">تاريخ بدء العمل</label><input class="input" id="m-hired" name="hired_at" type="date" value="${s?.hired_at ?? ''}"></div>
          <div class="field"><label for="m-note">ملاحظة</label><input class="input" id="m-note" name="note" maxlength="200" value="${s?.note ?? ''}"></div>
          <fieldset class="duties"><legend>بتوصله إشعارات:</legend>
            <label class="check"><input type="checkbox" name="recv_waiter" ${s?.recv_waiter ? html`checked` : ''}> 🙋 نداء الكرسون</label>
            <label class="check"><input type="checkbox" name="recv_charcoal" ${s?.recv_charcoal ? html`checked` : ''}> 🔥 طلب تغيير الفحم</label>
          </fieldset>
          <div class="field"><label for="m-account">ربط بحساب دخول موجود</label>
            <select class="input" id="m-account" name="account_id"><option value="">${s?.account_id ? 'فك الربط' : 'لا'}</option>
            ${free.map((a) => html`<option value="${a.id}" ${s?.account_id === a.id ? html`selected` : ''}>${a.full_name} — ${ROLE_LABELS[a.role]}</option>`)}</select></div>
        </details>
        ${s ? html`<label class="check" style="margin-bottom:10px"><input type="checkbox" name="active" ${s.active ? html`checked` : ''}> على رأس عمله</label>` : ''}
        <p class="form-error" role="alert"></p>
        <button class="btn btn-gold" type="submit">حفظ</button>
      </form>`);
    const f = $('form', m.body);
    const err = $('.form-error', f);
    // حقول الدخول بتظهر حسب الوظيفة (وبتختفي إذا اختار حساباً موجوداً)
    const syncLogin = () => {
      const kind = f.account_id.value ? null : loginKind(f.job.value);
      f.querySelectorAll('[data-login]').forEach((x) => x.classList.toggle('hidden', x.dataset.login !== kind));
      const title = $('[data-pin-title]', f);
      if (title) title.textContent = `رمز دخوله على ${loginPage(f.job.value)}`;
    };
    f.job.addEventListener('change', () => {
      const duty = JOBS[f.job.value];
      if (duty) [f.recv_waiter.checked, f.recv_charcoal.checked] = duty;
      syncLogin();
    });
    f.account_id.addEventListener('change', syncLogin);
    f.querySelector('[data-gen]')?.addEventListener('click', () => { f.elements.pin.value = randomPin(); });
    syncLogin();
    const syncPeriod = () => {
      const p = f.pay_period.value;
      $('[data-salary-label]', f).textContent = `${SALARY_LABEL[p]} (${ctx.settings.currency})`;
      f.querySelectorAll('[data-day]').forEach((x) => x.classList.toggle('hidden', x.dataset.day !== p));
    };
    f.pay_period.addEventListener('change', syncPeriod);
    syncPeriod();

    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(f);
      const salary = intOr(d.salary);
      const day = d.pay_period === 'weekly' ? intOr(d.week_day) : d.pay_period === 'daily' ? 1 : intOr(d.pay_day);
      const fail = (t) => { err.textContent = t; };
      if (!d.name.trim()) return fail('الاسم مطلوب.');
      if (!current && !d.job) return fail('اختر الوظيفة.');
      if (salary === null || salary < 0) return fail('اكتب الأجر (رقم صحيح).');
      if (day === null || day < 1 || day > 31) return fail('يوم القبض بين 1 و 31.');
      const kind = hasLogin || d.account_id ? null : loginKind(d.job);
      const email = (d.email || '').trim(), password = d.password || '', pin = (d.pin || '').trim();
      // للموظف الجديد حساب الدخول مطلوب، وللقديم بينعمل بس إذا تعبّت خاناته
      const wantEmail = kind === 'email' && (!s || email || password);
      const wantPin = kind === 'pin' && (!s || pin);
      if (wantEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('اكتب بريد الكاشير بشكل صحيح.');
      if (wantEmail && password.length < 8) return fail('كلمة السر 8 أحرف على الأقل.');
      if (wantPin && !/^\d{6}$/.test(pin)) return fail('اكتب رمز الدخول (٦ أرقام) أو اضغط «ولّد».');
      const text = (v) => (v || '').trim() || null;
      const row = { name: d.name.trim(), job: text(d.job), phone: text(d.phone), shift_hours: text(d.shift_hours), salary, pay_period: d.pay_period, pay_day: day, hired_at: d.hired_at || null, note: text(d.note) };
      Object.assign(row, { recv_waiter: !!d.recv_waiter, recv_charcoal: !!d.recv_charcoal });
      if (d.account_id || s) row.account_id = d.account_id || null;
      if (s) row.active = !!d.active;
      fail('');
      return withBusy(f.querySelector('[type=submit]'), async () => {
        let newAccount = null;
        if (wantEmail) {
          // الحساب أولاً: إذا البريد مستعمل ما بينحفظ شي
          const made = await invoke('manage-staff', { action: 'create', full_name: row.name, email, password, role: 'cashier' });
          if (made.error) return fail(made.error);
          newAccount = made.data.id;
          row.account_id = newAccount;
        }
        const q = current ? sb.from('employees').update(row).eq('id', current.id) : sb.from('employees').insert(row);
        const { data, error } = await q.select('id').single();
        if (error) {
          if (newAccount) await invoke('manage-staff', { action: 'delete', user_id: newAccount });
          return fail(error.code === '23505' ? 'هالحساب مربوط بموظف تاني.' : error.code === 'PGRST204' ? 'القاعدة بدها ملف التحديث dd_0018.' : errMsg(error));
        }
        current = { id: data.id };
        if (wantPin) {
          const made = await invoke('pin-login', { action: 'set', employee_id: data.id, pin });
          if (made.error) { load(); return fail(`انحفظ الموظف، بس رمز الدخول لأ: ${made.error} عدّل الرمز واحفظ.`); }
        }
        m.close();
        toast(wantEmail || wantPin ? `انحفظ. ${row.name} بيدخل على ${loginPage(row.job)}` : 'تم الحفظ', 'success', 5000);
        return load();
      });
    });
  }

  async function payForm(s) {
    await ctx.refreshShift?.();
    const a = account(s);
    const m = openModal(`دفعة — ${s.name}`, html`
      <p class="muted" style="margin-bottom:10px">${PERIODS[periodOf(s)]} · ${isNow() ? NOW_LABEL[periodOf(s)] : monthName(month)} · الباقي: <b class="num">${money(a.left)}</b></p>
      <form novalidate>
        <div class="field"><label for="p-kind">النوع</label><select class="input" id="p-kind" name="kind">
          ${Object.entries(KINDS).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select></div>
        <div class="field"><label for="p-amount">المبلغ (${ctx.settings.currency})</label><input class="input num" id="p-amount" name="amount" type="number" min="1" step="1" inputmode="numeric" value="${a.left > 0 ? a.left : ''}" required></div>
        <div class="field"><label for="p-note">ملاحظة</label><input class="input" id="p-note" name="note" maxlength="200"></div>
        <label class="check" data-drawer style="margin-bottom:10px"><input type="checkbox" name="from_drawer" ${ctx.shift ? '' : html`disabled`}> من صندوق الوردية الحالية</label>
        <p class="muted" style="font-size:12px;margin-bottom:10px">الراتب والسلفة والمكافأة بتنزل بالمصاريف تلقائياً. «الخصم» بينقص المستحق بس.</p>
        <p class="form-error" role="alert"></p>
        <button class="btn btn-gold" type="submit">تسجيل</button>
      </form>`);
    const f = $('form', m.body);
    const err = $('.form-error', f);
    const payKey = crypto.randomUUID();   // ضعف النت: إعادة الإرسال ما بتسجّل الدفعة مرتين
    f.kind.addEventListener('change', () => {
      $('[data-drawer]', f).classList.toggle('hidden', f.kind.value === 'deduction');
      f.amount.value = f.kind.value === 'salary' && a.left > 0 ? a.left : '';
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(f);
      const amount = intOr(d.amount);
      if (!amount || amount <= 0) { err.textContent = 'اكتب مبلغاً صحيحاً.'; return; }
      if (['salary', 'advance'].includes(d.kind) && amount > a.left) { err.textContent = `المبلغ أكبر من الباقي (${money(a.left)}). الزيادة سجّلها «مكافأة».`; return; }
      await withBusy(f.querySelector('[type=submit]'), async () => {
        const { error } = await sb.rpc('pay_employee_once', { p_key: payKey, p_employee_id: s.id, p_kind: d.kind, p_amount: amount, p_from_drawer: !!d.from_drawer, p_note: d.note || null, p_date: isNow() ? null : refDate() });
        if (error) { err.textContent = error.code === 'PGRST202' ? 'القاعدة بدها ملف التحديث dd_0018.' : errMsg(error); return; }
        m.close(); toast('تم التسجيل', 'success'); ctx.refreshShift?.(); load();
      });
    });
  }

  /** استدعاء دالة على السيرفر: بيرجع البيانات أو رسالة الخطأ العربية */
  async function invoke(name, body) {
    const { data, error } = await sb.functions.invoke(name, { body });
    if (!error) return { data };
    try { return { error: (await error.context.json()).error }; } catch { return { error: 'تعذّر الاتصال. حاول مرة أخرى.' }; }
  }
  const pinCall = async (body) => (await invoke('pin-login', body)).error ?? null;
  function pinForm(s) {
    const has = pinned.includes(s.id);
    const m = openModal(`رمز الدخول — ${s.name}`, html`
      <form novalidate autocomplete="off">
        <p class="muted" style="margin-bottom:10px">بيدخل فيه بدون إيميل (المطبخ على شاشة المطبخ، والكرسون والأراكيل على تطبيق الصالة). اكتب ٦ أرقام أو ولّد رمز، وعطيه ياه.</p>
        <div class="field"><label for="pin-new">${has ? 'الرمز الجديد' : 'الرمز'} (٦ أرقام)</label>
          <input class="input num" id="pin-new" name="pin" inputmode="numeric" maxlength="6" dir="ltr" autocomplete="off"></div>
        <p class="form-error" role="alert"></p>
        <div class="row"><button class="btn btn-gold" type="submit">حفظ الرمز</button>
          <button class="btn" type="button" data-gen>🎲 ولّد رمز</button>
          ${has ? html`<button class="btn btn-danger" type="button" data-remove>إلغاء دخوله</button>` : ''}</div>
        <p class="muted" style="font-size:12px;margin-top:10px">صفحة الدخول: <span dir="ltr">${new URL(s.recv_waiter || s.recv_charcoal ? 'waiter.html' : 'kitchen.html', location.href).href}</span></p>
      </form>`);
    const f = $('form', m.body);
    const err = $('.form-error', f);
    f.querySelector('[data-gen]').onclick = () => { f.pin.value = randomPin(); };
    f.querySelector('[data-remove]')?.addEventListener('click', async (e) => {
      await withBusy(e.currentTarget, async () => {
        const msg = await pinCall({ action: 'remove', employee_id: s.id });
        if (msg) { err.textContent = msg; return; }
        m.close(); toast('انلغى دخوله', 'success'); load();
      });
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const pin = f.pin.value.trim();
      if (!/^\d{6}$/.test(pin)) { err.textContent = 'اكتب ٦ أرقام.'; return; }
      await withBusy(f.querySelector('[type=submit]'), async () => {
        const msg = await pinCall({ action: 'set', employee_id: s.id, pin });
        if (msg) { err.textContent = msg; return; }
        m.close(); toast(`انحفظ رمز ${s.name}`, 'success'); load();
      });
    });
  }

  /** حذف موظف: بيتوقّف حساب دخوله كمان، ودفعات رواتبه بتضل محفوظة */
  async function removeEmployee(s, btn) {
    const paid = pays.some((x) => x.employee_id === s.id);
    const login = accounts.find((a) => a.id === s.account_id);
    const note = [paid ? 'دفعات رواتبه بتضل محفوظة بالسجلات.' : '', login && login.role !== 'manager' ? 'وبيتوقّف دخوله على النظام.' : ''].join(' ');
    if (!(await confirmDialog(`حذف الموظف «${s.name}»؟ ${note}`, { danger: true, okLabel: 'حذف' }))) return;
    await withBusy(btn, async () => {
      const { error } = await sb.rpc('delete_employee', { p_id: s.id });
      if (error) { toast(error.code === 'PGRST202' ? 'القاعدة بدها ملف التحديث dd_0016.' : errMsg(error), 'error', 6000); return; }
      // الموظف المخفي ما لازم يضل حاجز حساب الدخول عن موظف تاني
      if (paid && s.account_id) await sb.from('employees').update({ account_id: null }).eq('id', s.id);
      let warn = null;
      if (login && login.role !== 'manager' && login.active) {
        const res = login.role === 'cashier'
          ? await invoke('manage-staff', { action: 'set_active', user_id: login.id, active: false })
          : await invoke('pin-login', { action: 'remove', account_id: login.id });
        warn = res.error;
      }
      if (warn) toast(`انحذف الموظف، بس دخوله لسا شغّال: ${warn} أوقفه من «حسابات الدخول».`, 'error', 9000);
      else toast(`انحذف «${s.name}»`, 'success');
      await load();
    });
  }

  el.addEventListener('change', (e) => {
    if (e.target.id === 'emp-month' && e.target.value) { month = e.target.value; render(); }
    if (e.target.matches('[data-emp-sort]')) { sortBy = e.target.value; try { localStorage.setItem('ddpro-emp-sort', sortBy); } catch { /* تجاهل */ } render(); }
  });
  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-retry]')) return load();
    if (e.target.closest('[data-add]')) return empForm();
    const tl = e.target.closest('[data-team-link]');
    if (tl) return withBusy(tl, teamLink);
    const pf = e.target.closest('[data-period]');
    if (pf) { period = pf.dataset.period; return render(); }
    if (e.target.closest('[data-csv]')) {
      return downloadCSV(`dailydose-salaries-${month}.csv`, [['التاريخ', 'الموظف', 'النوع', 'المبلغ', 'ملاحظة', 'ملغاة'],
        ...pays.filter((x) => x.month === month).map((p) => [fmtDateTime(p.paid_at), staff.find((s) => s.id === p.employee_id)?.name ?? '', KINDS[p.kind], Number(p.amount), p.note ?? '', p.voided_at ? p.void_reason : ''])]);
    }
    const v = e.target.closest('[data-void]');
    if (v) {
      const id = Number(v.closest('[data-pay-id]').dataset.payId);
      const reason = await askReason('إلغاء الدفعة', 'سبب الإلغاء');
      if (!reason) return;
      const { error } = await sb.rpc('void_salary', { p_id: id, p_reason: reason });
      if (error) return toast(errMsg(error), 'error', 6000);
      toast('تم إلغاء الدفعة', 'success'); ctx.refreshShift?.(); return load();
    }
    const row = e.target.closest('[data-id]');
    if (!row) return;
    const s = staff.find((x) => x.id === Number(row.dataset.id));
    if (e.target.closest('[data-edit]')) return empForm(s);
    if (e.target.closest('[data-emp-del]')) return removeEmployee(s, e.target.closest('[data-emp-del]'));
    if (e.target.closest('[data-pin]')) return pinForm(s);
    if (e.target.closest('[data-pay]')) return payForm(s);
  });

  setHTML(el, loadingTpl());
  load();
}
