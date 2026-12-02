// =========================================================
// Daily Dose — لوحة الكاشير والإدارة (القائمة الجانبية والتنقّل)
// =========================================================
import { DB_SCHEMA } from '../config.js?v=139';
import {
  sb, html, setHTML, $, $$, staffGate, signOut, setCurrency, soundButton, soundOn, audioReady, beep,
  toast, toastError, ROLE_LABELS, themeButtonTpl, fmtTime,
} from '../common.js?v=139';
import { startOrdersFeed, orderPlace } from '../orders-feed.js?v=139';
import { mountAssistant } from '../assistant.js?v=139';
import { printThermal } from './thermal.js?v=139';
import { kitchenTpl, printKitchen } from './receipt.js?v=139';
import { remember, recall, isNetworkError, isOffline, startOffline, onOfflineChange } from '../offline.js?v=139';
import { mountNetBar } from './netbar.js?v=139';
import * as dashboardTab from './dashboard.js?v=139';
import * as posTab from './pos.js?v=139';
import * as ordersTab from './orders.js?v=139';
import * as shiftsTab from './shifts.js?v=139';
import * as expensesTab from './expenses.js?v=139';
import * as menuTab from './menu-admin.js?v=139';
import * as inventoryTab from './inventory.js?v=139';
import * as tablesTab from './tables.js?v=139';
import * as offersTab from './offers.js?v=139';
import * as eventsTab from './events.js?v=139';
import * as reportsTab from './reports.js?v=139';
import * as stocktakeTab from './stocktake.js?v=139';
import * as itemsReportTab from './items-report.js?v=139';
import * as backupTab from './backup.js?v=139';
import * as staffTab from './staff.js?v=139';
import * as wifiTab from './wifi.js?v=139';
import * as settingsTab from './settings.js?v=139';
import * as printerTab from './printer.js?v=139';
import * as fxTab from './fx.js?v=139';
import * as employeesTab from './employees.js?v=139';
import * as auditTab from './audit.js?v=139';
import * as loyaltyTab from './loyalty.js?v=139';

const M = ['manager'];
const MC = ['manager', 'cashier'];
const GROUPS = [
  { title: 'الشغل اليومي', tabs: [
    { key: 'orders', icon: '🛒', label: 'الطلبات الواردة', mod: ordersTab, roles: MC, badge: true },
    { key: 'pos', icon: '🧾', label: 'طلب جديد (بيع)', mod: posTab, roles: MC },
    { key: 'shifts', icon: '💵', label: 'الوردية والصندوق', mod: shiftsTab, roles: MC },
    { key: 'loyalty', icon: '🎁', label: 'بطاقات الولاء', mod: loyaltyTab, roles: MC },
  ] },
  { title: 'المحل', tabs: [
    { key: 'menu', icon: '🍔', label: 'إدارة المنيو', mod: menuTab, roles: MC },
    { key: 'inventory', icon: '📦', label: 'المخزون والكميات', mod: inventoryTab, roles: MC, stock: true },
    { key: 'tables', icon: '🪑', label: 'إدارة الطاولات', mod: tablesTab, roles: MC },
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
    { key: 'fx', icon: '💱', label: 'سعر الصرف', mod: fxTab, roles: M },
    { key: 'reports', icon: '📊', label: 'التقارير والمبيعات', mod: reportsTab, roles: M },
    { key: 'items-report', icon: '🏆', label: 'تقرير الأصناف', mod: itemsReportTab, roles: M },
    { key: 'stocktake', icon: '📋', label: 'الجرد (يومي/أسبوعي/شهري)', mod: stocktakeTab, roles: M },
    { key: 'employees', icon: '👥', label: 'الموظفين والرواتب', mod: employeesTab, roles: M },
    { key: 'audit', icon: '🕵️', label: 'سجل التتبع', mod: auditTab, roles: M },
    { key: 'settings', icon: '⚙️', label: 'الإعدادات', mod: settingsTab, roles: M },
  ] },
];

const root = $('#app');

staffGate({
  root,
  allowed: ['manager', 'cashier'],
  title: 'تسجيل دخول الإدارة',
  offline: true,
  onReady: async (profile) => {
    const ctx = {
      profile,
      isManager: profile.role === 'manager',
      settings: null,
      orders: [],
      ordersListeners: new Set(),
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

    const groups = GROUPS.map((g) => ({ ...g, title: g.title === 'صاحب المحل' && profile.role !== 'manager' ? 'ملخّص' : g.title, tabs: g.tabs.filter((t) => t.roles.includes(profile.role)) }))
      .filter((g) => g.tabs.length);
    const tabs = groups.flatMap((g) => g.tabs);

    setHTML(root, html`
      <div class="shell">
        <aside class="sidebar" id="sidebar" aria-label="القائمة">
          <div class="side-brand"><span class="brand">Daily Dose<small>CAFE & MORE</small></span></div>
          <nav class="side-nav">${groups.map((g) => html`
            <div class="side-group"><div class="side-title">${g.title}</div>
              ${g.tabs.map((t) => html`<button class="side-link" data-tab="${t.key}" type="button">
                <span class="side-ico" aria-hidden="true">${t.icon}</span><span>${t.label}</span>
                ${t.badge ? html`<span class="count hidden" id="new-count">0</span>` : ''}${t.stock ? html`<span class="count hidden" id="stock-count">0</span>` : ''}</button>`)}
            </div>`)}
          </nav>
          <div class="side-user">
            <div><b>${profile.full_name}</b><small>${ROLE_LABELS[profile.role]}</small></div>
            <button class="btn btn-sm btn-ghost" id="logout" type="button" title="تسجيل الخروج">خروج ⎋</button>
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
            <a class="btn btn-sm" href="kitchen.html">👨‍🍳 المطبخ</a>
          </div></header>
          <div class="net-bar hidden no-print" id="net-bar" role="status"></div>
          <div class="work">
            <main class="page" id="tab-root"></main>
            <aside class="alerts no-print" id="alerts" aria-label="التنبيهات" aria-live="assertive"></aside>
          </div>
        </div>
      </div>`);

    $('#logout').onclick = () => signOut();
    const soundBtn = $('#sound-btn');
    soundButton(soundBtn);

    // ---------- طباعة ورقة المطبخ تلقائيًا (الطبعة الأولى) ----------
    // شغّالة افتراضيًا على جهاز الكاشير، ومطفية لصاحب المحل (حتى ما تفتح طباعة على جواله)
    const AUTO_KEY = 'ddpro-auto-print';
    const autoPrint = () => { try { const v = localStorage.getItem(AUTO_KEY); return v ? v === 'on' : !ctx.isManager; } catch { return !ctx.isManager; } };
    const autoBtn = $('#auto-print');
    const paintAuto = () => {
      autoBtn.textContent = autoPrint() ? '🎫 طباعة تلقائية: شغّالة' : '🎫 طباعة تلقائية: مطفية';
      autoBtn.classList.toggle('btn-gold', autoPrint());
      autoBtn.setAttribute('aria-pressed', String(autoPrint()));
    };
    autoBtn.onclick = () => { try { localStorage.setItem(AUTO_KEY, autoPrint() ? 'off' : 'on'); } catch { /* تجاهل */ } paintAuto(); };
    paintAuto();
    const PRINTED_KEY = 'ddpro-printed-tickets';   // حتى ما تنطبع الورقة مرتين بنفس الجهاز
    function printNewTickets(list, ids) {
      if (!autoPrint()) return;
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

    // ---------- عمود التنبيهات: نداءات الطاولات وطلبات الزبائن ----------
    // كل تنبيه بينمسح لحاله بعد ٥ دقايق، أو بكبسة «تم»
    const LIFE_MS = 5 * 60000;
    const CALL = { waiter: '🙋 بدها الكرسون', charcoal: '🔥 بدها تغيير فحم', bill: '🧾 بدها الفاتورة' };
    const DISMISS_KEY = 'ddpro-dismissed-alerts';
    let calls = [];
    const orderAlerts = new Map();   // رقم الطلب ← { at, place }
    const seenCalls = new Set();
    const fresh = (t) => Date.now() - t < LIFE_MS;
    const dismissed = () => { try { return JSON.parse(localStorage.getItem(DISMISS_KEY) || '[]'); } catch { return []; } };
    function paintAlerts() {
      const hidden = dismissed();
      const list = [
        ...calls.filter((c) => fresh(Date.parse(c.created_at))).map((c) => ({ key: `c${c.id}`, id: c.id, kind: 'call', at: Date.parse(c.created_at), title: `طاولة ${c.table_number}`, text: CALL[c.kind] })),
        ...ctx.orders.filter((o) => !o.ticket_at && o.status !== 'cancelled').map((o) => ({ key: `t${o.id}`, id: o.id, kind: 'ticket', at: Date.parse(o.created_at), title: orderPlace(o), text: `🎫 طلب #${o.id} ما انطبع للمطبخ` })),
        ...[...orderAlerts].filter(([id, o]) => fresh(o.at) && !hidden.includes(`${id}|${o.at}`)).map(([id, o]) => ({ key: `o${id}`, id, kind: 'order', at: o.at, title: o.place, text: `🛒 طلب جديد #${id}` })),
      ].sort((x, y) => y.at - x.at);
      setHTML($('#alerts'), list.length ? html`<h2>التنبيهات <span class="num">(${list.length})</span></h2>
        ${list.map((n) => html`<article class="alert-card ${n.kind}" data-key="${n.key}">
          <b>${n.title}</b><span>${n.text}</span>
          <small class="num">${fmtTime(n.at)}${n.kind === 'ticket' ? ' · تذكير كل دقيقة' : ` · بينمسح بعد ${Math.max(1, Math.ceil((LIFE_MS - (Date.now() - n.at)) / 60000))} د`}</small>
          ${n.kind === 'ticket' ? html`<button class="btn btn-sm btn-gold" data-ticket-print="${n.id}" type="button">🎫 اطبع للمطبخ</button>`
            : html`<button class="btn btn-sm btn-gold" data-done="${n.id}" data-kind="${n.kind}" type="button">✓ تم</button>`}</article>`)}` : '');
    }
    async function loadCalls() {
      const { data, error } = await sb.from('service_calls').select('id, table_number, kind, created_at')
        .is('done_at', null).gte('created_at', new Date(Date.now() - LIFE_MS).toISOString()).order('id');
      if (error) return;
      calls = data;
      if (calls.some((c) => !seenCalls.has(c.id))) beep(3);
      calls.forEach((c) => seenCalls.add(c.id));
      paintAlerts();
    }
    function trackOrderAlerts(list) {
      const open = new Set(list.filter((o) => o.status === 'new' && !o.created_by).map((o) => o.id));
      list.forEach((o) => { if (open.has(o.id)) orderAlerts.set(o.id, { at: Date.parse(o.created_at), place: orderPlace(o) }); });
      [...orderAlerts.keys()].forEach((id) => { if (!open.has(id)) orderAlerts.delete(id); });
      paintAlerts();
    }
    $('#alerts').addEventListener('click', async (e) => {
      const tp = e.target.closest('[data-ticket-print]');
      if (tp) {
        const o = ctx.orders.find((x) => x.id === Number(tp.dataset.ticketPrint));
        tp.disabled = true;
        if (o) await printKitchen(o, ctx);
        paintAlerts();
        return;
      }
      const b = e.target.closest('[data-done]');
      if (!b) return;
      const id = Number(b.dataset.done);
      if (b.dataset.kind === 'order') {
        try { localStorage.setItem(DISMISS_KEY, JSON.stringify([...dismissed(), `${id}|${orderAlerts.get(id)?.at}`].slice(-200))); } catch { /* تجاهل */ }
        orderAlerts.delete(id);
        paintAlerts();
        return;
      }
      b.disabled = true;
      const { error } = await sb.rpc('resolve_call', { p_id: id });
      if (error) toastError(error);
      loadCalls();
    });
    sb.channel('service-calls').on('postgres_changes', { event: '*', schema: DB_SCHEMA, table: 'service_calls' }, loadCalls).subscribe();
    let ticks = 0;
    setInterval(() => {
      ticks += 1;
      paintAlerts();   // يمسح اللي صار عمره خمس دقايق
      // تذكير كل دقيقة بالطلبات اللي ما انطبعتلها ورقة مطبخ
      if (ticks % 6 === 0) {
        const late = ctx.orders.filter((o) => !o.ticket_at && o.status !== 'cancelled');
        if (late.length) { beep(2); toast(`🎫 ${late.length === 1 ? `طلب #${late[0].id}` : `${late.length} طلبات`} ما انطبع للمطبخ`, 'error', 6000); }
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
      chip.onclick = () => show('shifts');
    };
    ctx.refreshShift();

    // ---------- تنبيهات المخزون (من أي قسم) ----------
    let stockSeen = null;   // رقم الصنف ← 'low' أو 'out'
    ctx.checkStock = async () => {
      const { data, error } = await sb.from('menu_items').select('id, name, track_stock, stock_qty, low_stock_threshold').eq('track_stock', true);
      if (error) return;
      const low = data.filter((i) => i.stock_qty <= i.low_stock_threshold);
      const badge = $('#stock-count');
      if (badge) { badge.textContent = low.length; badge.classList.toggle('hidden', !low.length); }
      const level = (i) => (i.stock_qty <= 0 ? 'out' : 'low');
      const fresh = low.filter((i) => stockSeen?.get(i.id) !== level(i));
      const first = stockSeen === null;
      stockSeen = new Map(low.map((i) => [i.id, level(i)]));
      if (!fresh.length) return;
      if (first || fresh.length > 1) toast(`⚠️ المخزون: ${fresh.length} ${fresh.length === 1 ? 'صنف بدو' : 'أصناف بدها'} توريد`, 'error', 7000);
      else toast(fresh[0].stock_qty <= 0 ? `⛔ نفد «${fresh[0].name}»` : `⚠️ «${fresh[0].name}» قرّب يخلص: باقي ${fresh[0].stock_qty}`, 'error', 7000);
      if (!first) beep(2);
    };
    let stockTimer;
    const stockSoon = () => { clearTimeout(stockTimer); stockTimer = setTimeout(ctx.checkStock, 500); };
    ctx.ordersListeners.add(stockSoon);
    let menuTimer;
    sb.channel('menu-updates').on('broadcast', { event: 'changed' }, () => {
      stockSoon();
      clearTimeout(menuTimer);
      menuTimer = setTimeout(() => ctx.menuListeners.forEach((fn) => fn()), 600);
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
        if (newIds.length) {
          beep(3);
          const t = list.find((o) => o.id === newIds[0]);
          toast(newIds.length > 1 ? `${newIds.length} طلبات جديدة` : `طلب جديد #${newIds[0]} — ${t ? orderPlace(t) : ''}`);
          if (soundOn() && !audioReady()) toast('اضغط بأي مكان ليشتغل صوت التنبيه.', 'error');
          printNewTickets(list, newIds);
        }
        trackOrderAlerts(list);
        ctx.ordersListeners.forEach((fn) => fn(list, allNew));
      },
      onConn: (s) => { const c = $('#conn'); if (c) c.className = `conn ${s}`; },
      onError: (e) => { if (!isNetworkError(e)) toastError(e); },   // الانقطاع إله شريط خاص
    });

    if (ctx.isManager) {
      sb.channel('cancel-alerts').on('postgres_changes', { event: 'INSERT', schema: DB_SCHEMA, table: 'cancel_requests' }, (p) => {
        beep(2); toast(`طلب حذف للطلب #${p.new.order_id}: وافق أو ارفض من «الطلبات الواردة»`, 'error', 7000);
      }).subscribe();
    }

    mountNetBar($('#net-bar'), ctx);
    backupTab.startBackupScheduler();   // النسخة التلقائية (يومي/أسبوعي) على هالجهاز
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
        const done = all.filter((d) => d.entry.kind !== 'pay');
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
    show(location.hash.slice(1) || (isOffline() ? 'pos' : ctx.isManager ? 'dashboard' : 'orders'));
    mountAssistant(profile);
  },
});
