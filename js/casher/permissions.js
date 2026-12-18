// الصلاحيات (لصاحب المحل): يفتح للكاشير عمليات كانت لصاحب المحل وحده (dd_0046).
// القفل الحقيقي بالقاعدة (cafe_private.can)، وهون اختيار وحفظ بس.
import { sb, html, setHTML, $, toast, errMsg, withBusy } from '../common.js?v=173';
import { loadingTpl, errorTpl } from './util.js?v=173';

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
];

export function mount(el) {
  let saved = [];
  let on = new Set();

  async function load() {
    setHTML(el, loadingTpl());
    const { data, error } = await sb.rpc('perms_get');
    if (error) { setHTML(el, errorTpl(error)); return; }
    saved = data || []; on = new Set(saved);
    render();
  }

  function render() {
    setHTML(el, html`
      <div class="page-head"><div><h2>الصلاحيات</h2>
        <p class="muted">اختر ما يستطيع الكاشير فعله إضافة إلى البيع اليومي. ما تفتحه يظهر عنده عند فتح الصفحة من جديد.</p></div>
        <button class="btn btn-gold" data-save type="button" disabled>حفظ</button></div>
      <div class="perm-groups">
        ${GROUPS.map((g) => html`<section class="card perm-group"><h3>${g.title}</h3>
          ${g.items.map(([k, label, hint]) => html`<label class="perm-row">
            <input type="checkbox" data-perm="${k}" ${on.has(k) ? html`checked` : ''}>
            <span><b>${label}</b><small class="muted">${hint}</small></span></label>`)}</section>`)}
      </div>
      <section class="card perm-note">
        <p>الصلاحيات تُفحص في الخادم مع كل عملية، فلا يمكن تجاوزها من الجهاز.</p>
        <p class="muted">تبقى لك وحدك: الإعدادات العامة، وحسابات الدخول، وفريق العمل، وهذه الصفحة.</p>
      </section>`);
  }

  const dirty = () => saved.length !== on.size || saved.some((k) => !on.has(k));
  el.addEventListener('change', (e) => {
    const c = e.target.closest('[data-perm]');
    if (!c) return;
    if (c.checked) on.add(c.dataset.perm); else on.delete(c.dataset.perm);
    $('[data-save]', el).disabled = !dirty();
  });
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-save]');
    if (!b) return;
    await withBusy(b, async () => {
      const { error } = await sb.rpc('perms_save', { p_perms: [...on] });
      if (error) { toast(errMsg(error), 'error'); return; }
      toast('حُفظت الصلاحيات', 'success');
      await load();
    });
  });
  load();
}
