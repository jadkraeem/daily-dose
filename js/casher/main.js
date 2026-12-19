// =========================================================
// Daily Dose — لوحة الكاشير والإدارة (القائمة الجانبية والتنقّل)
// =========================================================
import { DB_SCHEMA } from '../config.js?v=192';
import { money,
  sb, html, setHTML, $, $$, staffGate, signOut, setCurrency, soundButton, soundOn, audioReady, beep,
  toast, toastError, ROLE_LABELS, themeButtonTpl, fmtTime, opens, otherScreens, screensTpl, renderLogin,
} from '../common.js?v=192';
import { startOrdersFeed, orderPlace } from '../orders-feed.js?v=192';
import { mountAssistant } from '../assistant.js?v=192';
import { printThermal } from './thermal.js?v=192';
import { kitchenTpl, printKitchen } from './receipt.js?v=192';
import { remember, recall, isNetworkError, isOffline, startOffline, onOfflineChange, isOrderEntry } from '../offline.js?v=192';
import { mountNetBar } from './netbar.js?v=192';
import * as dashboardTab from './dashboard.js?v=192';
import * as posTab from './pos.js?v=192';
import * as ordersTab from './orders.js?v=192';
import * as shiftsTab from './shifts.js?v=192';
import * as expensesTab from './expenses.js?v=192';
import * as menuTab from './menu-admin.js?v=192';
import * as inventoryTab from './inventory.js?v=192';
import * as tablesTab from './tables.js?v=192';
import * as reservationsTab from './reservations.js?v=192';
import * as preordersTab from './preorders.js?v=192';
import { credit as creditTab, suppliers as suppliersTab } from './ledger.js?v=192';
import * as offersTab from './offers.js?v=192';
import * as eventsTab from './events.js?v=192';
import * as reportsTab from './reports.js?v=192';
import * as stocktakeTab from './stocktake.js?v=192';
import * as costingTab from './costing.js?v=192';
import { fmtQty, levelOf } from './ingredients.js?v=192';
import * as itemsReportTab from './items-report.js?v=192';
import * as backupTab from './backup.js?v=192';
import * as staffTab from './staff.js?v=192';
import * as wifiTab from './wifi.js?v=192';
import * as settingsTab from './settings.js?v=192';
import { reportLogout } from './report-push.js?v=192';
import * as printerTab from './printer.js?v=192';
import * as fxTab from './fx.js?v=192';
import * as employeesTab from './employees.js?v=192';
import * as helpTab from './help.js?v=192';
import * as auditTab from './audit.js?v=192';
import * as printLogTab from './print-history.js?v=192';
import { startPrintLog } from './printlog.js?v=192';
import * as loyaltyTab from './loyalty.js?v=192';
import * as alertsTab from './alerts.js?v=192';
import * as permsTab from './permissions.js?v=192';
import * as doorTab from './door-admin.js?v=192';
import { dutyBar } from '../door.js?v=192';

const M = ['manager'];
const MC = ['manager', 'cashier'];
const GROUPS = [
  { title: 'الشغل اليومي', tabs: [
    { key: 'alerts', icon: '🔔', label: 'الإخطارات', mod: alertsTab, roles: MC, alertBadge: true },
    { key: 'orders', icon: '🛒', label: 'الطلبات الواردة', mod: ordersTab, roles: MC, badge: true },
    { key: 'pos', icon: '🧾', label: 'طلب جديد (بيع)', mod: posTab, roles: MC },
    { key: 'shifts', icon: '💵', label: 'الوردية والصندوق', mod: shiftsTab, roles: MC },
    { key: 'print-log', icon: '🗂️', label: 'سجل الطباعة', mod: printLogTab, roles: MC },
    { key: 'loyalty', icon: '🎁', label: 'بطاقات الولاء', mod: loyaltyTab, roles: MC },
    { key: 'help', icon: '❓', label: 'المساعدة', mod: helpTab, roles: MC },
  ] },
  { title: 'المحل', tabs: [
    { key: 'menu', icon: '🍔', label: 'إدارة المنيو', mod: menuTab, roles: MC },
    { key: 'inventory', icon: '📦', label: 'المخزون والكميات', mod: inventoryTab, roles: MC, stock: true },
    { key: 'tables', icon: '🪑', label: 'إدارة الطاولات', mod: tablesTab, roles: MC },
    { key: 'reservations', icon: '📅', label: 'حجوزات الطاولات', mod: reservationsTab, roles: MC },
    { key: 'preorders', icon: '🚚', label: 'الطلبات المسبقة والتوصيل', mod: preordersTab, roles: MC },
    { key: 'credit', icon: '🤝', label: 'العملاء والديون', mod: creditTab, roles: MC },
    { key: 'offers', icon: '📢', label: 'إدارة العروض', mod: offersTab, roles: MC },
    { key: 'events', icon: '📅', label: 'إدارة الفعاليات', mod: eventsTab, roles: MC },
    { key: 'wifi', icon: '🛜', label: 'تتبع الشبكة (Wi-Fi)', mod: wifiTab, roles: MC },
    { key: 'expenses', icon: '💸', label: 'المصاريف', mod: expensesTab, roles: MC },
    { key: 'staff', icon: '🔑', label: 'حسابات الدخول', mod: staffTab, roles: MC },
    { key: 'printer', icon: '🖨️', label: 'إعدادات الطباعة', mod: printerTab, roles: MC },
    { key: 'backup', icon: '💾', label: 'النسخ الاحتياطي', mod: backupTab, roles: MC },
  ] },
  { title: 'صاحب المحل', tabs: [
    { key: 'dashboard', icon: '🏠', label: 'نظرة عامة', mod: dashboardTab, roles: MC },
    { key: 'fx', icon: '💱', label: 'سعر الصرف', mod: fxTab, roles: M, perm: 'prices' },
    { key: 'reports', icon: '📊', label: 'التقارير والمبيعات', mod: reportsTab, roles: M, perm: 'reports' },
    { key: 'items-report', icon: '🏆', label: 'تقرير الأصناف', mod: itemsReportTab, roles: M, perm: 'reports' },
    { key: 'suppliers', icon: '🚚', label: 'الموردون والمشتريات', mod: suppliersTab, roles: M, perm: 'suppliers' },
    { key: 'costing', icon: '🧮', label: 'التكلفة والمقادير', mod: costingTab, roles: M, perm: 'inventory' },
    { key: 'stocktake', icon: '📋', label: 'الجرد (يومي/أسبوعي/شهري)', mod: stocktakeTab, roles: M, perm: 'inventory' },
    { key: 'employees', icon: '👥', label: 'الموظفين والرواتب', mod: employeesTab, roles: M, perm: 'employees' },
    { key: 'audit', icon: '🕵️', label: 'سجل التتبع', mod: auditTab, roles: M, perm: 'audit' },
    { key: 'permissions', icon: '🛡️', label: 'الصلاحيات', mod: permsTab, roles: M },
    { key: 'door', icon: '⏱️', label: 'الدوام والدخول', mod: doorTab, roles: M },
    { key: 'settings', icon: '⚙️', label: 'الإعدادات', mod: settingsTab, roles: M, perm: 'settings' },
  ] },
];

const root = $('#app');

staffGate({
  root,
  allowed: ['manager', 'cashier'],
  open: opens.casher,   // عامل فتح له صاحب المحل أقساماً من هنا (dd_0059)
  title: 'تسجيل دخول الإدارة',
  login: (el, title) => { renderLogin(el, title); el.querySelector('.login-box')?.insertAdjacentHTML('beforeend', '<a class="btn btn-sm btn-ghost" href="app.html" style="margin-top:10px">دخول العمال بالرمز</a>'); },
  offline: true,
  onReady: async (profile) => {
    const ctx = {
      profile,
      isManager: profile.role === 'manager',
      isTill: ['manager', 'cashier'].includes(profile.role),   // غيرهما: عامل يرى ما فُتح له فقط
      perms: [],   // صلاحيات فتحها صاحب المحل للكاشير (dd_0046)
      can: (k) => ctx.isManager || ctx.perms.includes(k),
      settings: null,
      orders: [],
      ordersListeners: new Set(),
      expenseListeners: new Set(),   // انحسم طلب تعديل مصروف
      menuListeners: new Set(),   // تغيّر المنيو أو الأسعار
      async loadSettings() {
        let { data, error } = await sb.from('settings').select('*').maybeSingle();
        if (error && isNetworkError(error) && recall('settings')) { data = recall('settings'); error = null; }
        if (error) throw error;
        remember('settings', data);
        ctx.settings = data;
        setCurrency(data.currency);
        return data;
      },
      go: (key) => show(key),
    };
    try { await ctx.loadSettings(); } catch (e) { toastError(e); ctx.settings = { late_minutes: 15, currency: 'ل.س' }; }
    if (profile.role === 'cashier') {
      const { data: pm, error: pe } = await sb.rpc('my_perms');
      if (!pe && Array.isArray(pm)) { ctx.perms = pm; remember('perms', pm); } else ctx.perms = recall('perms') || [];
      // الأقسام التي أطفأها صاحب المحل لهذا الحساب (dd_0051)
      const { data: off, error: oe } = await sb.rpc('my_off');
      if (!oe && Array.isArray(off)) { ctx.off = off; remember('off', off); } else ctx.off = recall('off') || [];
    }
    const acc = profile.access;
    if (!ctx.isTill) ctx.perms = acc?.perms || [];
    const off = ctx.off || [];

    const groups = GROUPS.map((g) => ({ ...g, title: g.title === 'صاحب المحل' && profile.role !== 'manager' ? 'ملخّص' : g.title, tabs: g.tabs.filter((t) => (!ctx.isTill ? t.key === 'help' || acc?.tabs.includes(t.key) || (t.perm && ctx.can(t.perm)) : (t.roles.includes(profile.role) && !off.includes(t.key)) || (profile.role === 'cashier' && t.perm && ctx.can(t.perm)))) }))
      .filter((g) => g.tabs.length);
    const tabs = groups.flatMap((g) => g.tabs);
    ctx.tabs = tabs;   // لصفحة «المساعدة»
    const has = (...keys) => tabs.some((t) => keys.includes(t.key));
    const watch = ctx.isTill || has('alerts', 'orders');   // تنبيهات الطلبات والنداءات
    const home = otherScreens(profile, 'casher')[0];
    if (!tabs.length) {
      setHTML(root, html`<div class="login-screen"><div class="state"><h3>لا توجد أقسام مفتوحة لحسابك</h3><p>اطلب من صاحب المحل فتح ما تحتاجه من صفحة «الصلاحيات».</p>
        <button class="btn" id="logout" type="button">خروج</button></div></div>`);
      $('#logout').onclick = () => signOut();
      return;
    }

    setHTML(root, html`
      <div class="shell">
        <aside class="sidebar" id="sidebar" aria-label="القائمة">
          <div class="side-brand"><span class="brand">Daily Dose<small>CAFE & MORE</small></span></div>
          <nav class="side-nav">${groups.map((g) => html`
            <div class="side-group"><div class="side-title">${g.title}</div>
              ${g.tabs.map((t) => html`<button class="side-link" data-tab="${t.key}" type="button">
                <span class="side-ico" aria-hidden="true">${t.icon}</span><span>${t.label}</span>
                ${t.badge ? html`<span class="count hidden" id="new-count">0</span>` : ''}${t.alertBadge ? html`<span class="count hidden" id="alert-count">0</span>` : ''}${t.stock ? html`<span class="count hidden" id="stock-count">0</span>` : ''}</button>`)}
            </div>`)}
          </nav>
          <div class="side-user">
            <div><b>${profile.full_name}</b><small>${ROLE_LABELS[profile.role]}</small></div>
            ${home ? html`<a class="btn btn-sm" href="${home.page}">شاشتي</a>` : html`<button class="btn btn-sm btn-ghost" id="logout" type="button" title="تسجيل الخروج">خروج ⎋</button>`}
          </div>
        </aside>
        <div class="side-overlay" id="side-overlay"></div>

        <div class="main-area">
          <header class="topbar no-print"><div class="topbar-in">
            <button class="btn btn-sm burger" id="burger" type="button" aria-label="القائمة">☰</button>
            <h1 class="top-title" id="top-title"></h1>
            <span class="conn" id="conn" title="الاتصال اللحظي بالطلبات"></span>
            <span class="spacer"></span>
            <span class="shift-chip" id="shift-chip"></span>
            ${themeButtonTpl()}
            <button class="btn btn-sm" id="sound-btn" type="button">🔔 الصوت شغّال</button>
            <button class="btn btn-sm" id="auto-print" type="button" title="طباعة ورقة المطبخ تلقائيًا لطلبات الزبائن على هذا الجهاز">🎫</button>
            ${ctx.isTill ? html`<a class="btn btn-sm" href="kitchen.html">👨‍🍳 المطبخ</a>` : screensTpl(profile, 'casher')}
          </div></header>
          <div class="net-bar hidden no-print" id="net-bar" role="status"></div>
          ${dutyBar(profile)}
          <div class="work">
            <main class="page" id="tab-root"></main>
            <aside class="alerts no-print" id="alerts" aria-label="التنبيهات" aria-live="assertive"></aside>
          </div>
        </div>
      </div>`);

    if ($('#logout')) $('#logout').onclick = async () => { await reportLogout(); signOut(); };
    const soundBtn = $('#sound-btn');
    soundButton(soundBtn);

    // ---------- طباعة ورقة المطبخ تلقائيًا (الطبعة الأولى) ----------
    // شغّالة افتراضيًا على جهاز الكاشير، ومطفية لصاحب المحل (حتى ما تفتح طباعة على جواله)
    const AUTO_KEY = 'ddpro-auto-print';
    const autoPrint = () => { try { const v = localStorage.getItem(AUTO_KEY); return v ? v === 'on' : profile.role === 'cashier'; } catch { return profile.role === 'cashier'; } };
    const autoBtn = $('#auto-print');
    const paintAuto = () => {
      autoBtn.textContent = autoPrint() ? '🎫 طباعة تلقائية: شغّالة' : '🎫 طباعة تلقائية: مطفية';
      autoBtn.classList.toggle('btn-gold', autoPrint());
      autoBtn.setAttribute('aria-pressed', String(autoPrint()));
    };
    autoBtn.onclick = () => { try { localStorage.setItem(AUTO_KEY, autoPrint() ? 'off' : 'on'); } catch { /* تجاهل */ } paintAuto(); };
    paintAuto();
    if (!watch) { autoBtn.classList.add('hidden'); soundBtn.classList.add('hidden'); }
    const PRINTED_KEY = 'ddpro-printed-tickets';   // حتى ما تنطبع الورقة مرتين بنفس الجهاز
    function printNewTickets(list, ids) {
      if (!watch || !autoPrint()) return;
      let done = [];
      try { done = JSON.parse(localStorage.getItem(PRINTED_KEY) || '[]'); } catch { /* تجاهل */ }
      ids.forEach((id) => {
        const o = list.find((x) => x.id === id);
        const key = o && `${id}|${o.created_at}`;   // مع الوقت، لأن الأرقام ممكن ترجع من ١
        if (!o || o.created_by || o.ticket_at || done.includes(key)) return;   // طلبات الكاشير بتنطبع من نقطة البيع
        done.push(key);
        printKitchen(o, ctx);
      });
      try { localStorage.setItem(PRINTED_KEY, JSON.stringify(done.slice(-200))); } catch { /* تجاهل */ }
    }

    // ---------- الإخطارات: كل التنبيهات التلقائية بصفحة وحدة (تبويب «الإخطارات») ----------
    // برّا هالصفحة: صوت + رقم على التبويب بس، بلا نوافذ ولا عمود جانبي
    const LIFE_MS = 5 * 60000;
    const CALL = { waiter: '🙋 بدها الكرسون', charcoal: '🔥 بدها تغيير فحم', bill: '🧾 بدها الفاتورة' };
    const DISMISS_KEY = 'ddpro-dismissed-alerts';
    let calls = [];
    let cancelReqs = [];
    let editReqs = [];
    let expReqs = [];
    let stockLow = [];
    let ingLow = [];   // المواد الخام (dd_0033)
    const orderAlerts = new Map();   // رقم الطلب ← { at, place }
    const seenCalls = new Set();
    const fresh = (t) => Date.now() - t < LIFE_MS;
    const dismissed = () => { try { return JSON.parse(localStorage.getItem(DISMISS_KEY) || '[]'); } catch { return []; } };
    ctx.notices = [];
    ctx.noticeListeners = new Set();
    const mine = (r) => r.requested_by === profile.id;
    function paintAlerts() {
      if (!watch) return;
      const hidden = dismissed();
      const list = [
        ...calls.filter((c) => fresh(Date.parse(c.created_at))).map((c) => ({ key: `c${c.id}`, id: c.id, kind: 'call', at: Date.parse(c.created_at), title: `طاولة ${c.table_number}`, text: CALL[c.kind] })),
        ...ctx.orders.filter((o) => !o.ticket_at && o.status !== 'cancelled').map((o) => ({ key: `t${o.id}`, id: o.id, kind: 'ticket', at: Date.parse(o.created_at), title: orderPlace(o), text: `🎫 طلب #${o.id} ما انطبع للمطبخ` })),
        ...[...orderAlerts].filter(([id, o]) => fresh(o.at) && !hidden.includes(`${id}|${o.at}`)).map(([id, o]) => ({ key: `o${id}`, id, kind: 'order', at: o.at, title: o.place, text: `🛒 طلب جديد #${id}` })),
        ...cancelReqs.filter((r) => ctx.isManager || mine(r)).map((r) => ({ key: `x${r.id}`, id: r.id, kind: 'cancel', at: Date.parse(r.requested_at), title: `طلب حذف · #${r.order_id}`, text: ctx.isManager ? `${r.requested_by_name || 'كاشير'}: ${r.reason}` : 'ناطر موافقة صاحب المحل', req: r })),
        ...editReqs.filter((r) => ctx.isManager || mine(r)).map((r) => ({ key: `e${r.id}`, id: r.id, kind: 'edit', at: Date.parse(r.requested_at), title: `تعديل طلب · #${r.order_id}`, text: ctx.isManager ? `${r.requested_by_name || 'كاشير'}: ${r.reason}` : 'ناطر موافقة صاحب المحل', req: r })),
        ...expReqs.filter((r) => ctx.isManager || mine(r)).map((r) => ({ key: `p${r.id}`, id: r.id, kind: 'expense', at: Date.parse(r.requested_at), title: `${r.changes.void ? 'إلغاء' : 'تعديل'} مصروف · ${money(r.before.amount)}`, text: ctx.isManager ? `${r.requested_by_name || 'كاشير'}: ${r.reason}` : 'ناطر موافقة صاحب المحل', req: r })),
        ...stockLow.map((i) => ({ key: `s${i.id}`, id: i.id, kind: 'stock', at: 0, title: i.name, text: i.stock_qty <= 0 ? '⛔ نفد من المخزون' : `⚠️ قرّب يخلص: باقي ${i.stock_qty}` })),
        ...ingLow.map((i) => ({ key: `i${i.id}`, id: i.id, kind: 'stock', at: 0, title: i.name, text: Number(i.stock_qty) <= 0 ? '⛔ مادة خام خلصت' : `⚠️ مادة خام قرّبت تخلص: باقي ${fmtQty(i.stock_qty, i.unit)}` })),
      ].sort((x, y) => y.at - x.at);
      ctx.notices = list;
      // العمود الجانبي: نداءات الطاولات والطلبات الجديدة وورقة المطبخ (بيضلّوا كمان بصفحة «الإخطارات»)
      const now = list.filter((n) => ['call', 'order', 'ticket'].includes(n.kind));
      setHTML($('#alerts'), now.length ? html`<h2>التنبيهات <span class="num">(${now.length})</span></h2>
        ${now.map((n) => html`<article class="alert-card ${n.kind}" data-key="${n.key}">
          <b>${n.title}</b><span>${n.text}</span>
          <small class="num">${fmtTime(n.at)}${n.kind === 'ticket' ? ' · تذكير كل دقيقة' : ` · بينمسح بعد ${Math.max(1, Math.ceil((LIFE_MS - (Date.now() - n.at)) / 60000))} د`}</small>
          ${n.kind === 'ticket' ? html`<button class="btn btn-sm btn-gold" data-col-act="ticket" type="button">🎫 اطبع للمطبخ</button>`
            : html`<button class="btn btn-sm btn-gold" data-col-act="${n.kind === 'call' ? 'call' : 'seen'}" type="button">✓ تم</button>`}</article>`)}` : '');
      const badge = $('#alert-count');
      if (badge) { badge.textContent = list.length; badge.classList.toggle('hidden', !list.length); }
      ctx.noticeListeners.forEach((fn) => fn(list));
    }
    async function loadCalls() {
      if (!watch) return;
      const { data, error } = await sb.from('service_calls').select('id, table_number, kind, created_at')
        .is('done_at', null).gte('created_at', new Date(Date.now() - LIFE_MS).toISOString()).order('id');
      if (error) return;
      calls = data;
      if (calls.some((c) => !seenCalls.has(c.id))) beep(3);
      calls.forEach((c) => seenCalls.add(c.id));
      paintAlerts();
    }
    async function loadRequests() {
      if (!watch) return;
      const [c, e, x] = await Promise.all([
        sb.from('cancel_requests').select('*').eq('status', 'pending').order('id'),
        sb.from('edit_requests').select('*').eq('status', 'pending').order('id'),
        sb.from('expense_requests').select('*').eq('status', 'pending').order('id'),
      ]);
      if (!x.error) expReqs = x.data;
      if (!c.error) cancelReqs = c.data;
      if (!e.error) editReqs = e.data;
      paintAlerts();
    }
    function trackOrderAlerts(list) {
      const open = new Set(list.filter((o) => o.status === 'new' && !o.created_by).map((o) => o.id));
      list.forEach((o) => { if (open.has(o.id)) orderAlerts.set(o.id, { at: Date.parse(o.created_at), place: orderPlace(o) }); });
      [...orderAlerts.keys()].forEach((id) => { if (!open.has(id)) orderAlerts.delete(id); });
      paintAlerts();
    }
    /** أزرار صفحة الإخطارات */
    ctx.noticeAction = async (act, n) => {
      if (act === 'ticket') { const o = ctx.orders.find((x) => x.id === n.id); if (o) await printKitchen(o, ctx); paintAlerts(); return; }
      if (act === 'seen') {
        try { localStorage.setItem(DISMISS_KEY, JSON.stringify([...dismissed(), `${n.id}|${orderAlerts.get(n.id)?.at}`].slice(-200))); } catch { /* تجاهل */ }
        orderAlerts.delete(n.id); paintAlerts(); return;
      }
      if (act === 'call') { const { error } = await sb.rpc('resolve_call', { p_id: n.id }); if (error) toastError(error); loadCalls(); return; }
      if (act === 'cancel-yes' || act === 'cancel-no') {
        const { error } = await sb.rpc('decide_cancel', { p_id: n.id, p_approve: act === 'cancel-yes' });
        if (error) toastError(error); else toast(act === 'cancel-yes' ? 'انحذف الطلب' : 'انرفض طلب الحذف', 'success');
        loadRequests(); ctx.feed?.reload(); return;
      }
      if (act === 'edit-yes' || act === 'edit-no') {
        const { error } = await sb.rpc('decide_order_edit', { p_id: n.id, p_approve: act === 'edit-yes' });
        if (error) toastError(error); else toast(act === 'edit-yes' ? 'انطبق التعديل' : 'انرفض التعديل', 'success');
        loadRequests(); ctx.feed?.reload(); return;
      }
      if (act === 'expense-yes' || act === 'expense-no') {
        const { error } = await sb.rpc('decide_expense_edit', { p_id: n.id, p_approve: act === 'expense-yes' });
        if (error) toastError(error); else toast(act === 'expense-yes' ? 'انطبق تعديل المصروف' : 'انرفض التعديل', 'success');
        loadRequests(); ctx.refreshShift?.(); ctx.expenseListeners.forEach((fn) => fn()); return;
      }
      if (act === 'go') show(n.go);
    };
    ctx.loadRequests = loadRequests;
    $('#alerts').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-col-act]');
      if (!b) return;
      const n = ctx.notices.find((x) => x.key === b.closest('[data-key]').dataset.key);
      if (!n) return;
      b.disabled = true;
      await ctx.noticeAction(b.dataset.colAct, n);
    });
    sb.channel('approval-requests')
      .on('postgres_changes', { event: '*', schema: DB_SCHEMA, table: 'cancel_requests' }, (p) => { if (p.eventType === 'INSERT' && ctx.isManager) beep(2); loadRequests(); })
      .on('postgres_changes', { event: '*', schema: DB_SCHEMA, table: 'edit_requests' }, (p) => { if (p.eventType === 'INSERT' && ctx.isManager) beep(2); loadRequests(); })
      .on('postgres_changes', { event: '*', schema: DB_SCHEMA, table: 'expense_requests' }, (p) => { if (p.eventType === 'INSERT' && ctx.isManager && p.new?.status === 'pending') beep(2); loadRequests(); ctx.expenseListeners.forEach((fn) => fn()); })
      .subscribe();
    loadRequests();
    sb.channel('service-calls').on('postgres_changes', { event: '*', schema: DB_SCHEMA, table: 'service_calls' }, loadCalls).subscribe();
    let ticks = 0;
    setInterval(() => {
      ticks += 1;
      paintAlerts();   // يمسح اللي صار عمره خمس دقايق
      // تذكير كل دقيقة بالطلبات اللي ما انطبعتلها ورقة مطبخ
      if (ticks % 6 === 0) {
        const late = ctx.orders.filter((o) => !o.ticket_at && o.status !== 'cancelled');
        if (watch && late.length) beep(2);   // التفاصيل بصفحة «الإخطارات»
      }
      if (ticks % 2 === 0) { loadCalls(); if (calls.some((c) => fresh(Date.parse(c.created_at)))) beep(2); }
    }, 10000);
    loadCalls();

    const sidebar = $('#sidebar');
    const closeSide = () => document.body.classList.remove('side-open');
    $('#burger').onclick = () => document.body.classList.toggle('side-open');
    $('#side-overlay').onclick = closeSide;

    // ---------- التنقّل مع حركة سلسة ----------
    const tabRoot = $('#tab-root');
    let current = null;
    function show(key) {
      const tab = tabs.find((t) => t.key === key) || tabs[0];
      if (current?.key === tab.key) { closeSide(); return; }
      if (current?.unmount) current.unmount();
      $$('.side-link', sidebar).forEach((b) => {
        const on = b.dataset.tab === tab.key;
        b.classList.toggle('on', on);
        b.setAttribute('aria-current', on ? 'page' : 'false');
      });
      $('#top-title').textContent = `${tab.icon} ${tab.label}`;
      const host = document.createElement('div');   // عنصر جديد لكل قسم (لا تتراكم الأحداث)
      host.className = 'tab-anim';
      tabRoot.replaceChildren(host);
      current = { key: tab.key, unmount: tab.mod.mount(host, ctx) };
      // الحركة عند الدخول فقط، وليس عند كل تحديث لحظي
      setTimeout(() => host.classList.remove('tab-anim'), 900);
      if (location.hash !== `#${tab.key}`) history.replaceState(null, '', `#${tab.key}`);
      closeSide();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    sidebar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tab]');
      if (b) show(b.dataset.tab);
    });
    window.addEventListener('hashchange', () => show(location.hash.slice(1)));

    // ---------- حالة الوردية في الأعلى ----------
    ctx.refreshShift = async () => {
      const { data, error } = await sb.rpc('shift_summary');
      if (error && isNetworkError(error)) ctx.shift = recall('shift');
      else { ctx.shift = data || null; if (!error) remember('shift', ctx.shift); }
      const chip = $('#shift-chip');
      if (!chip) return;
      chip.className = `shift-chip ${ctx.shift ? 'open' : 'closed'}`;
      chip.textContent = ctx.shift ? '● الوردية مفتوحة' : '○ لا توجد وردية';
      if (has('shifts')) chip.onclick = () => show('shifts');
      else if (!ctx.isTill) chip.classList.add('hidden');
    };
    ctx.refreshShift();

    // ---------- تنبيهات المخزون (من أي قسم) ----------
    let stockSeen = null;   // رقم الصنف ← 'low' أو 'out'
    ctx.checkStock = async () => {
      if (!watch && !has('inventory')) return;
      const [{ data, error }, ing] = await Promise.all([
        sb.from('menu_items').select('id, name, track_stock, stock_qty, low_stock_threshold').eq('track_stock', true),
        sb.rpc('ingredients_stock'),
      ]);
      if (error) return;
      const low = data.filter((i) => i.stock_qty <= i.low_stock_threshold);
      // المواد الخام: إذا القاعدة لسا ما فيها الميزة (أو بلا نت) منكمّل بالأصناف بس
      const ingL = ing.error ? ingLow : (ing.data || []).filter((i) => levelOf(i) !== 'ok');
      const badge = $('#stock-count');
      const total = low.length + ingL.length;
      if (badge) { badge.textContent = total; badge.classList.toggle('hidden', !total); }
      const level = (i) => (Number(i.stock_qty) <= 0 ? 'out' : 'low');
      const all = [...low.map((i) => ['s' + i.id, level(i)]), ...ingL.map((i) => ['i' + i.id, level(i)])];
      const fresh = all.filter(([k, l]) => stockSeen?.get(k) !== l);
      const first = stockSeen === null;
      stockSeen = new Map(all);
      stockLow = low;
      ingLow = ingL;
      paintAlerts();
      if (watch && fresh.length && !first) beep(2);   // التفاصيل بصفحة «الإخطارات»
    };
    let stockTimer;
    const stockSoon = () => { clearTimeout(stockTimer); stockTimer = setTimeout(ctx.checkStock, 500); };
    ctx.ordersListeners.add(stockSoon);
    let menuTimer;
    sb.channel('menu-updates').on('broadcast', { event: 'changed' }, () => {
      stockSoon();
      clearTimeout(menuTimer);
      menuTimer = setTimeout(() => { ctx.loadSettings().catch(() => {}); ctx.menuListeners.forEach((fn) => fn()); }, 600);   // الإعدادات كمان (شكل الفاتورة…)
    }).subscribe();
    setInterval(ctx.checkStock, 30000);
    ctx.checkStock();

    // ---------- الطلبات اللحظية (تعمل في كل الأقسام) ----------
    ctx.feed = startOrdersFeed({
      mode: 'till',
      onChange: (list, { newIds: allNew }) => {
        ctx.orders = list;
        // لا تنبيه على طلب أدخله الكاشير نفسه من نقطة البيع
        const newIds = allNew.filter((id) => list.find((o) => o.id === id)?.created_by !== profile.id);
        const n = list.filter((o) => o.status === 'new').length;
        const badge = $('#new-count');
        if (badge) { badge.textContent = n; badge.classList.toggle('hidden', n === 0); }
        document.title = n ? `(${n}) Daily Dose — الكاشير` : 'Daily Dose — الكاشير والإدارة';
        if (watch && newIds.length) {
          beep(3);   // التفاصيل بصفحة «الإخطارات» وعلى «الطلبات الواردة»
          if (soundOn() && !audioReady()) toast('اضغط بأي مكان ليشتغل صوت التنبيه.', 'error');
          printNewTickets(list, newIds);
        }
        trackOrderAlerts(list);
        ctx.ordersListeners.forEach((fn) => fn(list, allNew));
      },
      onConn: (s) => { const c = $('#conn'); if (c) c.className = `conn ${s}`; },
      onError: (e) => { if (!isNetworkError(e)) toastError(e); },   // الانقطاع إله شريط خاص
    });


    startPrintLog(profile.id);
    mountNetBar($('#net-bar'), ctx);
    if (ctx.isTill) backupTab.startBackupScheduler();   // النسخة التلقائية (يومي/أسبوعي) على هالجهاز
    startOffline({
      onSynced: (all) => {
        // التحصيل اللي انعمل بدون نت: انطبعت فاتورته من الجهاز، فمنسجّل «انطبعت»
        const pays = all.filter((d) => d.entry.kind === 'pay');
        if (pays.length) {
          Promise.all(pays.map((d) => sb.rpc('mark_printed', { p_order_id: d.data.order_id }))).finally(() => ctx.feed?.reload());
          const short = pays.filter((d) => d.data.short > 0);
          if (short.length) toast(`انتبه: ${short.map((d) => `طلب #${d.data.order_id} صار أغلى بـ ${d.data.short} من المبلغ اللي انقبض`).join('، ')}`, 'error', 12000);
          else toast(pays.length === 1 ? `ارتفع تحصيل الطلب #${pays[0].data.order_id}` : `ارتفع ${pays.length} تحصيل كانوا ناطرين`, 'success', 6000);
        }
        // المصاريف المسجّلة بدون إنترنت
        const exps = all.filter((d) => d.entry.kind === 'expense');
        if (exps.length) {
          toast(exps.length === 1 ? `رُفع مصروف ${exps[0].entry.amount} المسجّل بدون إنترنت` : `رُفعت ${exps.length} مصاريف مسجّلة بدون إنترنت`, 'success', 6000);
          ctx.expenseListeners?.forEach((fn) => fn());
        }
        const done = all.filter((d) => isOrderEntry(d.entry));
        if (!done.length) { ctx.refreshShift(); return; }
        const changed = done.filter((d) => d.data.total !== d.entry.total);
        if (changed.length) toast(`انتبه: ${changed.map((d) => `${d.entry.no} صار #${d.data.order_id} بمبلغ ${d.data.total} (على الجهاز ${d.entry.total})`).join('، ')}`, 'error', 12000);
        else toast(done.length === 1 ? `ارتفع الطلب ${done[0].entry.no} وصار #${done[0].data.order_id}` : `ارتفعت ${done.length} طلبات كانت ناطرة`, 'success', 6000);
        // انطبعت ورقتها وقت انحفظت بدون نت: منسجّلها ومنضمها لطلب الطاولة
        Promise.all(done.map((d) => printKitchen({ id: d.data.order_id }, ctx, { print: false }))).finally(() => ctx.feed?.reload());
        ctx.refreshShift();
      },
    });
    let lastOffline = isOffline();
    onOfflineChange(() => { const off = isOffline(); if (lastOffline && !off) { ctx.refreshShift(); ctx.feed?.reload(); } lastOffline = off; });
    show(location.hash.slice(1) || (isOffline() ? 'pos' : ctx.isManager ? 'dashboard' : ctx.isTill ? 'orders' : tabs.find((t) => t.key !== 'help')?.key));
    if (ctx.isTill) mountAssistant(profile);
  },
});
