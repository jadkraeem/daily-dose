// الموظفون والرواتب (صاحب المحل): بيانات الموظف، يوم القبض، السلف والمكافآت والخصومات
import { sb, html, setHTML, $, money, fmtNum, fmtDateTime, errMsg, toast, withBusy, openModal, formData, todayYMD, downloadCSV, ROLE_LABELS } from '../common.js';
import { loadingTpl, errorTpl, emptyTpl, intOr } from './util.js';
import { askReason } from './reason.js';

const KINDS = { salary: 'راتب', advance: 'سلفة', bonus: 'مكافأة', deduction: 'خصم' };
// الوظيفة بتحدد تلقائيًا شو بيوصله (وبتقدر تغيّره بإيدك)
const JOBS = { 'كرسون': [true, false], 'مسؤول أراكيل': [false, true], 'كرسون وأراكيل': [true, true], 'كاشير': [false, false], 'باريستا': [false, false], 'مطبخ': [false, false], 'عامل': [false, false] };
const dutyText = (e) => [e.recv_waiter && '🙋 كرسون', e.recv_charcoal && '🔥 فحم'].filter(Boolean).join(' · ');
const monthName = (m) => new Intl.DateTimeFormat('ar-SY-u-nu-latn', { month: 'long', year: 'numeric' }).format(new Date(`${m}-15T12:00:00`));
const pad = (n) => String(n).padStart(2, '0');
/** موعد قبض راتب شهر معيّن: آخر يوم بالشهر إذا كان يوم القبض أكبر منه */
function dueDate(month, payDay) {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${pad(Math.min(payDay, new Date(y, m, 0).getDate()))}`;
}
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

export function mount(el, ctx) {
  let staff = [];
  let pays = [];
  let accounts = [];
  let pinned = [];   // أرقام الموظفين اللي إلهم رمز دخول
  let month = todayYMD().slice(0, 7);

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

  /** حساب شهر الموظف: المستحق = الراتب + المكافآت − الخصومات، والباقي = المستحق − (السلف + المدفوع) */
  function account(emp) {
    const mine = pays.filter((x) => x.employee_id === emp.id && x.month === month && !x.voided_at);
    const sum = (k) => mine.filter((x) => x.kind === k).reduce((a, x) => a + Number(x.amount), 0);
    const [salary, advance, bonus, deduction] = ['salary', 'advance', 'bonus', 'deduction'].map(sum);
    const due = emp.salary + bonus - deduction;
    return { salary, advance, bonus, deduction, due, paid: salary + advance, left: due - salary - advance };
  }

  function dueBadge(emp, a) {
    if (!emp.active) return html`<span class="badge">متوقف</span>`;
    if (a.left <= 0) return html`<span class="badge badge-ok">مقبوض ✓</span>`;
    const d = daysBetween(todayYMD(), dueDate(month, emp.pay_day));
    if (d < 0) return html`<span class="badge badge-danger">متأخر ${-d} يوم</span>`;
    if (d === 0) return html`<span class="badge badge-warn">القبض اليوم</span>`;
    return html`<span class="badge ${d <= 3 ? 'badge-warn' : ''}">بعد ${d} يوم</span>`;
  }

  function render() {
    const active = staff.filter((s) => s.active);
    const acc = new Map(staff.map((s) => [s.id, account(s)]));
    const total = active.reduce((a, s) => a + acc.get(s.id).due, 0);
    const paid = staff.reduce((a, s) => a + acc.get(s.id).paid, 0);
    const left = active.reduce((a, s) => a + Math.max(0, acc.get(s.id).left), 0);
    const soon = active.filter((s) => acc.get(s.id).left > 0 && daysBetween(todayYMD(), dueDate(month, s.pay_day)) <= 3);
    const monthPays = pays.filter((x) => x.month === month);
    setHTML(el, html`
      <div class="page-head"><h2>الموظفون والرواتب</h2>
        <div class="row">
          <label class="sr-only" for="emp-month">الشهر</label>
          <input class="input" type="month" id="emp-month" value="${month}" style="width:180px">
          <button class="btn btn-gold" data-add type="button">+ موظف</button>
        </div></div>
      <div class="kpis">
        <div class="kpi"><small>رواتب ${monthName(month)}</small><b>${money(total)}</b></div>
        <div class="kpi ok"><small>المدفوع (مع السلف)</small><b>${money(paid)}</b></div>
        <div class="kpi ${left ? 'warn' : 'ok'}"><small>الباقي للدفع</small><b>${money(left)}</b></div>
        <div class="kpi ${soon.length ? 'danger' : ''}"><small>قبضهم خلال 3 أيام أو متأخر</small><b class="num">${soon.length}</b></div>
      </div>
      ${staff.length ? html`<div class="table-wrap"><table class="data">
        <thead><tr><th>الموظف</th><th>الدوام</th><th>الراتب</th><th>سلف</th><th>مكافآت / خصم</th><th>الباقي</th><th>موعد القبض</th><th></th></tr></thead>
        <tbody>${staff.map((s) => { const a = acc.get(s.id); return html`<tr data-id="${s.id}">
          <td class="wrap"><b>${s.name}</b><div class="muted" style="font-size:12px">${[s.job, s.phone].filter(Boolean).join(' · ')}</div>
            ${dutyText(s) ? html`<div style="font-size:12px"><span class="badge ${s.account_id || pinned.includes(s.id) ? 'badge-ok' : 'badge-warn'}">${dutyText(s)}${pinned.includes(s.id) ? ' · 🔢 رمز مفعّل' : s.account_id ? '' : ' · بدون رمز دخول'}</span></div>` : ''}</td>
          <td class="wrap">${s.shift_hours || '—'}</td>
          <td class="num">${money(s.salary)}</td>
          <td class="num">${a.advance ? money(a.advance) : '—'}</td>
          <td class="num">${a.bonus ? `+${fmtNum(a.bonus)}` : ''} ${a.deduction ? `−${fmtNum(a.deduction)}` : ''}${!a.bonus && !a.deduction ? '—' : ''}</td>
          <td class="num"><b>${money(a.left)}</b></td>
          <td><div class="num" style="font-size:12px">${dueDate(month, s.pay_day)}</div>${dueBadge(s, a)}</td>
          <td><div class="row">
            ${s.active ? html`<button class="btn btn-sm btn-ok" data-pay type="button">دفعة</button>` : ''}
            ${s.active && (s.recv_waiter || s.recv_charcoal || ['مطبخ', 'باريستا'].includes(s.job)) ? html`<button class="btn btn-sm" data-pin type="button">🔢 رمز الدخول</button>` : ''}
            <button class="btn btn-sm" data-edit type="button">تعديل</button></div></td></tr>`; })}
        </tbody></table></div>` : emptyTpl('ما في موظفين بعد', 'أضف الموظف مع راتبه الشهري ويوم قبضه، والنظام بيذكّرك بالموعد.')}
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

  function empForm(s = null) {
    const m = openModal(s ? `تعديل — ${s.name}` : 'موظف جديد', html`
      <form novalidate>
        <div class="field"><label for="m-name">الاسم</label><input class="input" id="m-name" name="name" maxlength="60" value="${s?.name ?? ''}" required></div>
        <div class="field"><label for="m-job">الوظيفة</label><select class="input" id="m-job" name="job">
          <option value="">-- اختر --</option>
          ${[...new Set([...Object.keys(JOBS), s?.job].filter(Boolean))].map((j) => html`<option value="${j}" ${s?.job === j ? html`selected` : ''}>${j}</option>`)}</select></div>
        <div class="field"><label for="m-account">حساب الدخول المربوط فيه (لتوصله النداءات على موبايله)</label>
          <select class="input" id="m-account" name="account_id"><option value="">بدون حساب</option>
          ${accounts.filter((a) => a.id === s?.account_id || (a.active && !staff.some((x) => x.account_id === a.id))).map((a) => html`<option value="${a.id}" ${s?.account_id === a.id ? html`selected` : ''}>${a.full_name} — ${ROLE_LABELS[a.role]}</option>`)}</select></div>
        <fieldset class="duties"><legend>بتوصله إشعارات:</legend>
          <label class="check"><input type="checkbox" name="recv_waiter" ${s?.recv_waiter ? html`checked` : ''}> 🙋 نداء الكرسون</label>
          <label class="check"><input type="checkbox" name="recv_charcoal" ${s?.recv_charcoal ? html`checked` : ''}> 🔥 طلب تغيير الفحم</label>
        </fieldset>
        <div class="field"><label for="m-phone">رقم الجوال</label><input class="input" id="m-phone" name="phone" maxlength="20" inputmode="tel" dir="ltr" value="${s?.phone ?? ''}"></div>
        <div class="field"><label for="m-hours">مواعيد الدوام وتسليم الوردية</label><input class="input" id="m-hours" name="shift_hours" maxlength="60" value="${s?.shift_hours ?? ''}" placeholder="مثال: 9 صباحًا – 4 عصرًا (التسليم 4)"></div>
        <div class="field"><label for="m-salary">الراتب الشهري (${ctx.settings.currency})</label><input class="input num" id="m-salary" name="salary" type="number" min="0" step="1" inputmode="numeric" value="${s?.salary ?? ''}" required></div>
        <div class="field"><label for="m-day">يوم تسليم الراتب من كل شهر (1 – 31)</label><input class="input num" id="m-day" name="pay_day" type="number" min="1" max="31" step="1" inputmode="numeric" value="${s?.pay_day ?? 1}" required></div>
        <div class="field"><label for="m-hired">تاريخ بدء العمل (اختياري)</label><input class="input" id="m-hired" name="hired_at" type="date" value="${s?.hired_at ?? ''}"></div>
        <div class="field"><label for="m-note">ملاحظة</label><input class="input" id="m-note" name="note" maxlength="200" value="${s?.note ?? ''}"></div>
        ${s ? html`<label class="check" style="margin-bottom:10px"><input type="checkbox" name="active" ${s.active ? html`checked` : ''}> على رأس عمله</label>` : ''}
        <p class="form-error" role="alert"></p>
        <button class="btn btn-gold" type="submit">حفظ</button>
      </form>`);
    const f = $('form', m.body);
    const err = $('.form-error', f);
    f.job.addEventListener('change', () => {
      const duty = JOBS[f.job.value];
      if (duty) [f.recv_waiter.checked, f.recv_charcoal.checked] = duty;
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(f);
      const salary = intOr(d.salary), day = intOr(d.pay_day);
      if (!d.name.trim()) { err.textContent = 'الاسم مطلوب.'; return; }
      if (salary === null || salary < 0) { err.textContent = 'اكتب الراتب (رقم صحيح).'; return; }
      if (day === null || day < 1 || day > 31) { err.textContent = 'يوم القبض بين 1 و 31.'; return; }
      const text = (v) => (v || '').trim() || null;
      const row = { name: d.name.trim(), job: text(d.job), phone: text(d.phone), shift_hours: text(d.shift_hours), salary, pay_day: day, hired_at: d.hired_at || null, note: text(d.note) };
      Object.assign(row, { account_id: d.account_id || null, recv_waiter: !!d.recv_waiter, recv_charcoal: !!d.recv_charcoal });
      if (s) row.active = !!d.active;
      await withBusy(f.querySelector('[type=submit]'), async () => {
        const { error } = s ? await sb.from('employees').update(row).eq('id', s.id) : await sb.from('employees').insert(row);
        if (error) { err.textContent = error.code === '23505' ? 'هالحساب مربوط بموظف تاني.' : errMsg(error); return; }
        m.close(); toast('تم الحفظ', 'success'); load();
      });
    });
  }

  async function payForm(s) {
    await ctx.refreshShift?.();
    const a = account(s);
    const m = openModal(`دفعة — ${s.name}`, html`
      <p class="muted" style="margin-bottom:10px">${monthName(month)} · الباقي: <b class="num">${money(a.left)}</b></p>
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
        const { error } = await sb.rpc('pay_salary', { p_employee_id: s.id, p_month: month, p_kind: d.kind, p_amount: amount, p_from_drawer: !!d.from_drawer, p_note: d.note || null });
        if (error) { err.textContent = errMsg(error); return; }
        m.close(); toast('تم التسجيل', 'success'); ctx.refreshShift?.(); load();
      });
    });
  }

  async function pinCall(body) {
    const { error } = await sb.functions.invoke('pin-login', { body });
    if (!error) return null;
    try { return (await error.context.json()).error; } catch { return 'تعذّر الاتصال. حاول مرة أخرى.'; }
  }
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
    f.querySelector('[data-gen]').onclick = () => {
      f.pin.value = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000);
    };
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

  el.addEventListener('change', (e) => {
    if (e.target.id === 'emp-month' && e.target.value) { month = e.target.value; render(); }
  });
  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-retry]')) return load();
    if (e.target.closest('[data-add]')) return empForm();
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
    if (e.target.closest('[data-pin]')) return pinForm(s);
    if (e.target.closest('[data-pay]')) return payForm(s);
  });

  setHTML(el, loadingTpl());
  load();
}
