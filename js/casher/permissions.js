// الصلاحيات (لصاحب المحل): يفتح لكل الكاشيرية أو لكاشير محدد عمليات كانت لصاحب المحل وحده (dd_0046 + dd_0050).
// القفل الحقيقي بالقاعدة (cafe_private.can)، وهون اختيار وحفظ بس.
import { sb, html, setHTML, $, toast, errMsg, withBusy, confirmDialog } from '../common.js?v=175';
import { loadingTpl, errorTpl } from './util.js?v=175';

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
    ['audit', 'سجل التتبع', 'من فعل ماذا ومتى.'],
  ] },
  { title: 'المحل', items: [
    ['settings', 'الإعدادات العامة', 'اسم المحل ونبذته وعنوانه، ونسبة الخدمة والضريبة، وقفل الشبكة، وشكل الفاتورة.'],
  ] },
];

export function mount(el) {
  let roleSaved = [];          // مفتوح لكل الكاشيرية
  let users = [];              // [{id, name, perms}]
  let who = 'all';             // 'all' أو رقم حساب الكاشير
  let on = new Set();

  const savedOf = () => (who === 'all' ? roleSaved : users.find((u) => u.id === who)?.perms || []);
  const dirty = () => { const sv = savedOf(); return sv.length !== on.size || sv.some((k) => !on.has(k)); };

  async function load() {
    setHTML(el, loadingTpl());
    const [a, b] = await Promise.all([sb.rpc('perms_get'), sb.rpc('perms_users')]);
    if (a.error || b.error) { setHTML(el, errorTpl(a.error || b.error)); return; }
    roleSaved = a.data || []; users = b.data || [];
    if (who !== 'all' && !users.some((u) => u.id === who)) who = 'all';
    on = new Set(savedOf());
    render();
  }

  function render() {
    const forAll = who === 'all';
    const name = forAll ? '' : users.find((u) => u.id === who)?.name || '';
    setHTML(el, html`
      <div class="page-head"><div><h2>الصلاحيات</h2>
        <p class="muted">اختر ما يستطيع الكاشير فعله إضافة إلى البيع اليومي، لكل الكاشيرية معاً أو لكاشير بعينه.</p></div>
        <button class="btn btn-gold" data-save type="button" disabled>حفظ</button></div>
      <div class="perm-who card">
        <label for="perm-who"><b>لمن هذه الصلاحيات؟</b></label>
        <select class="input" id="perm-who" data-who>
          <option value="all" ${forAll ? html`selected` : ''}>كل الكاشيرية</option>
          ${users.map((u) => html`<option value="${u.id}" ${who === u.id ? html`selected` : ''}>${u.name}${u.perms.length ? ` (${u.perms.length})` : ''}</option>`)}
        </select>
        <small class="muted">${forAll ? (users.length ? 'ما تختاره هنا يُطبَّق على كل حساب كاشير، الحالي والجديد.' : 'لا يوجد حساب كاشير بعد. ما تختاره يُطبَّق على كل كاشير تضيفه.')
          : `صلاحيات إضافية لـ«${name}» وحده، فوق ما هو مفتوح لكل الكاشيرية.`}</small>
      </div>
      <div class="perm-groups">
        ${GROUPS.map((g) => html`<section class="card perm-group"><h3>${g.title}</h3>
          ${g.items.map(([k, label, hint]) => {
            const inherited = !forAll && roleSaved.includes(k);
            return html`<label class="perm-row ${inherited ? 'is-inherited' : ''}">
              <input type="checkbox" data-perm="${k}" ${on.has(k) || inherited ? html`checked` : ''} ${inherited ? html`disabled` : ''}>
              <span><b>${label}</b><small class="muted">${inherited ? 'مفتوحة لكل الكاشيرية.' : hint}</small></span></label>`;
          })}</section>`)}
      </div>
      <section class="card perm-note">
        <p>الصلاحيات تُفحص في الخادم مع كل عملية، فلا يمكن تجاوزها من الجهاز. تظهر عند الكاشير عند فتح الصفحة من جديد.</p>
        <p class="muted">تبقى لك وحدك: حسابات الدخول، وهذه الصفحة.</p>
      </section>`);
  }

  el.addEventListener('change', async (e) => {
    if (e.target.closest('[data-who]')) {
      const next = e.target.value;
      if (dirty() && !(await confirmDialog('لم تحفظ التغييرات. المتابعة دون حفظ؟', { okLabel: 'متابعة' }))) { e.target.value = who; return; }
      who = next; on = new Set(savedOf()); render(); return;
    }
    const c = e.target.closest('[data-perm]');
    if (!c) return;
    if (c.checked) on.add(c.dataset.perm); else on.delete(c.dataset.perm);
    $('[data-save]', el).disabled = !dirty();
  });
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-save]');
    if (!b) return;
    await withBusy(b, async () => {
      const keep = who === 'all' ? [...on] : [...on].filter((k) => !roleSaved.includes(k));
      const { error } = who === 'all' ? await sb.rpc('perms_save', { p_perms: keep }) : await sb.rpc('perms_user_save', { p_user: who, p_perms: keep });
      if (error) { toast(errMsg(error), 'error'); return; }
      toast(who === 'all' ? 'حُفظت صلاحيات كل الكاشيرية' : `حُفظت صلاحيات «${users.find((u) => u.id === who)?.name || ''}»`, 'success');
      await load();
    });
  });
  load();
}
