// المصاريف: تسجيل ومتابعة. صاحب المحل بيعدّل ويلغي فورًا، والكاشير بيبعت التعديل لموافقته (dd_0035)
import { sb, html, setHTML, $, money, fmtDateTime, errMsg, toast, toastError, withBusy, openModal, confirmDialog, formData, downloadCSV, addDays, dayStart } from '../common.js?v=171';
import { loadingTpl, errorTpl, emptyTpl, intOr } from './util.js?v=171';
import { presetRange, rangeBarTpl } from './reports.js?v=171';
import { askReason } from './reason.js?v=171';
import { PERIODS, NOW_LABEL } from '../pay.js?v=171';
import { isOffline, isNetworkError, markDown, enqueueExpense, pendingExpenses, withTimeout } from '../offline.js?v=171';

export const EXPENSE_CATS = {
  supplies: '🥛 مواد خام ومشتريات', salaries: '👥 رواتب وأجور', rent: '🏠 إيجار',
  utilities: '💡 فواتير (كهرباء، ماء، إنترنت)', maintenance: '🔧 صيانة', marketing: '📣 تسويق', other: '📌 أخرى',
};

export function mount(el, ctx) {
  let preset = 'today';
  let [from, to] = presetRange(preset);
  let rows = [];
  let pending = new Set();   // مصاريف إلها تعديل ناطر موافقة
  let offline = false;       // تعذّر تحميل المصاريف من السيرفر لانقطاع الإنترنت

  async function load() {
    setHTML(el, html`${rangeBarTpl(preset, from, to)}<div id="ex-body">${loadingTpl()}</div>`);
    const [ex, pr, rq] = await Promise.all([
      withTimeout(sb.from('expenses').select('*').gte('spent_at', dayStart(from).toISOString()).lt('spent_at', dayStart(to).toISOString())
        .order('spent_at', { ascending: false }).limit(1000)),
      withTimeout(sb.from('profiles').select('id, full_name')),
      withTimeout(sb.from('expense_requests').select('expense_id').eq('status', 'pending')),
    ]);
    const body = $('#ex-body', el);
    if (!body) return;
    offline = !!ex.error && isNetworkError(ex.error);
    if (ex.error && !offline) { setHTML(body, errorTpl(ex.error)); return; }
    const names = new Map((pr.data || []).map((p) => [p.id, p.full_name]));
    // المصاريف المحفوظة على هذا الجهاز ولم تُرفع بعد تظهر أولاً
    const local = pendingExpenses().map((x) => ({ id: x.ref, local: true, category: x.category, amount: x.amount, description: x.description,
      from_drawer: x.from_drawer, spent_at: x.at, by: 'هذا الجهاز', error: x.error }));
    rows = [...local, ...(ex.data || []).map((r) => ({ ...r, by: names.get(r.created_by) }))];
    pending = new Set((rq.data || []).map((r) => r.expense_id));
    render(body);
  }

  function render(body) {
    const total = rows.reduce((s, r) => s + Number(r.amount), 0);
    const byCat = Object.entries(rows.reduce((a, r) => { a[r.category] = (a[r.category] || 0) + Number(r.amount); return a; }, {}))
      .sort((a, b) => b[1] - a[1]);
    setHTML(body, html`
      <div class="page-head">
        <h2>المصاريف <span class="muted num" style="font-size:14px">${from} → ${addDays(to, -1)}</span></h2>
        <div class="row no-print">
          <button class="btn btn-gold" data-add type="button">+ مصروف جديد</button>
          ${rows.length ? html`<button class="btn btn-sm" data-csv type="button">⬇ CSV</button>` : ''}
        </div>
      </div>
      ${offline ? html`<p class="badge badge-warn" style="margin-bottom:10px">بدون إنترنت: تظهر هنا المصاريف المحفوظة على هذا الجهاز فقط، ويمكنك تسجيل مصروف جديد.</p>` : ''}
      <div class="kpis">
        <div class="kpi danger"><small>إجمالي المصاريف</small><b>${money(total)}</b></div>
        ${byCat.slice(0, 4).map(([k, v]) => html`<div class="kpi"><small>${EXPENSE_CATS[k]}</small><b>${money(v)}</b></div>`)}
      </div>
      ${rows.length ? html`<div class="table-wrap"><table class="data">
        <thead><tr><th>التاريخ</th><th>النوع</th><th>الوصف</th><th>المبلغ</th><th>من الصندوق</th><th>بواسطة</th><th></th></tr></thead>
        <tbody>${rows.map((r) => html`<tr data-id="${r.id}">
          <td class="num" style="font-size:12px">${fmtDateTime(r.spent_at)}</td><td>${EXPENSE_CATS[r.category]}</td>
          <td class="wrap">${r.description ?? ''}</td><td class="num"><b>${money(r.amount)}</b></td>
          <td>${r.from_drawer ? html`<span class="badge badge-warn">نعم</span>` : html`<span class="muted">لا</span>`}</td>
          <td>${r.by ?? '—'}</td>
          <td>${r.local ? html`<span class="badge ${r.error ? 'badge-danger' : 'badge-warn'}" title="${r.error || ''}">${r.error ? 'لم يُرفع' : 'محفوظ على الجهاز'}</span>`
            : r.voided_at ? html`<span class="badge badge-danger" title="${r.void_reason}">ملغى</span>`
            : pending.has(r.id) ? html`<span class="badge badge-warn">ناطر موافقة</span>`
              : html`<div class="row" style="flex-wrap:nowrap;gap:4px"><button class="btn btn-sm" data-edit type="button">✎ ${ctx.can('expenses') ? 'تعديل' : 'طلب تعديل'}</button>
                <button class="btn btn-sm btn-danger" data-del type="button">${ctx.can('expenses') ? 'إلغاء' : 'طلب إلغاء'}</button></div>`}</td>
        </tr>`)}</tbody></table></div>` : emptyTpl('لا توجد مصاريف في هذه الفترة', 'سجّل كل مصروف (مشتريات، فواتير، رواتب…) لتظهر الأرباح الحقيقية في التقارير.')}`);
  }

  function sent(applied, done) {
    toast(applied ? done : 'انبعت لصاحب المحل، وما بينطبق لحتى يوافق', 'success', 5000);
    ctx.refreshShift?.(); ctx.loadRequests?.(); load();
  }

  function editForm(r) {
    const m = openModal(ctx.can('expenses') ? `✎ تعديل مصروف ${money(r.amount)}` : `✎ طلب تعديل مصروف ${money(r.amount)}`, html`
      <form novalidate>
        <div class="field"><label for="ee-cat">النوع</label>
          <select class="input" id="ee-cat" name="category">${Object.entries(EXPENSE_CATS).map(([k, v]) => html`<option value="${k}" ${k === r.category ? html`selected` : ''}>${v}</option>`)}</select></div>
        <div class="field"><label for="ee-amt">المبلغ (${ctx.settings.currency})</label>
          <input class="input num" id="ee-amt" name="amount" type="number" min="1" step="1" inputmode="numeric" value="${r.amount}"></div>
        <div class="field"><label for="ee-desc">الوصف</label><input class="input" id="ee-desc" name="description" maxlength="200" value="${r.description ?? ''}"></div>
        <label class="check" style="margin-bottom:10px"><input type="checkbox" name="from_drawer" ${r.from_drawer ? html`checked` : ''} ${!r.from_drawer && !ctx.shift ? html`disabled` : ''}> دُفع من صندوق الوردية</label>
        <div class="field"><label for="ee-why">سبب التعديل</label><input class="input" id="ee-why" name="reason" maxlength="200" placeholder="مثال: المبلغ انكتب غلط"></div>
        ${!ctx.can('expenses') ? html`<p class="muted" style="font-size:13px;margin-bottom:8px">التعديل ما بينطبق لحتى يوافق صاحب المحل.</p>` : ''}
        <p class="form-error" role="alert"></p>
        <button class="btn btn-gold" type="submit">${ctx.can('expenses') ? 'حفظ التعديل' : 'ابعت للموافقة'}</button>
      </form>`);
    const f = $('form', m.body);
    const err = $('.form-error', f);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(f);
      const changes = { category: d.category, amount: intOr(d.amount), description: (d.description || '').trim(), from_drawer: !!f.from_drawer.checked };
      if (!changes.amount || changes.amount <= 0) { err.textContent = 'اكتب مبلغاً صحيحاً.'; return; }
      if (changes.category === r.category && changes.amount === Number(r.amount) && changes.description === (r.description ?? '') && changes.from_drawer === !!r.from_drawer) { err.textContent = 'ما غيّرت شي.'; return; }
      if (String(d.reason || '').trim().length < 3) { err.textContent = 'اكتب السبب (3 أحرف على الأقل).'; return; }
      await withBusy(f.querySelector('[type=submit]'), async () => {
        const { data, error } = await sb.rpc('request_expense_edit', { p_expense_id: r.id, p_changes: changes, p_reason: String(d.reason).trim() });
        if (error) { err.textContent = errMsg(error); return; }
        m.close(); sent(data.applied, 'تم تعديل المصروف');
      });
    });
  }

  function addForm() {
    // مفتاح لهالنافذة: إذا ضعف النت وانعاد الحفظ، السيرفر بيعرف إنو نفس المصروف وما بيكرره
    const key = crypto.randomUUID();
    const m = openModal('💸 مصروف جديد', html`
      <form novalidate>
        <div class="field"><label for="ex-cat">النوع</label>
          <select class="input" id="ex-cat" name="category">${Object.entries(EXPENSE_CATS).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select></div>
        <div class="hidden" data-pay>
          <div class="field"><label for="ex-emp">الموظف</label><select class="input" id="ex-emp" name="employee"></select></div>
          <p class="muted" data-pay-info style="font-size:13px;margin:-4px 0 10px"></p>
          <div class="field"><label for="ex-kind">نوع الدفعة</label><select class="input" id="ex-kind" name="kind">
            <option value="salary">قبض أجر</option><option value="advance">سلفة</option></select></div>
        </div>
        <div class="field"><label for="ex-amt">المبلغ (${ctx.settings.currency})</label>
          <input class="input num" id="ex-amt" name="amount" type="number" min="1" step="1" inputmode="numeric" required></div>
        <div class="field"><label for="ex-desc">الوصف (اختياري)</label>
          <input class="input" id="ex-desc" name="description" maxlength="200" placeholder="مثال: 10 لتر حليب أو ملاحظة"></div>
        <label class="check" style="margin-bottom:6px"><input type="checkbox" name="from_drawer" ${ctx.shift ? html`checked` : html`disabled`}> دُفع من صندوق الوردية الحالية</label>
        ${!ctx.shift ? html`<p class="muted" style="font-size:12px">لا توجد وردية مفتوحة، لذا يُسجَّل كمصروف عام.</p>` : ''}
        ${isOffline() ? html`<p class="muted" style="font-size:12px">بدون إنترنت: يُحفظ المصروف على هذا الجهاز ويُرفع وحده بوقته الحقيقي عند عودة الاتصال.</p>` : ''}
        <p class="form-error" role="alert" style="margin-top:8px"></p>
        <button class="btn btn-gold" type="submit">حفظ المصروف</button>
      </form>`);
    const f = $('form', m.body);
    const err = $('.form-error', f);
    // «رواتب وأجور»: بيختار الموظف، والمبلغ بينكتب لحاله، وبينسجّل إنو قبض
    let staff = null;   // null = لسا ما انجابت، [] = ما في أو القاعدة بلا ملف التحديث
    const picked = () => (f.category.value === 'salaries' && staff?.length ? staff.find((x) => x.id === Number(f.employee.value)) : null);
    const paying = () => f.category.value === 'salaries' && !!staff?.length;
    function fillAmount() {
      err.textContent = '';
      const x = picked();
      $('[data-pay-info]', f).textContent = !x ? ''
        : x.left > 0 ? `${PERIODS[x.pay_period]}: ${money(x.salary)} · الباقي ${NOW_LABEL[x.pay_period]}: ${money(x.left)}`
          : `✓ قبض كامل أجره ${NOW_LABEL[x.pay_period]}.`;
      f.amount.value = x && x.left > 0 && f.kind.value === 'salary' ? x.left : '';
    }
    async function syncPay() {
      if (f.category.value === 'salaries' && staff === null) {
        const { data, error } = await sb.rpc('pay_list');
        staff = error ? [] : data;
        if (error && error.code !== 'PGRST202') err.textContent = errMsg(error);
        setHTML(f.employee, html`<option value="">-- اختر الموظف --</option>${staff.map((x) => html`<option value="${x.id}">${x.name}${x.job ? ` — ${x.job}` : ''}${x.left > 0 ? '' : ' (قبض ✓)'}</option>`)}`);
      }
      $('[data-pay]', f).classList.toggle('hidden', !paying());
      f.querySelector('[type=submit]').textContent = paying() ? '💵 تسجيل القبض' : 'حفظ المصروف';
      if (paying()) fillAmount();
    }
    f.category.addEventListener('change', syncPay);
    f.employee.addEventListener('change', fillAmount);
    f.kind.addEventListener('change', fillAmount);

    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(f);
      const amount = intOr(d.amount);
      if (paying() && !picked()) { err.textContent = 'اختر الموظف.'; return; }
      if (!amount || amount <= 0) { err.textContent = 'اكتب مبلغاً صحيحاً.'; return; }
      // قبض أجر الموظف يحتاج إلى الإنترنت (يُفحص الباقي من أجره على السيرفر)
      if (d.category === 'salaries' && isOffline()) { err.textContent = 'تسجيل الرواتب والأجور يحتاج إلى الإنترنت. سجّله عند عودة الاتصال.'; return; }
      const entry = { ref: key, category: d.category, amount, description: (d.description || '').trim() || null, from_drawer: !!d.from_drawer };
      const saveLocal = () => {
        try { enqueueExpense({ ...entry, at: new Date().toISOString() }); }
        catch { err.textContent = 'تعذّر حفظ المصروف على هذا الجهاز. سجّله على ورقة.'; return false; }
        m.close(); toast('حُفظ المصروف على هذا الجهاز، وسيُرفع وحده عند عودة الإنترنت', 'success', 6000);
        load(); return true;
      };
      if (isOffline()) { saveLocal(); return; }
      await withBusy(f.querySelector('[type=submit]'), async () => {
        const x = picked();
        if (x) {
          const { error } = await sb.rpc('pay_employee_once', { p_key: key, p_employee_id: x.id, p_kind: d.kind, p_amount: amount,
            p_from_drawer: !!d.from_drawer, p_note: (d.description || '').trim() || null, p_date: null });
          if (error) { err.textContent = errMsg(error); return; }
          m.close(); toast(`انسجّل: ${x.name} قبض ${money(amount)}`, 'success', 5000);
          ctx.refreshShift?.(); load();
          return;
        }
        const save = (force) => withTimeout(sb.rpc('add_expense_once', { p_key: key, p_category: d.category, p_amount: amount,
          p_description: entry.description, p_from_drawer: entry.from_drawer, p_force: force }));
        let { data, error } = await save(false);
        // انقطع الإنترنت أثناء الحفظ: يُحفظ على الجهاز بالمفتاح نفسه، فإن كان قد وصل للسيرفر فلن يتكرر
        if (error && isNetworkError(error)) { markDown(true); saveLocal(); return; }
        if (error?.code === 'P0097') {
          if (!(await confirmDialog('نفس المصروف (النوع والمبلغ والوصف) تسجّل من أقل من ٣ دقايق. بدك تسجّله مرة تانية؟', { okLabel: 'إيه، سجّله' }))) { m.close(); load(); return; }
          ({ data, error } = await save(true));
        }
        if (error) { err.textContent = `${errMsg(error)} إذا النت ضعيف اضغط «حفظ» مرة تانية: ما رح يتكرر.`; return; }
        m.close(); toast(data?.repeated ? 'المصروف كان متسجّل من المحاولة الأولى ✓' : 'تم تسجيل المصروف', 'success');
        ctx.refreshShift?.();
        load();
      });
    });
  }

  el.addEventListener('click', async (e) => {
    const p = e.target.closest('[data-preset]');
    if (p) { preset = p.dataset.preset; [from, to] = presetRange(preset); load(); return; }
    if (e.target.closest('[data-apply]')) {
      const f = $('[data-from]', el).value, t = $('[data-to]', el).value;
      if (!f || !t || t < f) { toast('اختر فترة صحيحة.', 'error'); return; }
      preset = 'custom'; from = f; to = addDays(t, 1); load(); return;
    }
    if (e.target.closest('[data-retry]')) return load();
    if (e.target.closest('[data-add]')) return addForm();
    if (e.target.closest('[data-csv]')) {
      return downloadCSV(`dailydose-expenses-${from}_${addDays(to, -1)}.csv`, [
        ['التاريخ', 'النوع', 'الوصف', 'المبلغ', 'من الصندوق', 'بواسطة'],
        ...rows.map((r) => [fmtDateTime(r.spent_at), EXPENSE_CATS[r.category], r.description ?? '', Number(r.amount), r.from_drawer ? 'نعم' : 'لا', r.by ?? '']),
      ]);
    }
    const ed = e.target.closest('[data-edit]');
    if (ed) return editForm(rows.find((x) => x.id === Number(ed.closest('[data-id]').dataset.id)));
    const del = e.target.closest('[data-del]');
    if (del) {
      const r = rows.find((x) => x.id === Number(del.closest('[data-id]').dataset.id));
      const reason = await askReason(`${ctx.can('expenses') ? 'إلغاء' : 'طلب إلغاء'} مصروف ${money(r.amount)}`, 'سبب الإلغاء', ctx.can('expenses') ? 'تأكيد الإلغاء' : 'ابعت للموافقة');
      if (!reason) return;
      const { data, error } = await sb.rpc('request_expense_edit', { p_expense_id: r.id, p_changes: { void: true }, p_reason: reason });
      if (error) return toastError(error);
      sent(data.applied, 'تم إلغاء المصروف');
    }
  });

  const onRequests = () => { clearTimeout(reqTimer); reqTimer = setTimeout(load, 600); };
  let reqTimer;
  ctx.expenseListeners.add(onRequests);   // موافقة أو رفض من صاحب المحل
  load();
  return () => { ctx.expenseListeners.delete(onRequests); clearTimeout(reqTimer); };
}
