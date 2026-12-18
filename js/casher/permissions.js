// الصلاحيات (لصاحب المحل): لكل الكاشيرية معاً، أو لأي حساب في الفريق (dd_0046 + dd_0050 + dd_0051):
//   • الأقسام المفتوحة له حسب دوره، ويستطيع صاحب المحل إطفاء أي منها.
//   • صلاحيات إضافية فوق دوره (للكاشير فقط). القفل الحقيقي للإضافية بالقاعدة (cafe_private.can).
import { sb, html, setHTML, $, toast, errMsg, withBusy, confirmDialog, ROLE_LABELS } from '../common.js?v=186';
import { loadingTpl, errorTpl } from './util.js?v=186';

const GROUPS = [
  { title: 'البيع والطلبات', items: [
    ['orders', 'تعديل الطلبات وحذفها دون موافقة', 'بعد الطباعة أو التجهيز أو الدفع، والموافقة على طلبات التعديل والحذف.'],
    ['expenses', 'تعديل المصاريف وإلغاؤها دون موافقة', 'وتسجيل مصروف بتاريخ سابق، والموافقة على طلبات تعديل المصاريف.'],
  ] },
  { title: 'المال والتقارير', items: [
    ['reports', 'التقارير والمبيعات وتقرير الأصناف', 'المبيعات والأرباح وأكثر الأصناف مبيعاً.'],
    ['prices', 'سعر الصرف والأسعار بالدولار', 'تغيير سعر الصرف، وتسعير الأصناف بالدولار، وسعر السفري دفعة واحدة.'],
    ['employees', 'الموظفون والرواتب', 'بيانات الموظفين، والرواتب والسلف والمكافآت والخصومات.'],
  ] },
  { title: 'المخزون والزبائن', items: [
    ['inventory', 'التكلفة والمقادير والجرد', 'المواد الخام وأسعارها، ومقادير الأصناف، والتالف والجرد.'],
    ['loyalty', 'إدارة بطاقات الولاء وعجلة الحظ', 'تعديل البطاقات وحذفها، وإعدادات البطاقة والعجلة.'],
    ['credit', 'إدارة ديون العملاء', 'إلغاء حركات الدَّين، وتحديد سقف الدَّين، وإيقاف عميل عن الدَّين.'],
    ['suppliers', 'الموردون والمشتريات', 'فواتير الشراء والدفعات للموردين (الدفعة تُسجَّل مصروفاً).'],
    ['audit', 'سجل التتبع', 'من فعل ماذا ومتى.'],
  ] },
  { title: 'المحل', items: [
    ['settings', 'الإعدادات العامة', 'اسم المحل ونبذته وعنوانه، ونسبة الخدمة والضريبة، وقفل الشبكة، وشكل الفاتورة.'],
  ] },
];

// الأقسام المفتوحة تلقائياً لكل دور (مفاتيح تبويبات main.js، وشاشتا المطبخ والصالة)
const DEFAULTS = {
  cashier: [['alerts', 'الإخطارات'], ['orders', 'الطلبات الواردة'], ['pos', 'طلب جديد (بيع)'], ['shifts', 'الوردية والصندوق'], ['print-log', 'سجل الطباعة'],
    ['loyalty', 'بطاقات الولاء'], ['menu', 'إدارة المنيو'], ['inventory', 'المخزون والكميات'], ['tables', 'إدارة الطاولات'], ['reservations', 'حجوزات الطاولات'], ['preorders', 'الطلبات المسبقة والتوصيل'], ['credit', 'العملاء والديون'], ['offers', 'إدارة العروض'],
    ['events', 'إدارة الفعاليات'], ['wifi', 'تتبع الشبكة (Wi-Fi)'], ['expenses', 'المصاريف'], ['staff', 'حسابات الدخول'], ['printer', 'إعدادات الطباعة'],
    ['backup', 'النسخ الاحتياطي'], ['dashboard', 'نظرة عامة']],
  kitchen: [['kitchen', 'شاشة المطبخ']],
  waiter: [['calls', 'شاشة الصالة والنداءات']],
  shisha: [['calls', 'شاشة الصالة والنداءات']],
};

export function mount(el) {
  let roleSaved = [];          // مفتوح لكل الكاشيرية
  let users = [];              // [{id, role, name, perms, off}]
  let who = 'all';             // 'all' أو رقم الحساب
  let on = new Set();          // الصلاحيات الإضافية المختارة
  let off = new Set();         // الأقسام المطفأة

  const user = () => users.find((u) => u.id === who);
  const savedOf = () => (who === 'all' ? roleSaved : user()?.perms || []);
  const same = (a, b) => a.length === b.size && a.every((k) => b.has(k));
  const dirty = () => !same(savedOf(), on) || (who !== 'all' && !same(user()?.off || [], off));
  const reset = () => { on = new Set(savedOf()); off = new Set(who === 'all' ? [] : user()?.off || []); };

  async function load() {
    setHTML(el, loadingTpl());
    const [a, b] = await Promise.all([sb.rpc('perms_get'), sb.rpc('perms_users')]);
    if (a.error || b.error) { setHTML(el, errorTpl(a.error || b.error)); return; }
    roleSaved = a.data || []; users = b.data || [];
    if (who !== 'all' && !users.some((u) => u.id === who)) who = 'all';
    reset();
    render();
  }

  function render() {
    const forAll = who === 'all';
    const u = user();
    const name = u?.name || '';
    const cashierLike = forAll || u?.role === 'cashier';
    const defaults = forAll ? [] : DEFAULTS[u?.role] || [];
    setHTML(el, html`
      <div class="page-head"><div><h2>الصلاحيات</h2>
        <p class="muted">اختر ما يستطيعه كل حساب في فريقك: أطفئ ما لا تريده من أقسام دوره، وافتح للكاشير صلاحيات إضافية.</p></div>
        <button class="btn btn-gold" data-save type="button" disabled>حفظ</button></div>
      <div class="perm-who card">
        <label for="perm-who"><b>لمن هذه الصلاحيات؟</b></label>
        <select class="input" id="perm-who" data-who>
          <option value="all" ${forAll ? html`selected` : ''}>كل الكاشيرية</option>
          ${users.map((x) => html`<option value="${x.id}" ${who === x.id ? html`selected` : ''}>${x.name} · ${ROLE_LABELS[x.role] || x.role}</option>`)}
        </select>
        <small class="muted">${forAll ? (users.length ? 'ما تختاره هنا يُطبَّق على كل حساب كاشير، الحالي والجديد.' : 'لا يوجد حساب كاشير بعد. ما تختاره يُطبَّق على كل كاشير تضيفه.')
          : u?.role === 'cashier' ? `أقسام «${name}» وصلاحياته الإضافية، فوق ما هو مفتوح لكل الكاشيرية.`
            : `«${name}» (${ROLE_LABELS[u?.role] || ''}): تستطيع إطفاء قسمه فقط، والصلاحيات الإضافية للكاشير.`}</small>
      </div>
      <div class="perm-groups">
        ${defaults.length ? html`<section class="card perm-group"><h3>الأقسام المفتوحة له</h3>
          <small class="muted">مفتوحة تلقائياً لدوره. أطفئ ما لا تريده أن يراه.</small>
          ${defaults.map(([k, label]) => html`<label class="perm-row"><input type="checkbox" data-tab="${k}" ${off.has(k) ? '' : html`checked`}>
            <span><b>${label}</b></span></label>`)}</section>` : ''}
        ${(cashierLike ? GROUPS : []).map((g) => html`<section class="card perm-group"><h3>${g.title}</h3>
          ${g.items.map(([k, label, hint]) => {
            const inherited = !forAll && roleSaved.includes(k);
            return html`<label class="perm-row ${inherited ? 'is-inherited' : ''}">
              <input type="checkbox" data-perm="${k}" ${on.has(k) || inherited ? html`checked` : ''} ${inherited ? html`disabled` : ''}>
              <span><b>${label}</b><small class="muted">${inherited ? 'مفتوحة لكل الكاشيرية.' : hint}</small></span></label>`;
          })}</section>`)}
      </div>
      <section class="card perm-note">
        <p>الصلاحيات تُفحص في الخادم مع كل عملية، فلا يمكن تجاوزها من الجهاز. تظهر عند الكاشير عند فتح الصفحة من جديد.</p>
        <p class="muted">تبقى لك وحدك: هذه الصفحة. وإطفاء الأقسام يخفيها من شاشة الموظف.</p>
      </section>`);
  }

  el.addEventListener('change', async (e) => {
    if (e.target.closest('[data-who]')) {
      const next = e.target.value;
      if (dirty() && !(await confirmDialog('لم تحفظ التغييرات. المتابعة دون حفظ؟', { okLabel: 'متابعة' }))) { e.target.value = who; return; }
      who = next; reset(); render(); return;
    }
    const t = e.target.closest('[data-tab]');
    if (t) { if (t.checked) off.delete(t.dataset.tab); else off.add(t.dataset.tab); $('[data-save]', el).disabled = !dirty(); return; }
    const c = e.target.closest('[data-perm]');
    if (!c) return;
    if (c.checked) on.add(c.dataset.perm); else on.delete(c.dataset.perm);
    $('[data-save]', el).disabled = !dirty();
  });
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-save]');
    if (!b) return;
    await withBusy(b, async () => {
      const keep = who === 'all' ? [...on] : user()?.role === 'cashier' ? [...on].filter((k) => !roleSaved.includes(k)) : [];
      const { error } = who === 'all' ? await sb.rpc('perms_save', { p_perms: keep }) : await sb.rpc('perms_user_set', { p_user: who, p_perms: keep, p_off: [...off] });
      if (error) { toast(errMsg(error), 'error'); return; }
      toast(who === 'all' ? 'حُفظت صلاحيات كل الكاشيرية' : `حُفظت صلاحيات «${user()?.name || ''}»`, 'success');
      await load();
    });
  });
  load();
}
