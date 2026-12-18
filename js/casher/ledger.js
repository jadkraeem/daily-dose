// حساب جارٍ لقسمين (dd_0053، منقول من برايم كاش):
//   • العملاء والديون: دَين على العميل وتسديد منه. الرصيد = ما بقي عليه.
//   • الموردون والمشتريات: فاتورة شراء ودفعة للمورد (تُسجَّل مصروفاً «مستلزمات»). الرصيد = ما بقي له.
// الحساب والقفل كله في القاعدة. لا حذف: الإلغاء بسبب ويُسجَّل في سجل التتبع.
import { sb, html, setHTML, $, toast, errMsg, withBusy, openModal, fmtNum, money, fmtDateTime, formData } from '../common.js?v=185';
import { errorTpl, emptyTpl, loadingTpl, intOr } from './util.js?v=185';
import { askReason } from './reason.js?v=185';

const CFG = {
  credit: {
    title: 'العملاء والديون', sub: 'البيع بالدَّين، ورصيد كل عميل، وما يسدّده.', one: 'عميل', add: 'عميل جديد',
    list: 'credit_list', key: 'customers', moves: 'credit_moves_of', movesArg: 'p_customer', save: 'credit_save_customer', saveArg: 'p_c',
    move: 'credit_move', partyArg: 'p_customer', void: 'credit_void',
    kinds: { debt: 'دَين عليه', payment: 'تسديد منه' }, plus: 'debt', balLabel: 'مجموع الديون', balOne: 'عليه',
  },
  suppliers: {
    title: 'الموردون والمشتريات', sub: 'فواتير الشراء، وما دفعته لكل مورد، وما بقي له. الدفعة تُسجَّل مصروفاً «مستلزمات».', one: 'مورد', add: 'مورد جديد',
    list: 'suppliers_list', key: 'suppliers', moves: 'supplier_moves_of', movesArg: 'p_supplier', save: 'supplier_save', saveArg: 'p_s',
    move: 'supplier_move', partyArg: 'p_supplier', void: 'supplier_void',
    kinds: { purchase: 'فاتورة شراء', payment: 'دفعة له' }, plus: 'purchase', balLabel: 'المستحق للموردين', balOne: 'له',
  },
};

function make(mode) {
  const C = CFG[mode];
  return function mount(el) {
    let data = null;
    let q = '';

    setHTML(el, html`
      <div class="page-head"><div><h2>${C.title}</h2><p class="muted">${C.sub}</p></div>
        <button class="btn btn-gold" data-new type="button">+ ${C.add}</button></div>
      <div class="led-tools"><input class="input" type="search" data-q placeholder="ابحث بالاسم أو الرقم" aria-label="بحث"></div>
      <div data-list>${loadingTpl()}</div>`);
    const list = $('[data-list]', el);

    async function load() {
      const { data: d, error } = await sb.rpc(C.list);
      if (error) { setHTML(list, errorTpl(error)); return; }
      data = d;
      paint();
    }

    function paint() {
      const all = data[C.key] || [];
      const rows = all.filter((p) => !q || p.name.includes(q) || (p.phone || '').includes(q));
      const total = all.reduce((s, p) => s + Math.max(0, p.balance), 0);
      const open = all.filter((p) => p.balance > 0).length;
      setHTML(list, html`
        <div class="led-kpis">
          <div class="card led-kpi"><small class="muted">${C.balLabel}</small><b class="num">${money(total)}</b></div>
          <div class="card led-kpi"><small class="muted">حسابات مفتوحة</small><b class="num">${fmtNum(open)}</b></div>
        </div>
        ${rows.length ? html`<div class="cards">${rows.map((p) => html`
          <button class="tile led-item ${p.active ? '' : 'is-off'}" type="button" data-open="${p.id}">
            <header><b>${p.name}</b>${p.active ? '' : html`<span class="badge badge-danger">موقوف</span>`}</header>
            <p class="led-bal ${p.balance > 0 ? 'is-due' : ''}"><span class="muted">${C.balOne}</span> <b class="num">${money(p.balance)}</b></p>
            <p class="muted">${p.phone ? html`<span class="num" dir="ltr">${p.phone}</span> · ` : ''}${p.last_at ? html`آخر حركة ${fmtDateTime(p.last_at)}` : 'لا حركات بعد'}</p>
          </button>`)}</div>` : emptyTpl(all.length ? 'لا نتائج' : `لا يوجد ${C.one} بعد`, all.length ? '' : `أضف أول ${C.one} من الزر في الأعلى.`)}`);
    }

    // نموذج إضافة أو تعديل
    function edit(p) {
      const canMore = mode === 'suppliers' || data.can_void;
      const m = openModal(p ? `تعديل ${C.one}` : C.add, html`<form data-f novalidate>
        <div class="field"><label for="lf-name">الاسم</label><input class="input" id="lf-name" name="name" maxlength="80" required value="${p?.name || ''}"></div>
        <div class="field"><label for="lf-phone">رقم الهاتف (اختياري)</label><input class="input num" id="lf-phone" name="phone" type="tel" dir="ltr" maxlength="30" value="${p?.phone || ''}"></div>
        <div class="field"><label for="lf-note">ملاحظة (اختياري)</label><input class="input" id="lf-note" name="note" maxlength="200" value="${p?.note || ''}"></div>
        ${mode === 'credit' && canMore ? html`<div class="field"><label for="lf-lim">سقف الدَّين (اتركه فارغاً بلا سقف)</label><input class="input num" id="lf-lim" name="credit_limit" inputmode="numeric" value="${p?.credit_limit ?? ''}"></div>` : ''}
        ${p && canMore ? html`<label class="perm-row"><input type="checkbox" name="active" ${p.active ? html`checked` : ''}><span><b>${mode === 'credit' ? 'مسموح له بالدَّين' : 'مورد فعّال'}</b></span></label>` : ''}
        <p class="form-error" role="alert" data-err></p>
        <button class="btn btn-gold" type="submit">حفظ</button></form>`);
      const f = $('[data-f]', m.body);
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const d = formData(f);
        const body = { name: d.name.trim(), phone: (d.phone || '').trim(), note: (d.note || '').trim() };
        if (mode === 'credit' && 'credit_limit' in d) body.credit_limit = d.credit_limit.trim() === '' ? '' : String(intOr(d.credit_limit.replace(/[^\d]/g, ''), ''));
        if (p && canMore) body.active = f.active.checked;
        withBusy(f.querySelector('[type=submit]'), async () => {
          const { error } = await sb.rpc(C.save, { p_id: p?.id ?? null, [C.saveArg]: body });
          if (error) { $('[data-err]', f).textContent = errMsg(error); return; }
          m.close(); toast('تم الحفظ', 'ok'); load();
        });
      });
    }

    // كشف الحساب + حركة جديدة
    async function open(id) {
      const p = (data[C.key] || []).find((x) => x.id === id);
      if (!p) return;
      const m = openModal(p.name, html`<div data-sheet>${loadingTpl()}</div>`, { wide: true });
      const box = $('[data-sheet]', m.body);
      let kind = C.plus;

      async function paintSheet() {
        const cur = (data[C.key] || []).find((x) => x.id === id) || p;
        const { data: moves, error } = await sb.rpc(C.moves, { [C.movesArg]: id });
        if (error) { setHTML(box, errorTpl(error)); return; }
        const canVoid = mode === 'suppliers' || data.can_void;
        setHTML(box, html`
          <p class="led-bal big ${cur.balance > 0 ? 'is-due' : ''}"><span class="muted">${C.balOne}</span> <b class="num">${money(cur.balance)}</b>
            ${cur.credit_limit != null ? html`<small class="muted">· السقف <span class="num">${money(cur.credit_limit)}</span></small>` : ''}</p>
          <form class="card led-move" data-mv novalidate>
            <div class="seg" role="group" aria-label="نوع الحركة">${Object.entries(C.kinds).map(([k, label]) => html`
              <button type="button" class="chip ${k === kind ? 'on' : ''}" data-kind="${k}" aria-pressed="${k === kind ? 'true' : 'false'}">${label}</button>`)}</div>
            <div class="if-grid">
              <div class="field"><label for="mv-amt">المبلغ</label><input class="input num" id="mv-amt" name="amount" inputmode="numeric" required></div>
              ${mode === 'suppliers' && kind === 'purchase' ? html`<div class="field"><label for="mv-inv">رقم الفاتورة (اختياري)</label><input class="input num" id="mv-inv" name="invoice" maxlength="40"></div>` : ''}
              <div class="field"><label for="mv-note">ملاحظة (اختياري)</label><input class="input" id="mv-note" name="note" maxlength="200"></div>
            </div>
            ${mode === 'suppliers' && kind === 'payment' ? html`<label class="perm-row"><input type="checkbox" name="drawer" ${data.shift_open ? '' : html`disabled`}><span><b>الدفع من درج الصندوق</b><small class="muted">${data.shift_open ? 'يُخصم من الوردية المفتوحة.' : 'لا توجد وردية مفتوحة الآن.'}</small></span></label>` : ''}
            <p class="form-error" role="alert" data-err></p>
            <div class="row"><button class="btn btn-gold" type="submit">تسجيل</button><button class="btn btn-soft" type="button" data-edit>تعديل البيانات</button></div>
          </form>
          <h4 class="led-h">الحركات</h4>
          ${moves.length ? html`<ul class="led-moves">${moves.map((x) => html`
            <li class="${x.voided_at ? 'is-off' : ''}">
              <div><b>${C.kinds[x.kind]}</b> <span class="num">${money(x.amount)}</span>${x.invoice_no ? html` · فاتورة <span class="num">${x.invoice_no}</span>` : ''}
                <small class="muted">${fmtDateTime(x.at)}${x.by_name ? ` · ${x.by_name}` : ''}${x.note ? ` · ${x.note}` : ''}</small>
                ${x.voided_at ? html`<small class="led-void">ملغاة: ${x.void_reason || ''}</small>` : ''}</div>
              ${!x.voided_at && canVoid ? html`<button class="btn btn-sm btn-red" type="button" data-void="${x.id}">إلغاء</button>` : ''}
            </li>`)}</ul>` : emptyTpl('لا حركات بعد')}`);
      }

      box.addEventListener('click', async (e) => {
        const k = e.target.closest('[data-kind]');
        if (k) { kind = k.dataset.kind; paintSheet(); return; }
        if (e.target.closest('[data-edit]')) { m.close(); edit((data[C.key] || []).find((x) => x.id === id)); return; }
        const v = e.target.closest('[data-void]');
        if (v) {
          const reason = await askReason('إلغاء الحركة', 'سبب الإلغاء');
          if (reason == null) return;
          await withBusy(v, async () => {
            const { error } = await sb.rpc(C.void, { p_id: Number(v.dataset.void), p_reason: String(reason).trim() });
            if (error) { toast(errMsg(error), 'error'); return; }
            toast('أُلغيت الحركة', 'ok'); await load(); paintSheet();
          });
        }
      });
      box.addEventListener('submit', (e) => {
        e.preventDefault();
        const f = e.target;
        const d = formData(f);
        const amount = intOr(String(d.amount || '').replace(/[^\d]/g, ''), 0);
        const err = $('[data-err]', f);
        if (!amount) { err.textContent = 'اكتب المبلغ.'; return; }
        const args = { p_ref: crypto.randomUUID(), [C.partyArg]: id, p_kind: kind, p_amount: amount, p_note: (d.note || '').trim() };
        if (mode === 'suppliers') { args.p_invoice = (d.invoice || '').trim(); args.p_from_drawer = !!f.drawer?.checked; }
        withBusy(f.querySelector('[type=submit]'), async () => {
          const { error } = await sb.rpc(C.move, args);
          if (error) { err.textContent = errMsg(error); return; }
          toast('سُجّلت الحركة', 'ok'); await load(); paintSheet();
        });
      });
      paintSheet();
    }

    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-new]')) { if (data) edit(null); return; }
      const o = e.target.closest('[data-open]');
      if (o) open(Number(o.dataset.open));
    });
    $('[data-q]', el).addEventListener('input', (e) => { q = e.target.value.trim(); if (data) paint(); });
    load();
    return () => {};
  };
}

export const credit = { mount: make('credit') };
export const suppliers = { mount: make('suppliers') };
