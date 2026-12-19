// الصلاحيات (لصاحب المحل): لكل الكاشيرية معاً، أو لأي حساب في الفريق (dd_0046 + dd_0050 + dd_0051 + dd_0059):
//   • الأقسام التلقائية لدوره: يستطيع صاحب المحل إطفاء أي منها (off).
//   • أقسام أخرى تُفتح لأي عامل: شاشات وتبويبات لوحة الكاشير (tabs).
//   • صلاحيات إضافية لأي حساب (perms)، وأقسام المنيو التي تصله طلباتها (cats).
// القفل الحقيقي في القاعدة: cafe_private.sec للأقسام و cafe_private.can للصلاحيات.
import { sb, html, setHTML, $, toast, errMsg, withBusy, confirmDialog, ROLE_LABELS } from '../common.js?v=192';
import { loadingTpl, errorTpl } from './util.js?v=192';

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

// كل الأقسام (مفاتيح تبويبات main.js، وشاشتا المطبخ والصالة)
const extra = (g) => `صلاحيات ${g.title}`;
const SCREENS = [['calls', 'شاشة الصالة والنداءات'], ['kitchen', 'شاشة المطبخ']];
const DAILY = [['alerts', 'الإخطارات'], ['orders', 'الطلبات الواردة'], ['pos', 'طلب جديد (بيع)'], ['shifts', 'الوردية والصندوق'], ['print-log', 'سجل الطباعة'], ['expenses', 'المصاريف']];
const GUESTS = [['loyalty', 'بطاقات الولاء'], ['reservations', 'حجوزات الطاولات'], ['preorders', 'الطلبات المسبقة والتوصيل'], ['credit', 'العملاء والديون']];
const SHOP = [['menu', 'إدارة المنيو'], ['inventory', 'المخزون والكميات'], ['tables', 'إدارة الطاولات'], ['offers', 'إدارة العروض'], ['events', 'إدارة الفعاليات'],
  ['wifi', 'تتبع الشبكة (Wi-Fi)'], ['printer', 'إعدادات الطباعة'], ['dashboard', 'نظرة عامة']];
const TILL_ONLY = [['staff', 'حسابات الدخول'], ['backup', 'النسخ الاحتياطي']];   // للكاشير فقط، لا تُفتح لعامل
const HOME = { kitchen: ['kitchen'], waiter: ['calls'], shisha: ['calls'] };
// صلاحية تعمل داخل قسم: فتحها لعامل يفتح القسم معها
const NEEDS = { orders: 'orders', expenses: 'expenses', loyalty: 'loyalty', credit: 'credit' };

export function mount(el) {
  let roleSaved = [];          // مفتوح لكل الكاشيرية
  let users = [];              // [{id, role, name, perms, off, tabs, cats}]
  let menuCats = [];           // أقسام المنيو
  let who = 'all';             // 'all' أو رقم الحساب
  let on = new Set();          // الصلاحيات الإضافية المختارة
  let off = new Set();         // الأقسام المطفأة من أقسام دوره
  let tabs = new Set();        // الأقسام المفتوحة فوق دوره
  let cats = new Set();        // أقسام المنيو التي تصله طلباتها

  const user = () => users.find((u) => u.id === who);
  const savedOf = () => (who === 'all' ? roleSaved : user()?.perms || []);
  const same = (a, b) => a.length === b.size && a.every((k) => b.has(k));
  const dirty = () => !same(savedOf(), on) || (who !== 'all' && (!same(user()?.off || [], off) || !same(user()?.tabs || [], tabs) || !same(user()?.cats || [], cats)));
  const reset = () => {
    const u = who === 'all' ? null : user();
    on = new Set(savedOf()); off = new Set(u?.off || []); tabs = new Set(u?.tabs || []); cats = new Set(u?.cats || []);
  };
  const isHome = (k) => user()?.role === 'cashier' || (HOME[user()?.role] || []).includes(k);   // قسم تلقائي لدوره
  const tabOn = (k) => (isHome(k) ? !off.has(k) : tabs.has(k));
  const setTab = (k, v) => { if (isHome(k)) { if (v) off.delete(k); else off.add(k); } else if (v) tabs.add(k); else tabs.delete(k); };

  async function load() {
    setHTML(el, loadingTpl());
    const [a, b, c] = await Promise.all([sb.rpc('perms_get'), sb.rpc('perms_users'), sb.from('categories').select('id, name').order('sort').order('id')]);
    if (a.error || b.error || c.error) { setHTML(el, errorTpl(a.error || b.error || c.error)); return; }
    roleSaved = a.data || []; menuCats = c.data || [];
    users = (b.data || []).map((u) => ({ ...u, cats: (u.cats || []).map(String) }));
    if (who !== 'all' && !users.some((u) => u.id === who)) who = 'all';
    reset();
    render();
  }

  // القائمة الجانبية: كل مجموعة بند، وتظهر المجموعة المختارة وحدها مع عدد المفتوح منها
  let openGroup = '';
  const navTpl = (list) => html`<nav class="perm-nav card" aria-label="مجموعات الصلاحيات">${list.map((t) => html`<button type="button" data-nav="${t}"><span>${t}</span><i class="num" data-n></i></button>`)}</nav>`;
  const group = (title, hint, name, rows) => html`<section class="card perm-group" data-group="${name}" data-title="${title}">
    <div class="perm-head"><h3>${title}</h3><button class="btn btn-sm btn-ghost" data-flip type="button">فتح الكل</button></div>
    ${hint ? html`<small class="muted">${hint}</small>` : ''}${rows}</section>`;
  const tabRows = (list) => list.map(([k, label]) => html`<label class="perm-row"><input type="checkbox" data-tab="${k}" ${tabOn(k) ? html`checked` : ''}>
    <span><b>${label}</b>${isHome(k) && user()?.role !== 'cashier' ? html`<small class="muted">مفتوحة تلقائياً لدوره.</small>` : ''}</span></label>`);

  function render() {
    const forAll = who === 'all';
    const u = user();
    const worker = !forAll && u.role !== 'cashier';
    const name = u?.name || '';
    setHTML(el, html`
      <div class="page-head"><div><h2>الصلاحيات</h2>
        <p class="muted">اختر حساباً، ثم افتح له أي قسم أو صلاحية، وأطفئ ما لا تريده أن يراه.</p></div>
        <button class="btn btn-gold" data-save type="button" disabled>حفظ</button></div>
      <div class="perm-who card">
        <label for="perm-who"><b>لمن هذه الصلاحيات؟</b></label>
        <select class="input" id="perm-who" data-who>
          <option value="all" ${forAll ? html`selected` : ''}>كل الكاشيرية</option>
          ${users.map((x) => html`<option value="${x.id}" ${who === x.id ? html`selected` : ''}>${x.name} · ${ROLE_LABELS[x.role] || x.role}</option>`)}
        </select>
        <small class="muted">${forAll ? (users.some((x) => x.role === 'cashier') ? 'ما تختاره هنا يُطبَّق على كل حساب كاشير، الحالي والجديد.' : 'لا يوجد حساب كاشير بعد. ما تختاره يُطبَّق على كل كاشير تضيفه.')
          : worker ? `ما تفتحه لـ«${name}» يظهر له بزر «أقسام الإدارة» في شاشته.`
            : `أقسام «${name}» وصلاحياته الإضافية، فوق ما هو مفتوح لكل الكاشيرية.`}</small>
      </div>
      <div class="perm-layout">
      ${navTpl([...(worker ? ['طلبات تصل إليه', 'الشاشات'] : []), ...(forAll ? [] : ['العمل اليومي', 'الزبائن', 'إدارة المحل']), ...GROUPS.map((g) => extra(g))])}
      <div class="perm-groups">
        ${worker ? group('طلبات تصل إليه', 'تظهر في شاشة الصالة مع صوت، ويصله إشعار على جواله بعد تفعيل الإشعارات. وتبقى تصل إلى المطبخ والكاشير كما هي.', 'cats',
          menuCats.map((c) => html`<label class="perm-row"><input type="checkbox" data-cat="${c.id}" ${cats.has(String(c.id)) ? html`checked` : ''}><span><b>${c.name}</b></span></label>`)) : ''}
        ${forAll ? '' : html`
          ${worker ? group('الشاشات', '', 'tabs', tabRows(SCREENS)) : ''}
          ${group('العمل اليومي', worker ? '' : 'مفتوحة تلقائياً للكاشير.', 'tabs', tabRows(DAILY))}
          ${group('الزبائن', '', 'tabs', tabRows(GUESTS))}
          ${group('إدارة المحل', '', 'tabs', tabRows(worker ? SHOP : [...SHOP, ...TILL_ONLY]))}`}
        ${GROUPS.map((g) => group(extra(g), '', 'perms', g.items.map(([k, label, hint]) => {
          const inherited = !forAll && !worker && roleSaved.includes(k);
          return html`<label class="perm-row ${inherited ? 'is-inherited' : ''}">
            <input type="checkbox" data-perm="${k}" ${on.has(k) || inherited ? html`checked` : ''} ${inherited ? html`disabled` : ''}>
            <span><b>${label}</b><small class="muted">${inherited ? 'مفتوحة لكل الكاشيرية.' : hint}</small></span></label>`;
        })))}
      </div></div>
      <section class="card perm-note">
        <p>تُفحص الأقسام والصلاحيات في الخادم مع كل عملية، فلا يمكن تجاوزها من الجهاز. وتظهر عند الموظف بعد فتح صفحته من جديد.</p>
        <p class="muted">لك وحدك: هذه الصفحة.${worker ? ' ولا تُفتح للعمال «حسابات الدخول» و«النسخ الاحتياطي» حفاظاً على أمان النظام.' : ''}</p>
      </section>`);
    paint();
  }

  /** يحدّث زر الحفظ وأزرار «فتح الكل» والقائمة الجانبية */
  function paint() {
    const all = [...el.querySelectorAll('[data-group]')];
    if (!all.some((g) => g.dataset.title === openGroup)) openGroup = all[0]?.dataset.title;
    all.forEach((g) => g.classList.toggle('hidden', g.dataset.title !== openGroup));
    el.querySelectorAll('[data-nav]').forEach((b) => {
      const on = b.dataset.nav === openGroup;
      b.classList.toggle('on', on); b.setAttribute('aria-current', String(on));
      const n = all.find((g) => g.dataset.title === b.dataset.nav).querySelectorAll('input:checked').length;
      b.querySelector('[data-n]').textContent = n || '';
    });
    $('[data-save]', el).disabled = !dirty();
    el.querySelectorAll('[data-group]').forEach((g) => {
      const boxes = [...g.querySelectorAll('input:not(:disabled)')];
      const all = boxes.length > 0 && boxes.every((b) => b.checked);
      const btn = g.querySelector('[data-flip]');
      btn.textContent = all ? 'إغلاق الكل' : 'فتح الكل';
      btn.classList.toggle('hidden', boxes.length < 2);
    });
  }
  function apply(box) {
    const v = box.checked;
    if (box.dataset.tab) {
      setTab(box.dataset.tab, v);
      // إغلاق القسم لعامل يغلق الصلاحية التي لا تعمل إلا داخله
      const perm = Object.keys(NEEDS).find((k) => NEEDS[k] === box.dataset.tab);
      if (!v && perm && user()?.role !== 'cashier' && on.has(perm)) { on.delete(perm); const p = $(`[data-perm="${perm}"]`, el); if (p) p.checked = false; }
    } else if (box.dataset.cat) { if (v) cats.add(box.dataset.cat); else cats.delete(box.dataset.cat); }
    else if (box.dataset.perm) {
      const k = box.dataset.perm;
      if (v) on.add(k); else on.delete(k);
      if (v && who !== 'all' && NEEDS[k] && !tabOn(NEEDS[k])) { setTab(NEEDS[k], true); const t = $(`[data-tab="${NEEDS[k]}"]`, el); if (t) t.checked = true; }
    }
  }

  el.addEventListener('change', async (e) => {
    if (e.target.closest('[data-who]')) {
      const next = e.target.value;
      if (dirty() && !(await confirmDialog('لم تحفظ التغييرات. المتابعة دون حفظ؟', { okLabel: 'متابعة' }))) { e.target.value = who; return; }
      who = next; openGroup = ''; reset(); render(); return;
    }
    if (e.target.matches('[data-tab],[data-cat],[data-perm]')) { apply(e.target); paint(); }
  });
  el.addEventListener('click', async (e) => {
    const nav = e.target.closest('[data-nav]');
    if (nav) { openGroup = nav.dataset.nav; paint(); return; }
    const flip = e.target.closest('[data-flip]');
    if (flip) {
      const boxes = [...flip.closest('[data-group]').querySelectorAll('input:not(:disabled)')];
      const v = !boxes.every((b) => b.checked);
      boxes.forEach((b) => { b.checked = v; apply(b); });
      paint(); return;
    }
    const b = e.target.closest('[data-save]');
    if (!b) return;
    await withBusy(b, async () => {
      const keep = who !== 'all' && user()?.role === 'cashier' ? [...on].filter((k) => !roleSaved.includes(k)) : [...on];
      const { error } = who === 'all' ? await sb.rpc('perms_save', { p_perms: keep })
        : await sb.rpc('perms_user_put', { p_user: who, p_perms: keep, p_off: [...off], p_tabs: [...tabs], p_cats: [...cats].map(Number) });
      if (error) { toast(errMsg(error), 'error'); return; }
      toast(who === 'all' ? 'حُفظت صلاحيات كل الكاشيرية' : `حُفظت صلاحيات «${user()?.name || ''}»`, 'success');
      await load();
    });
  });
  load();
}
