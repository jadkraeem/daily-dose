// حسابات الدخول: صاحب المحل والكاشير بإيميل وكلمة سر · العمال (مطبخ، كرسون، أراكيل) برمز PIN
// الكاشير بيشوف ويدير العمال برمز بس
import {
  sb, html, setHTML, $, toast, errMsg, withBusy, confirmDialog, openModal, formData, ROLE_LABELS,
} from '../common.js?v=192';
import { loadingTpl, errorTpl, emptyTpl } from './util.js?v=192';

const PIN_ROLES = ['kitchen', 'waiter', 'shisha'];

/** استدعاء دالة على السيرفر وإرجاع رسالة الخطأ العربية */
async function call(name, body) {
  const { error } = await sb.functions.invoke(name, { body });
  if (!error) return null;
  try { return (await error.context.json()).error; } catch { return 'تعذّر الاتصال بالخدمة. تحقق من الإنترنت وحاول مرة أخرى.'; }
}
const randomPin = () => String((crypto.getRandomValues(new Uint32Array(1))[0] % 900000) + 100000);
const options = (list, sel) => html`${list.map((k) => html`<option value="${k}" ${sel === k ? html`selected` : ''}>${ROLE_LABELS[k]}</option>`)}`;
const pinField = html`<div class="field"><label for="pin-new">رمز الدخول (٦ أرقام)</label>
  <div class="row"><input class="input num" id="pin-new" name="pin" inputmode="numeric" maxlength="6" dir="ltr" autocomplete="off" style="flex:1">
  <button class="btn btn-sm" type="button" data-gen>🎲 ولّد</button></div></div>`;

export function mount(el, ctx) {
  const M = ctx.isManager;
  const me = ctx.profile.id;
  let admins = [];
  let workers = [];

  async function load() {
    const [w, a] = await Promise.all([
      sb.rpc('pin_accounts'),
      M ? sb.from('profiles').select('id, full_name, role, active, email, created_at').in('role', ['manager', 'cashier']).order('created_at') : Promise.resolve({ data: [] }),
    ]);
    if (a.error) { setHTML(el, errorTpl(a.error)); return; }
    admins = a.data;
    workers = w.data || [];
    render(w.error);
  }

  const badge = (s) => (s.active ? html`<span class="badge badge-ok">فعّال</span>` : html`<span class="badge badge-danger">موقوف</span>`);

  function render(workerError) {
    setHTML(el, html`
      ${M ? html`<div class="page-head"><h2>حسابات الإيميل</h2><button class="btn btn-gold" data-add-admin type="button">+ كاشير</button></div>
        <p class="muted" style="margin-bottom:12px">صاحب المحل والكاشير بس بيدخلوا بإيميل وكلمة سر.</p>
        <div class="table-wrap section"><table class="data">
          <thead><tr><th>الاسم</th><th>البريد</th><th>الدور</th><th>الحالة</th><th></th></tr></thead>
          <tbody>${admins.map((s) => html`<tr data-admin="${s.id}">
            <td><b>${s.full_name}</b>${s.id === me ? html` <span class="badge badge-gold">أنت</span>` : ''}</td>
            <td dir="ltr" style="text-align:end">${s.email ?? '—'}</td><td>${ROLE_LABELS[s.role]}</td><td>${badge(s)}</td>
            <td><div class="row">
              <button class="btn btn-sm" data-edit type="button">تعديل</button>
              <button class="btn btn-sm" data-pass type="button">كلمة المرور</button>
              ${s.id !== me ? html`<button class="btn btn-sm ${s.active ? 'btn-danger' : 'btn-ok'}" data-toggle type="button">${s.active ? 'تعطيل' : 'تفعيل'}</button>
                <button class="btn btn-sm btn-danger" data-del type="button">حذف</button>` : ''}
            </div></td></tr>`)}</tbody></table></div>` : ''}

      <div class="page-head"><h2>العمال (دخول برمز PIN)</h2><button class="btn btn-gold" data-add-worker type="button">+ عامل</button></div>
      <p class="muted" style="margin-bottom:12px"><b>مطبخ</b> بيدخل على شاشة المطبخ · <b>كرسون</b> و<b>مسؤول أراكيل</b> على تطبيق الصالة. الرمز لفتح الحساب أول مرة: بعدها يسجّل العامل رقمه أو بريده ويضع رمزه السري، وتجد بياناته في «الدوام والدخول».</p>
      ${workerError ? errorTpl(workerError) : workers.length ? html`<div class="cards">${workers.map((w) => html`
        <article class="tile ${w.active ? '' : 'off'}" data-worker="${w.id}">
          <header><b>${w.full_name}</b>${badge(w)}</header>
          <p>${ROLE_LABELS[w.role]} · ${w.registered ? 'فتح حسابه' : w.has_pin ? 'لديه رمز ولم يفتح حسابه بعد' : html`<span class="muted">بدون رمز</span>`}</p>
          <footer>
            <button class="btn btn-sm btn-gold" data-pin type="button">${w.has_pin ? 'رمز جديد' : 'تعيين رمز'}</button>
            ${w.has_pin || w.active ? html`<button class="btn btn-sm ${w.active ? 'btn-red' : 'btn-ok'}" data-wtoggle type="button">${w.active ? 'إيقاف دخوله' : 'تفعيل'}</button>` : ''}
            ${M ? html`<button class="btn btn-sm btn-soft" data-wedit type="button">تعديل</button><button class="btn btn-sm btn-red" data-wdel type="button">حذف</button>` : ''}
          </footer></article>`)}</div>` : emptyTpl('لا يوجد عمال برمز', 'اضغط «+ عامل» واكتب اسمه ووظيفته ورمزه.')}
      <p class="muted" style="font-size:12px">صفحة المطبخ: <span dir="ltr">${new URL('kitchen.html', location.href).href}</span><br>
        صفحة الصالة: <span dir="ltr">${new URL('waiter.html', location.href).href}</span></p>`);
  }

  function formModal(title, bodyTpl, submit) {
    const m = openModal(title, html`<form novalidate autocomplete="off">${bodyTpl}<p class="form-error" role="alert"></p><button class="btn btn-gold" type="submit">حفظ</button></form>`);
    const f = $('form', m.body);
    f.querySelector('[data-gen]')?.addEventListener('click', () => { f.elements.pin.value = randomPin(); });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      await withBusy(f.querySelector('[type=submit]'), async () => {
        const msg = await submit(formData(f));
        if (msg) { $('.form-error', f).textContent = msg; return; }
        m.close(); toast('تم الحفظ', 'success'); load();
      });
    });
  }
  const checkPin = (pin) => (/^\d{6}$/.test(String(pin || '').trim()) ? null : 'اكتب ٦ أرقام.');

  const addWorker = () => formModal('عامل جديد', html`
    <div class="field"><label for="w-name">الاسم</label><input class="input" id="w-name" name="name" maxlength="80"></div>
    <div class="field"><label for="w-role">الوظيفة</label><select class="input" id="w-role" name="role">${options(PIN_ROLES, 'waiter')}</select></div>
    ${pinField}`,
    (d) => (!d.name.trim() ? 'الاسم مطلوب.' : checkPin(d.pin) || call('pin-login', { action: 'create', name: d.name.trim(), role: d.role, pin: d.pin.trim() })));

  const setPin = (w) => formModal(`رمز الدخول — ${w.full_name}`, html`<p class="muted" style="margin-bottom:10px">${w.registered ? 'يُلغى حسابه الحالي ورمزه السري وبصمته، ويفتح حسابه من جديد بهذا الرمز.' : 'يتوقف الرمز السابق. أعطه الرمز الجديد ليفتح حسابه.'}</p>${pinField}`,
    (d) => checkPin(d.pin) || call('pin-login', { action: 'set', account_id: w.id, pin: d.pin.trim() }));

  async function update(id, row) {
    const { error } = await sb.from('profiles').update(row).eq('id', id);
    return error ? errMsg(error) : null;
  }

  const addAdmin = () => formModal('حساب بإيميل', html`
    <div class="field"><label for="s-name">الاسم</label><input class="input" id="s-name" name="full_name" maxlength="80"></div>
    <div class="field"><label for="s-role">الدور</label><select class="input" id="s-role" name="role">${options(['cashier', 'manager'], 'cashier')}</select></div>
    <div class="field"><label for="s-email">البريد الإلكتروني</label><input class="input" id="s-email" name="email" type="email" dir="ltr" autocomplete="off"></div>
    <div class="field"><label for="s-pass">كلمة المرور (8 أحرف على الأقل)</label><input class="input" id="s-pass" name="password" type="password" dir="ltr" maxlength="72" autocomplete="new-password"></div>`,
    (d) => {
      if (!d.full_name.trim()) return 'الاسم مطلوب.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) return 'البريد الإلكتروني غير صالح.';
      if (d.password.length < 8) return 'كلمة المرور 8 أحرف على الأقل.';
      return call('manage-staff', { action: 'create', full_name: d.full_name.trim(), email: d.email.trim(), password: d.password, role: d.role });
    });

  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-retry]')) return load();
    if (e.target.closest('[data-add-worker]')) return addWorker();
    if (e.target.closest('[data-add-admin]')) return addAdmin();

    const wc = e.target.closest('[data-worker]');
    if (wc) {
      const w = workers.find((x) => x.id === wc.dataset.worker);
      if (e.target.closest('[data-pin]')) return setPin(w);
      const tg = e.target.closest('[data-wtoggle]');
      if (tg) {
        if (w.active && !(await confirmDialog(`إيقاف دخول ${w.full_name}؟`, { danger: true, okLabel: 'إيقاف' }))) return undefined;
        return withBusy(tg, async () => {
          const msg = await call('pin-login', { action: 'toggle', account_id: w.id, active: !w.active });
          if (msg) toast(msg, 'error', 6000); else toast(w.active ? 'توقّف دخوله' : 'تفعّل', 'success');
          load();
        });
      }
      if (e.target.closest('[data-wedit]')) {
        return formModal(`تعديل — ${w.full_name}`, html`
          <div class="field"><label for="e-name">الاسم</label><input class="input" id="e-name" name="full_name" maxlength="80" value="${w.full_name}"></div>
          <div class="field"><label for="e-role">الوظيفة</label><select class="input" id="e-role" name="role">${options(PIN_ROLES, w.role)}</select></div>`,
          (d) => (!d.full_name.trim() ? 'الاسم مطلوب.' : update(w.id, { full_name: d.full_name.trim(), role: d.role })));
      }
      if (e.target.closest('[data-wdel]')) {
        if (!(await confirmDialog(`حذف حساب ${w.full_name} نهائياً؟`, { danger: true, okLabel: 'حذف' }))) return undefined;
        const msg = await call('manage-staff', { action: 'delete', user_id: w.id });
        if (msg) toast(msg, 'error', 6000); else toast('انحذف', 'success');
        return load();
      }
      return undefined;
    }

    const row = e.target.closest('[data-admin]');
    if (!row) return undefined;
    const s = admins.find((x) => x.id === row.dataset.admin);
    if (e.target.closest('[data-edit]')) {
      return formModal(`تعديل — ${s.full_name}`, html`
        <div class="field"><label for="a-name">الاسم</label><input class="input" id="a-name" name="full_name" maxlength="80" value="${s.full_name}"></div>
        <div class="field"><label for="a-role">الدور</label><select class="input" id="a-role" name="role">${options(['manager', 'cashier'], s.role)}</select></div>
        ${s.id === me ? html`<p class="muted" style="font-size:13px;margin-bottom:10px">تنبيه: إذا غيّرت دورك من «صاحب المحل» بتخسر صلاحيات الإدارة فوراً.</p>` : ''}`,
        async (d) => {
          if (!d.full_name.trim()) return 'الاسم مطلوب.';
          const msg = await update(s.id, { full_name: d.full_name.trim(), role: d.role });
          if (!msg && s.id === me && d.role !== 'manager') location.reload();
          return msg;
        });
    }
    if (e.target.closest('[data-pass]')) {
      return formModal(`كلمة مرور جديدة — ${s.full_name}`, html`<div class="field"><label for="p-new">كلمة المرور الجديدة (8 أحرف على الأقل)</label>
        <input class="input" id="p-new" name="password" type="password" dir="ltr" maxlength="72" autocomplete="new-password"></div>`,
        (d) => (d.password.length < 8 ? 'كلمة المرور 8 أحرف على الأقل.' : call('manage-staff', { action: 'set_password', user_id: s.id, password: d.password })));
    }
    const tgl = e.target.closest('[data-toggle]');
    if (tgl) {
      if (s.active && !(await confirmDialog(`تعطيل حساب ${s.full_name}؟`, { danger: true, okLabel: 'تعطيل' }))) return undefined;
      return withBusy(tgl, async () => {
        const msg = await call('manage-staff', { action: 'set_active', user_id: s.id, active: !s.active });
        if (msg) toast(msg, 'error', 6000); else toast('تم', 'success');
        load();
      });
    }
    if (e.target.closest('[data-del]')) {
      if (!(await confirmDialog(`حذف حساب ${s.full_name} نهائياً؟ الطلبات السابقة بتبقى.`, { danger: true, okLabel: 'حذف نهائي' }))) return undefined;
      const msg = await call('manage-staff', { action: 'delete', user_id: s.id });
      if (msg) toast(msg, 'error', 6000); else toast('انحذف', 'success');
      return load();
    }
    return undefined;
  });

  setHTML(el, loadingTpl());
  load();
}
