/* =========================================================
   Daily Dose Pro — قاعدة بيانات محلية لنسخة التطوير
   تحلّ محلّ مكتبة Supabase: البيانات محفوظة بالمتصفح فقط، بنفس قواعد السيرفر (التسعير، المخزون، الورديات، الصلاحيات).
   ========================================================= */
(function () {
  'use strict';

  const DB_KEY = 'ddpro-db-v7';
  const GUIDE_KEY = 'ddpro-guide';
  const SESSION_PREFIX = 'ddpro-session:';
  const DEMO_IP = '203.0.113.25';
  const PASSWORD = 'dd1234';   // كلمة سر التجربة المحلية فقط
  const bc = 'BroadcastChannel' in window ? new BroadcastChannel('ddpro') : null;

  const USERS = {
    'owner@dd.local': { id: 'd0000000-0000-4000-8000-000000000001', role: 'manager', full_name: 'صاحب المحل' },
    'cashier1@dd.local': { id: 'd0000000-0000-4000-8000-000000000002', role: 'cashier', full_name: 'كاشير ١' },
    'cashier2@dd.local': { id: 'd0000000-0000-4000-8000-000000000004', role: 'cashier', full_name: 'كاشير ٢' },
    'kitchen@dd.local': { id: 'd0000000-0000-4000-8000-000000000003', role: 'kitchen', full_name: 'المطبخ' },
    'waiter@dd.local': { id: 'd0000000-0000-4000-8000-000000000005', role: 'waiter', full_name: 'الكرسون' },
    'shisha@dd.local': { id: 'd0000000-0000-4000-8000-000000000006', role: 'shisha', full_name: 'مسؤول الأراكيل' },
  };
  const ROLE_EMAIL = { manager: 'owner@dd.local', cashier: 'cashier1@dd.local', cashier2: 'cashier2@dd.local', kitchen: 'kitchen@dd.local', waiter: 'waiter@dd.local', shisha: 'shisha@dd.local' };

  const STATUS_ORDER = ['new', 'preparing', 'ready', 'served', 'cancelled'];
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const nowISO = () => new Date().toISOString();
  const err = (message, code) => Object.assign(new Error(message), { code: code || 'P0001' });

  // =========================================================
  // البيانات الأولية: منيو Daily Dose الحقيقي + أسبوع من الطلبات الوهمية
  // =========================================================
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seed() {
    const db = {
      seq: {},
      settings: [{
        id: 1, cafe_name: 'Daily Dose', currency: 'ل.س', tax_percent: 0, service_percent: 0, late_minutes: 15,
        timezone: 'Asia/Damascus', tagline: 'أكثر من مجرد قهوة ..', about: 'مشروبات مميزة، حلويات طازجة، وأجواء مريحة.',
        address: null, phone: '0962375457', opening_hours: '9 صباحًا – 12 منتصف الليل',
        wifi_lock: false, allowed_networks: [], wa_summary: false, owner_whatsapp: null, updated_at: nowISO(),
      }],
      profiles: Object.entries(USERS).map(([email, u]) => ({ id: u.id, full_name: u.full_name, role: u.role, active: true, email, created_at: nowISO() })),
      categories: [{ id: 1, name: 'المشروبات الساخنة', sort: 1, active: true, created_at: nowISO() }, { id: 2, name: 'المشروبات الباردة', sort: 2, active: true, created_at: nowISO() }, { id: 3, name: 'الحلويات', sort: 3, active: true, created_at: nowISO() }, { id: 4, name: 'الأراكيل', sort: 4, active: true, created_at: nowISO() }],
      menu_items: [], cafe_tables: [], offers: [], events: [], orders: [], order_items: [], stock_movements: [], shifts: [], expenses: [],
      menu_style: [{ id: 1, tape_speed: 4, tape_color: '#064e3b', tape_bright: 0, tape_glow: 0 }],
      loyalty_settings: [{ id: 1, stamps_needed: 8, reward: 'قهوة مجانية', active: true, welcome_stamps: 0, daily_limit: 0, allow_signup: true, card_note: '' }],
      loyalty_cards: [], loyalty_events: [], employees: [], salary_payments: [], cancel_requests: [], edit_requests: [], expense_requests: [], request_keys: {}, print_log: [], audit_log: [], service_calls: [], pins: {},
      item_usd: [], fx_settings: [{ id: 1, usd_rate: null, updated_at: nowISO() }],
    };
    const items = [[1, "قهوة تركية", "Turkish Coffee", "", 150, 1], [1, "ميلو", "Milo", "", 180, 2], [1, "نسكافيه جولد وكافي ميت", "Nescafe Gold & Coffee Mate", "", 180, 3], [1, "نسكافيه 3 في 1", "Nescafe 3 in 1", "", 150, 4], [1, "نسكافيه جولد وحليب", "Nescafe Gold with Milk", "", 180, 5], [1, "اسبريسو نسله", "Nescafe Espresso", "", 180, 6], [1, "ميكاتو", "Macchiato", "", 180, 7], [1, "أمريكانو", "Americano", "", 250, 8], [1, "اسبريسو دبل", "Espresso Doppio", "", 250, 9], [1, "اسبريسو لونقو", "Espresso Lungo", "", 150, 10], [1, "اسبريسو سنقل", "Espresso Single", "", 150, 11], [1, "زنجبيل وعسل مع برتقال", "Ginger & Honey with Orange", "", 220, 12], [1, "زنجبيل وعسل", "Ginger & Honey", "", 150, 13], [1, "شاي كرك", "Karak Tea", "", 200, 14], [1, "شاي أخضر", "Green Tea", "", 120, 15], [1, "شاي مع قرفة", "Cinnamon Tea", "", 140, 16], [1, "شاي مع نعناع", "Mint Tea", "", 140, 17], [1, "شاي", "Black Tea", "", 120, 18], [1, "بابونج", "Chamomile", "", 120, 19], [1, "كمون وليمون", "Cumin & Lemon", "", 120, 20], [1, "زهورات شامية", "Chamomile Flowers", "", 120, 21], [1, "كابتشينو كراميل", "Cappuccino Caramel", "", 270, 22], [1, "كابتشينو بندق", "Cappuccino Hazelnut", "", 270, 23], [1, "كابتشينو فانيلا", "Cappuccino Vanilla", "", 270, 24], [1, "كابتشينو", "Cappuccino", "", 200, 25], [1, "هوت شوكلت أفتر إيت", "Hot Chocolate After Eight", "", 200, 26], [1, "هوت شوكلت سبايسي", "Hot Chocolate Spicy", "", 200, 27], [1, "هوت شوكلت لوتس", "Hot Chocolate Lotus", "", 200, 28], [1, "هوت شوكلت", "Hot Chocolate", "", 180, 29], [1, "جيلاتو كافي", "Gelato Coffee", "", 300, 30], [1, "بيستاشيو لاتيه", "Pistachio Latte", "", 300, 31], [1, "موكا لاتيه", "Mocha Latte", "", 300, 32], [1, "لوتس لاتيه", "Lotus Latte", "", 300, 33], [1, "بندق لاتيه", "Hazelnut Latte", "", 300, 34], [1, "كراميل لاتيه", "Caramel Latte", "", 300, 35], [1, "سبانش لاتيه", "Spanish Latte", "", 300, 36], [1, "سنيكرز لاتيه", "Snickers Latte", "", 300, 37], [1, "كلاسيك لاتيه", "Classic Latte", "", 300, 38], [2, "ايس امريكانو", "Iced Americano", "", 300, 1], [2, "ايس كافي سنيكرز", "Iced Coffee Snickers", "", 300, 2], [2, "آيس بندق", "Iced Hazelnut", "", 300, 3], [2, "ايس سبانش لاتيه", "Iced Spanish Latte", "", 300, 4], [2, "أيس كراميل", "Iced Caramel", "", 300, 5], [2, "آيس موكا لاتيه", "Iced Mocha Latte", "", 300, 6], [2, "آيس كلاسيك", "Iced Classic", "", 300, 7], [2, "فراب أوريو", "Frappe Oreo", "", 320, 8], [2, "فراب كراميل", "Frappe Caramel", "", 320, 9], [2, "فراب موكا", "Frappe Mocha", "", 320, 10], [2, "فراب ديلي دوز", "Frappe Daily Dose", "", 320, 11], [2, "موهيتو مسكه", "Mohito Musk", "", 280, 12], [2, "موهيتو ديلي دوز", "Mohito Daily Dose", "", 280, 13], [2, "موهيتو كلاسيك", "Mohito Classic", "", 280, 14], [2, "موهيتو بلو بيري", "Mohito Blueberry", "", 280, 15], [2, "موهيتو ستروبيري", "Mohito Strawberry", "", 280, 16], [2, "آيس تي ستروبيري", "Ice Tea Strawberry", "", 280, 17], [2, "آيس تي دراق", "Ice Tea Peach", "", 280, 18], [2, "اينيرجي باشن فروت", "Energy Passion Fruit", "", 280, 19], [2, "اينيرجي بلو", "Energy Blue", "", 280, 20], [2, "اينيرجي ميكس بيري", "Energy Mix Berry", "", 280, 21], [2, "سموذي هاشتاق بلو", "Smoothie Hashtag Blue", "", 300, 22], [2, "سموذي بلو ليمون", "Smoothie Blue Lemon", "", 300, 23], [2, "ميلك شيك سنيكرز", "Milkshake Snickers", "", 320, 24], [2, "شيك ديلي دوز", "Daily Dose Shake", "", 320, 25], [2, "ميلك شيك لوتس", "Milkshake Lotus", "", 320, 26], [2, "ميلك شيك أوريو", "Milkshake Oreo", "", 350, 27], [2, "ميلك شيك فريز", "Milkshake Strawberry", "", 320, 28], [2, "ميلك شيك فانيلا", "Milkshake Vanilla", "", 320, 29], [2, "ميلك شيك نوتيلا", "Milkshake Nutella", "", 350, 30], [2, "ميلك شيك شوكولا", "Milkshake Chocolate", "", 320, 31], [2, "بلو بينا", "Blue Pina", "", 340, 32], [2, "بيناكولادا دوز", "Pinacolada Dose", "", 340, 33], [2, "بلوكلادا", "Bluecolada", "", 300, 34], [2, "بيناكولادا فراولة", "Pinacolada Strawberry", "", 340, 35], [2, "موز وحليب مانغا", "Banana Milk Mango", "", 340, 36], [2, "تانغو مانغو", "Tango Mango", "", 340, 37], [2, "فواكه", "Fruits Cocktail", "", 340, 38], [2, "فريز مانغا", "Frazs & Mango", "", 340, 39], [2, "كوكتيل فريز وأناناس", "Cocktail Frazs & Pineapple", "", 340, 40], [2, "كوكتيل مانغا", "Cocktail Mango", "", 340, 41], [2, "كوكتيل فريز", "Cocktail Frazs", "", 340, 42], [2, "كوكتيل ديلي دوز", "Cocktail Daily Dose", "", 340, 43], [2, "موز وحليب", "Banana Milk", "", 250, 44], [2, "أفوكادو", "Avocado", "", 420, 45], [2, "موز وحليب شوكولا", "Banana Milk Chocolate", "", 340, 46], [2, "موز وحليب وفريز", "Banana Milk Strawberry", "", 340, 47], [2, "عصير كيوي وأناناس", "Kiwi & Pineapple Juice", "", 340, 48], [2, "عصير كيوي", "Kiwi Juice", "", 340, 49], [2, "عصير ليمون وبرتقال", "Lemon & Orange Juice", "", 280, 50], [2, "عصير ليمون", "Lemon Juice", "", 280, 51], [2, "عصير برتقال", "Orange Juice", "", 280, 52], [2, "عصير بولو", "Polo Juice", "", 280, 53], [2, "عصير توت وكرز", "Berry & Cherry Juice", "", 340, 54], [2, "عصير فريز وأناناس", "Strawberry & Pineapple Juice", "", 340, 55], [2, "عصير فريز ومنغا", "Strawberry & Mango Juice", "", 340, 56], [2, "عصير أناناس", "Pineapple Juice", "", 300, 57], [2, "عصير مانغا", "Mango Juice", "", 340, 58], [2, "عصير توت", "Berry Juice", "", 340, 59], [2, "عصير فريز", "Strawberry Juice", "", 340, 60], [3, "بان كيك", "Pancake", "", 350, 1], [3, "بان كيك فواكه", "Pancake Fruits", "", 420, 2], [3, "بان كيك ميكس", "Pancake Mix", "", 400, 3], [3, "بان كيك لوتس", "Pancake Lotus", "", 350, 4], [3, "وافل بستاشيو", "Waffle Pistachio", "", 420, 5], [3, "وافل فواكه", "Waffle Fruits", "", 480, 6], [3, "وافل ميكس", "Waffle Mix", "", 420, 7], [3, "وافل لوتس", "Waffle Lotus", "", 420, 8], [3, "وافل شوكلا", "Waffle Chocolate", "", 420, 9], [3, "براونيز", "Brownies", "", 380, 10], [3, "براونيز فوتشيني", "Brownies Fettuccine", "", 520, 11], [3, "كريب فوتشيني بستاشيو", "Crepe Fettuccine Pistachio", "", 520, 12], [3, "كريب ميكس", "Crepe Mix", "", 450, 13], [3, "كريب بستاشيو", "Crepe Pistachio", "", 450, 14], [3, "كريب فواكه", "Crepe Fruits", "", 500, 15], [3, "كريب اوريو", "Crepe Oreo", "", 450, 16], [3, "كريب لوتس", "Crepe Lotus", "", 450, 17], [3, "كريب شوكولا", "Crepe Chocolate", "", 450, 18], [4, "أركيلة لوف", "Shisha Love", "", 300, 1], [4, "أركيلة عنب ونعنع", "Shisha Grape & Mint", "", 300, 2], [4, "أركيلة بولو", "Shisha Bolu", "", 300, 3], [4, "أركيلة كاندي", "Shisha Candy", "", 300, 4], [4, "أركيلة بلو بيري", "Shisha Blueberry", "", 300, 5], [4, "أركيلة مسكه وقرفه", "Shisha Musk & Cinnamon", "", 300, 6], [4, "أركيلة مسكه ونعنع", "Shisha Musk & Mint", "", 300, 7], [4, "أركيلة نخله", "Shisha Nakhla", "", 350, 8], [4, "أركيلة فاخر", "Shisha Fakher", "", 350, 9]];
    items.forEach(([cat, name, en, desc, price, sort], i) => {
      db.menu_items.push({ id: i + 1, category_id: cat, name, name_en: en, description: desc || null, price, image_url: null,
        available: true, track_stock: false, stock_qty: 0, low_stock_threshold: 5, sort, created_at: nowISO(), updated_at: nowISO() });
    });
    for (let n = 1; n <= 20; n++) db.cafe_tables.push({ id: n, number: n, label: null, active: true, created_at: nowISO() });
    db.seq = { categories: 4, menu_items: items.length, cafe_tables: 20, offers: 0, events: 0, orders: 0, order_items: 0, stock_movements: 0, shifts: 0, expenses: 0, loyalty_cards: 0, loyalty_events: 0, employees: 0, salary_payments: 0, cancel_requests: 0, audit_log: 0, service_calls: 0 };
    return db;
  }

  // =========================================================
  // التخزين والتحديث اللحظي
  // =========================================================
  let cache = null;
  function load() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) { cache = JSON.parse(raw); cache.item_usd ||= []; cache.edit_requests ||= []; cache.expense_requests ||= []; cache.print_log ||= []; cache.request_keys ||= {}; ingDefaults(cache); cache.fx_settings ||= [{ id: 1, usd_rate: null, updated_at: nowISO() }]; return cache; }
    } catch (e) { /* نبدأ من جديد */ }
    cache = seed();
    ingDefaults(cache);
    persist(cache);
    return cache;
  }
  function persist(db) {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { /* المتصفح يمنع التخزين: نكمل بالذاكرة */ }
  }
  // ---------- المواد الخام والمقادير (متل dd_0033) ----------
  function ingDefaults(db) {
    if (db.ingredients) return;
    db.seq ||= {};
    db.ingredients = []; db.recipe_lines = []; db.ingredient_movements = []; db.ing_applied = {};
    const add = (name, unit, pack_size, pack_price, stock, low) => { const id = (db.seq.ingredients = (db.seq.ingredients || 0) + 1); db.ingredients.push({ id, name, unit, pack_size, pack_price, stock_qty: stock, low_threshold: low }); return id; };
    // أسعار التجربة على قدّ أسعار منيو التجربة
    const bean = add('بن تركي', 'g', 1000, 2200, 3000, 500), esp = add('بن اسبريسو', 'g', 1000, 3000, 2000, 400);
    const milk = add('حليب', 'ml', 1000, 160, 6000, 2000), sugar = add('سكر', 'g', 1000, 120, 4000, 1000), cup = add('كاسة ورق', 'pc', 50, 250, 200, 50);
    const rec = (re, lines) => (db.menu_items || []).filter((m) => re.test(m.name)).forEach((m) => lines.forEach(([ing, qty]) => db.recipe_lines.push({ item_id: m.id, ingredient_id: ing, qty })));
    rec(/^قهوة/, [[bean, 10], [sugar, 8]]);
    rec(/اسبري?سو/, [[esp, 9]]);
    rec(/كابتشينو|لاتيه/, [[esp, 18], [milk, 150], [cup, 1]]);
    // الطلبات الموجودة قبل الميزة: ما منخصم منها شي
    (db.order_items || []).forEach((l) => { db.ing_applied[l.id] = { item: l.item_id, qty: l.qty }; });
  }
  // متل التريغر: أي سطر طلب انضاف/تغيّر/انشال (أو الطلب انحذف) بيخصم أو بيرجّع الفرق
  function syncIngredients(db, ctx) {
    ingDefaults(db);
    const applied = db.ing_applied, now = {};
    const cancelled = new Set((db.orders || []).filter((o) => o.status === 'cancelled').map((o) => o.id));
    (db.order_items || []).forEach((l) => { now[l.id] = { item: l.item_id, qty: cancelled.has(l.order_id) ? 0 : l.qty, order: l.order_id }; });
    const ids = new Set([...Object.keys(applied), ...Object.keys(now)]);
    ids.forEach((id) => {
      const was = applied[id] || { item: null, qty: 0 }, cur = now[id] || { item: was.item, qty: 0, order: null };
      if (cur.item == null && was.item != null && now[id]) { applied[id] = { item: was.item, qty: was.qty }; return; }   // صنف انحذف من المنيو
      const use = {};
      db.recipe_lines.filter((r) => r.item_id === was.item).forEach((r) => { use[r.ingredient_id] = (use[r.ingredient_id] || 0) - r.qty * was.qty; });
      db.recipe_lines.filter((r) => r.item_id === cur.item).forEach((r) => { use[r.ingredient_id] = (use[r.ingredient_id] || 0) + r.qty * cur.qty; });
      Object.entries(use).forEach(([ing, q]) => {
        if (!q) return;
        const i = db.ingredients.find((x) => x.id === Number(ing)); if (!i) return;
        i.stock_qty = Math.round((i.stock_qty - q) * 100) / 100;
        db.ingredient_movements.push({ id: (db.seq.ingredient_movements = (db.seq.ingredient_movements || 0) + 1), ingredient_id: i.id, change: -q, reason: q > 0 ? 'sale' : 'cancel', order_id: cur.order, note: null, created_by: ctx?.uid || null, created_at: nowISO() });
      });
      if (now[id]) applied[id] = { item: cur.item, qty: cur.qty }; else delete applied[id];
    });
  }
  function commit(db, events) {
    persist(db);
    cache = db;
    (events || []).forEach((ev) => { dispatch(ev); bc?.postMessage(ev); });
  }
  bc?.addEventListener('message', (m) => { cache = null; dispatch(m.data); });
  addEventListener('storage', (e) => { if (e.key === DB_KEY) cache = null; });
  const db0 = () => { cache = null; return load(); };   // قراءة حديثة دائماً (قد تكون صفحة أخرى غيّرت البيانات)

  const channels = new Set();
  let onDataChange = () => {};
  function dispatch(ev) {
    channels.forEach((ch) => ch._deliver(ev));
    onDataChange();
  }
  const MENU_TABLES = ['categories', 'offers', 'events', 'settings', 'menu_items', 'menu_style'];
  const menuSignal = (table) => ({ kind: 'broadcast', topic: 'menu-updates', event: 'changed', payload: { table } });

  // =========================================================
  // الجلسة وتسجيل الدخول (لكل صفحة جلستها: الكاشير والمطبخ معاً بنفس المتصفح)
  // =========================================================
  const page = (location.pathname.split('/').pop() || 'index.html').replace(/\W/g, '_');
  const SESSION_KEY = SESSION_PREFIX + page;
  const authListeners = new Set();
  function readSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; }
  }
  function makeSession(email) {
    const u = USERS[email] || load().profiles.find((p) => p.email === email);
    return { access_token: 'demo-' + u.id, token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, refresh_token: 'demo', user: { id: u.id, email, role: 'authenticated', aud: 'authenticated' } };
  }
  function writeSession(s) {
    try { if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY); } catch (e) { /* تجاهل */ }
  }
  // ?as=manager يفتح الصفحة مسجّلاً مباشرة (من صفحة التجربة)
  (function autoLogin() {
    const as = new URLSearchParams(location.search).get('as');
    if (as && ROLE_EMAIL[as]) writeSession(makeSession(ROLE_EMAIL[as]));
  })();
  function me() {
    const s = readSession();
    if (!s) return { uid: null, role: null };
    const p = load().profiles.find((x) => x.id === s.user.id && x.active);
    return { uid: s.user.id, role: p ? p.role : null };
  }

  const auth = {
    onAuthStateChange(cb) {
      authListeners.add(cb);
      setTimeout(() => cb('INITIAL_SESSION', readSession()), 0);
      return { data: { subscription: { unsubscribe: () => authListeners.delete(cb) } } };
    },
    async getSession() { return { data: { session: readSession() }, error: null }; },
    async getUser() { const s = readSession(); return { data: { user: s ? s.user : null }, error: null }; },
    async signInWithPassword({ email, password }) {
      await delay(350);
      const e = String(email || '').toLowerCase().trim();
      if (!USERS[e] || password !== PASSWORD) return { data: { session: null }, error: Object.assign(new Error('Invalid login credentials'), { status: 400 }) };
      const s = makeSession(e);
      writeSession(s);
      authListeners.forEach((cb) => setTimeout(() => cb('SIGNED_IN', s), 0));
      return { data: { session: s, user: s.user }, error: null };
    },
    async verifyOtp({ token_hash }) {
      const email = String(token_hash || '').replace('demo:', '');
      if (!USERS[email] && !db0().profiles.some((p) => p.email === email)) return { data: { session: null }, error: new Error('invalid') };
      const s = makeSession(email);
      writeSession(s);
      authListeners.forEach((cb) => setTimeout(() => cb('SIGNED_IN', s), 0));
      return { data: { session: s }, error: null };
    },
    async signOut() {
      writeSession(null);
      authListeners.forEach((cb) => setTimeout(() => cb('SIGNED_OUT', null), 0));
      return { error: null };
    },
  };

  const delay = (ms) => new Promise((r) => setTimeout(r, ms));

  // =========================================================
  // الصلاحيات (نفس سياسات RLS في النظام الحقيقي)
  // =========================================================
  function networkOk(db) {
    const s = db.settings[0];
    if (!s.wifi_lock) return true;
    return (s.allowed_networks || []).some((n) => cidrMatch(DEMO_IP, n));
  }
  function cidrMatch(ip, cidr) {
    const [net, bits] = String(cidr).split('/');
    const toInt = (x) => x.split('.').reduce((a, b) => (a << 8) + Number(b), 0) >>> 0;
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(net || '')) return false;
    const m = bits === undefined ? 32 : Number(bits);
    const mask = m === 0 ? 0 : (~0 << (32 - m)) >>> 0;
    return (toInt(ip) & mask) === (toInt(net) & mask);
  }
  const floorOnly = (r) => r === 'waiter' || r === 'shisha';
  const isStaff = (r) => !!r && !floorOnly(r);
  // شو بيوصل كل حساب: من وظيفة الموظف المربوط فيه، وإلا من دوره
  function callKinds(db, uid) {
    const e = db.employees.find((x) => x.account_id === uid && x.active);
    const r = (db.profiles.find((p) => p.id === uid && p.active) || {}).role;
    const bill = ['manager', 'cashier', 'waiter', 'shisha'].includes(r) ? ['bill'] : [];
    if (e) return [e.recv_waiter && 'waiter', e.recv_charcoal && 'charcoal'].filter(Boolean).concat(bill);
    return (r === 'waiter' ? ['waiter'] : r === 'shisha' ? ['charcoal'] : till(r) ? ['waiter', 'charcoal'] : []).concat(bill);
  }
  const seesCall = (db, ctx, kind) => isStaff(ctx.role) || callKinds(db, ctx.uid).includes(kind);
  const till = (r) => r === 'manager' || r === 'cashier';

  function canRead(db, table, row, ctx) {
    const r = ctx.role;
    if (!r) {
      const cat = (id) => (db.categories.find((c) => c.id === id) || {}).active;
      const t = Date.now();
      switch (table) {
        case 'categories': return row.active;
        case 'menu_style': return true;
        case 'menu_items': return !row.hidden && cat(row.category_id) && networkOk(db);
        case 'offers': return row.active && (!row.starts_at || Date.parse(row.starts_at) <= t) && (!row.ends_at || Date.parse(row.ends_at) > t);
        case 'events': return row.active && (!row.ends_at || Date.parse(row.ends_at) > t) && networkOk(db);
        default: return false;
      }
    }
    switch (table) {
      case 'profiles': return row.id === ctx.uid || r === 'manager';
      case 'shifts': case 'expenses': case 'loyalty_cards': case 'loyalty_settings': case 'loyalty_events': case 'cancel_requests': case 'edit_requests': case 'expense_requests': return till(r);
      case 'print_log': return r === 'manager' || (r === 'cashier' && !(row.kind === 'shift' && row.snapshot.status === 'open'));
      case 'employees': case 'salary_payments': case 'audit_log': case 'item_usd': case 'fx_settings': return r === 'manager';
      case 'service_calls': return !!r && seesCall(db, ctx, row.kind);
      case 'stock_movements': return till(r);
      default: return isStaff(r);
    }
  }
  function canWrite(table, op, ctx) {
    const r = ctx.role;
    switch (table) {
      case 'categories': case 'menu_items': case 'cafe_tables': case 'offers': return till(r);   // عروض الخصم: فحص إضافي لكل سطر
      case 'settings': return op === 'update' && r === 'manager';
      case 'menu_style': return op === 'update' && till(r);
      case 'employees': return (op === 'insert' || op === 'update') && r === 'manager';   // الموظف ما بينحذف: بينوقف
      case 'profiles': return (op === 'update' || op === 'delete') && r === 'manager';
      case 'events': return till(r);
      default: return false;
    }
  }
  const denied = (table) => err(`permission denied for table ${table}`, '42501');
  function cashierLimits(table, ctx, row) {
    if (ctx.role === 'manager') return;
    if (table === 'menu_items' && row.stock_qty < 0) throw err('كمية غير صالحة.', '23514');
  }

  // أعمدة محسوبة
  function decorate(table, row) {
    if (table === 'menu_items') row.sold_out = !row.available || (row.track_stock && row.stock_qty <= 0);
    return row;
  }

  // =========================================================
  // محرّك الاستعلامات (يحاكي واجهة supabase-js)
  // =========================================================
  const RELS = {
    orders: { order_items: { many: true, table: 'order_items', fk: 'order_id' } },
    menu_items: { categories: { many: false, table: 'categories', fk: 'category_id' } },
    stock_movements: { menu_items: { many: false, table: 'menu_items', fk: 'item_id' } },
  };

  function splitTop(s) {
    const out = []; let depth = 0; let cur = '';
    for (const ch of s) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  function parseSelect(s) {
    return splitTop(s || '*').map((tok) => {
      const m = tok.match(/^([a-z_]+)\((.*)\)$/s);
      return m ? { rel: m[1], cols: parseSelect(m[2]) } : { col: tok };
    });
  }
  function project(db, table, row, spec, ctx) {
    const out = {};
    spec.forEach((f) => {
      if (f.col === '*') Object.assign(out, row);
      else if (f.col) out[f.col] = row[f.col] === undefined ? null : row[f.col];
      else {
        const rel = (RELS[table] || {})[f.rel];
        if (!rel) throw err(`Could not find a relationship between '${table}' and '${f.rel}'`, 'PGRST200');
        if (rel.many) {
          out[f.rel] = db[rel.table].filter((x) => x[rel.fk] === row.id && canRead(db, rel.table, x, ctx))
            .sort((a, b) => a.id - b.id).map((x) => project(db, rel.table, decorate(rel.table, clone(x)), f.cols, ctx));
        } else {
          const p = db[rel.table].find((x) => x.id === row[rel.fk]);
          out[f.rel] = p && canRead(db, rel.table, p, ctx) ? project(db, rel.table, decorate(rel.table, clone(p)), f.cols, ctx) : null;
        }
      }
    });
    return out;
  }

  const cmpVal = (a, b) => {
    if (a === b) return 0;
    if (a === null || a === undefined) return 1;
    if (b === null || b === undefined) return -1;
    const iso = /^\d{4}-\d\d-\d\dT/;
    if (typeof a === 'string' && typeof b === 'string' && iso.test(a) && iso.test(b)) return Date.parse(a) - Date.parse(b);
    if (typeof a === 'number' || typeof b === 'number') return Number(a) - Number(b);
    return String(a).localeCompare(String(b));
  };
  const coerce = (v) => (v === 'null' ? null : v === 'true' ? true : v === 'false' ? false : /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v);

  // فلاتر or(): "status.in.(new,preparing),and(status.eq.served,paid_at.is.null)"
  function parseCond(expr) {
    const m = expr.match(/^(and|or)\((.*)\)$/s);
    if (m) {
      const parts = splitTop(m[2]).map(parseCond);
      return m[1] === 'and' ? (r) => parts.every((p) => p(r)) : (r) => parts.some((p) => p(r));
    }
    const [col, op, ...rest] = expr.split('.');
    const val = rest.join('.');
    switch (op) {
      case 'eq': return (r) => cmpVal(r[col], coerce(val)) === 0;
      case 'neq': return (r) => cmpVal(r[col], coerce(val)) !== 0;
      case 'gt': return (r) => r[col] != null && cmpVal(r[col], coerce(val)) > 0;
      case 'gte': return (r) => r[col] != null && cmpVal(r[col], coerce(val)) >= 0;
      case 'lt': return (r) => r[col] != null && cmpVal(r[col], coerce(val)) < 0;
      case 'lte': return (r) => r[col] != null && cmpVal(r[col], coerce(val)) <= 0;
      case 'is': return (r) => (val === 'null' ? r[col] == null : r[col] === coerce(val));
      case 'in': { const list = val.replace(/^\(|\)$/g, '').split(',').map(coerce); return (r) => list.some((x) => cmpVal(r[col], x) === 0); }
      default: throw err(`unsupported filter ${op}`, 'PGRST100');
    }
  }

  const DEFAULTS = {
    categories: () => ({ sort: 0, active: true, created_at: nowISO() }),
    menu_items: () => ({ off_label: null, hidden: false, description: null, image_url: null, name_en: null, available: true, track_stock: false, stock_qty: 0, low_stock_threshold: 5, sort: 0, created_at: nowISO(), updated_at: nowISO() }),
    cafe_tables: () => ({ label: null, active: true, created_at: nowISO() }),
    offers: () => ({ description: null, item_id: null, category_id: null, except_ids: null, show_ad: true, starts_at: null, ends_at: null, active: true, created_at: nowISO() }),
    events: () => ({ description: null, starts_at: null, ends_at: null, active: true, created_at: nowISO() }),
    employees: () => ({ pay_period: 'monthly', account_id: null, recv_waiter: false, recv_charcoal: false, job: null, phone: null, salary: 0, pay_day: 1, shift_hours: null, hired_at: null, note: null, active: true, created_at: nowISO() }),
  };

  function validate(db, table, row, op) {
    const txt = (v, max, req) => (req && (!v || !String(v).trim())) || (v != null && String(v).length > max);
    const bad = () => err('new row violates check constraint', '23514');
    if (table === 'categories' && txt(row.name, 60, true)) throw bad();
    if (table === 'menu_items') {
      if (txt(row.name, 80, true) || !(row.price >= 0 && row.price <= 1e8)) throw bad();
      if (!db.categories.some((c) => c.id === Number(row.category_id))) throw err('foreign key violation', '23503');
      if (row.stock_qty < 0) throw bad();
    }
    if (table === 'cafe_tables') {
      if (!(row.number >= 1 && row.number <= 999)) throw bad();
      if (db.cafe_tables.some((t) => t.number === Number(row.number) && t.id !== row.id)) throw err('duplicate key value', '23505');
    }
    if (table === 'offers') {
      if (txt(row.title, 200, true)) throw bad();
      if ([row.item_id, row.category_id, row.item_ids].filter((x) => x != null).length > 1) throw bad();
      if (row.discount_type === 'percent' && !(row.discount_value > 0 && row.discount_value <= 100)) throw bad();
      if (row.discount_type === 'fixed' && !(row.discount_value > 0)) throw bad();
      if (row.starts_at && row.ends_at && Date.parse(row.ends_at) <= Date.parse(row.starts_at)) throw bad();
      if (row.except_ids != null && (!row.except_ids.length || row.except_ids.length > 200 || row.item_id != null || row.item_ids != null)) throw bad();
      if (row.show_ad === false && row.discount_type === 'none') throw bad();
    }
    if (table === 'events') {
      if (txt(row.title, 80, true)) throw bad();
      if (row.starts_at && row.ends_at && Date.parse(row.ends_at) <= Date.parse(row.starts_at)) throw bad();
    }
    if (table === 'expenses' && !(row.amount > 0)) throw bad();
    if (table === 'employees') {
      if (row.account_id && db.employees.some((e) => e.id !== row.id && e.account_id === row.account_id)) throw err('duplicate key value', '23505');
      if (txt(row.name, 60, true) || txt(row.job, 40) || txt(row.phone, 20) || txt(row.shift_hours, 60) || txt(row.note, 200)) throw bad();
      if (!(Number.isInteger(row.salary) && row.salary >= 0 && row.salary <= 1e10)) throw bad();
      if (!(Number.isInteger(row.pay_day) && row.pay_day >= 1 && row.pay_day <= 31)) throw bad();
    }
    if (table === 'settings') {
      if (txt(row.cafe_name, 60, true) || txt(row.currency, 10, true)) throw bad();
      if (row.owner_whatsapp != null && !/^\d{7,15}$/.test(row.owner_whatsapp)) throw bad();
      if (!(row.tax_percent >= 0 && row.tax_percent <= 100) || !(row.service_percent >= 0 && row.service_percent <= 100)) throw bad();
    }
    if (table === 'profiles' && op === 'update') {
      const others = db.profiles.filter((p) => p.id !== row.id && p.role === 'manager' && p.active);
      if (!others.length && (row.role !== 'manager' || !row.active) && db.profiles.find((p) => p.id === row.id).role === 'manager') {
        throw err('لا يمكن إزالة أو تعطيل آخر مدير نشط في النظام.');
      }
    }
  }

  class Query {
    constructor(table) {
      this.t = table; this.op = 'select'; this.cols = '*'; this.filters = []; this.orders = []; this.lim = null;
      this.one = null; this.returning = false; this.vals = null;
    }
    select(cols) { if (this.op === 'select') this.cols = cols || '*'; else { this.returning = true; this.cols = cols || '*'; } return this; }
    insert(v) { this.op = 'insert'; this.vals = Array.isArray(v) ? v : [v]; return this; }
    upsert(v) { this.op = 'upsert'; this.vals = Array.isArray(v) ? v : [v]; return this; }
    update(v) { this.op = 'update'; this.vals = v; return this; }
    delete() { this.op = 'delete'; return this; }
    _f(fn) { this.filters.push(fn); return this; }
    eq(c, v) { return this._f((r) => cmpVal(r[c], v) === 0); }
    neq(c, v) { return this._f((r) => cmpVal(r[c], v) !== 0); }
    gt(c, v) { return this._f((r) => r[c] != null && cmpVal(r[c], v) > 0); }
    gte(c, v) { return this._f((r) => r[c] != null && cmpVal(r[c], v) >= 0); }
    lt(c, v) { return this._f((r) => r[c] != null && cmpVal(r[c], v) < 0); }
    lte(c, v) { return this._f((r) => r[c] != null && cmpVal(r[c], v) <= 0); }
    is(c, v) { return this._f((r) => (v === null ? r[c] == null : r[c] === v)); }
    in(c, list) { return this._f((r) => list.some((x) => cmpVal(r[c], x) === 0)); }
    or(expr) { const fn = parseCond(`or(${expr})`); return this._f(fn); }
    match(obj) { Object.entries(obj).forEach(([k, v]) => this.eq(k, v)); return this; }
    order(col, o = {}) { const asc = o.ascending !== false; this.orders.push({ col, asc, nullsFirst: o.nullsFirst ?? !asc }); return this; }
    limit(n) { this.lim = n; return this; }
    range(a, b) { this.off = a; this.lim = b - a + 1; return this; }
    maybeSingle() { this.one = 'maybe'; return this; }
    single() { this.one = 'single'; return this; }
    then(res, rej) { return this._run().then(res, rej); }

    async _run() {
      await delay(40 + Math.random() * 80);
      if (!navigator.onLine) return offlineError();
      try {
        const data = this._exec();
        return { data, error: null, count: null, status: 200, statusText: 'OK' };
      } catch (e) {
        return { data: null, error: { message: e.message, code: e.code || 'P0001', details: null, hint: null }, count: null, status: 400 };
      }
    }
    _exec() {
      const db = db0();
      const ctx = me();
      const T = this.t;
      if (!db[T]) throw err(`relation "public.${T}" does not exist`, '42P01');
      const spec = parseSelect(this.cols);
      const match = (r) => this.filters.every((f) => f(r));
      const finish = (rows) => {
        if (this.one) {
          if (rows.length > 1) throw err('JSON object requested, multiple (or no) rows returned', 'PGRST116');
          if (!rows.length) { if (this.one === 'single') throw err('JSON object requested, multiple (or no) rows returned', 'PGRST116'); return null; }
          return rows[0];
        }
        return rows;
      };

      if (this.op === 'select') {
        let rows = db[T].map((r) => decorate(T, clone(r))).filter((r) => canRead(db, T, r, ctx)).filter(match);
        if (this.orders.length) {
          rows.sort((a, b) => {
            for (const o of this.orders) {
              const av = a[o.col], bv = b[o.col];
              if (av == null && bv == null) continue;
              if (av == null) return o.nullsFirst ? -1 : 1;
              if (bv == null) return o.nullsFirst ? 1 : -1;
              const c = cmpVal(av, bv);
              if (c) return o.asc ? c : -c;
            }
            return 0;
          });
        }
        if (this.off) rows = rows.slice(this.off);
        if (this.lim != null) rows = rows.slice(0, this.lim);
        return finish(rows.map((r) => project(db, T, r, spec, ctx)));
      }

      if (!canWrite(T, this.op, ctx)) throw denied(T);
      const events = [];
      let changed = [];
      if (T === 'menu_items' && this.op === 'update' && this.vals.price !== undefined) {
        const rate = db.fx_settings[0].usd_rate;
        db.menu_items.filter(match).forEach((m) => {
          const u = db.item_usd.find((x) => x.item_id === m.id);
          if (u && rate && Number(this.vals.price) !== usdPrice(u.usd, rate)) throw err('سعر هالصنف بيحدده صاحب المحل.', '42501');
        });
      }

      if (this.op === 'insert' || this.op === 'upsert') {
        this.vals.forEach((v) => {
          const row = Object.assign((DEFAULTS[T] || (() => ({})))(), clone(v));
          if (row.category_id != null) row.category_id = Number(row.category_id);
          if (row.item_id != null) row.item_id = Number(row.item_id);
          row.id = ++db.seq[T];
          if (T === 'menu_items') row.stock_qty = 0;
          cashierLimits(T, ctx, row);
          validate(db, T, row, 'insert');
          db[T].push(row);
          changed.push(row);
          events.push({ kind: 'pg', table: T, event: 'INSERT', new: clone(row) });
        });
      } else if (this.op === 'update') {
        const vals = clone(this.vals);
        delete vals.id; delete vals.sold_out; delete vals.stock_qty;   // الكمية بتتغيّر بس عبر adjust_stock
        db[T].filter((r) => canRead(db, T, decorate(T, clone(r)), ctx)).filter((r) => match(decorate(T, clone(r)))).forEach((r) => {
          const next = Object.assign(clone(r), vals);
          if (T === 'menu_items' || T === 'settings') next.updated_at = nowISO();
          if (next.category_id != null) next.category_id = Number(next.category_id);
          cashierLimits(T, ctx, r); cashierLimits(T, ctx, next);
          if (T === 'menu_items') { if (next.available && !r.available) { next.hidden = false; next.off_label = null; } if (next.hidden) next.available = false; if (next.available) next.off_label = null; }
          if (T === 'menu_items' && ctx.role !== 'manager' && r.track_stock && !next.track_stock) throw err('إيقاف تتبّع المخزون لصاحب المحل فقط.', '42501');
          validate(db, T, next, 'update');
          Object.assign(r, next);
          changed.push(r);
          events.push({ kind: 'pg', table: T, event: 'UPDATE', new: clone(r) });
        });
      } else if (this.op === 'delete') {
        const victims = db[T].filter((r) => canRead(db, T, decorate(T, clone(r)), ctx)).filter((r) => match(decorate(T, clone(r))));
        victims.forEach((r) => {
          cashierLimits(T, ctx, r);
          if (T === 'categories' && db.menu_items.some((m) => m.category_id === r.id)) throw err('foreign key violation', '23503');
          if (T === 'profiles' && r.id === ctx.uid) throw denied(T);
        });
        victims.forEach((r) => {
          if (T === 'menu_items') {
            db.offers = db.offers.filter((o) => o.item_id !== r.id);
            db.stock_movements = db.stock_movements.filter((s) => s.item_id !== r.id);
            db.order_items.forEach((oi) => { if (oi.item_id === r.id) oi.item_id = null; });
          }
          if (T === 'categories') db.offers = db.offers.filter((o) => o.category_id !== r.id);
          // الطلبات القديمة بتحتفظ برقم الطاولة، وبس بينفك الربط
          if (T === 'cafe_tables') db.orders.forEach((o) => { if (o.table_id === r.id) o.table_id = null; });
          db[T] = db[T].filter((x) => x !== r);
          changed.push(r);
          events.push({ kind: 'pg', table: T, event: 'DELETE', old: { id: r.id } });
        });
      }
      if (MENU_TABLES.includes(T) && changed.length) events.push(menuSignal(T));
      const verb = { insert: 'إضافة', upsert: 'إضافة', update: 'تعديل', delete: 'حذف' }[this.op];
      changed.forEach((r) => audit(db, ctx, `${verb} ${TABLE_LABELS[T] || T}`, r.name || r.title || r.full_name || r.label || (r.number ? `طاولة ${r.number}` : r.cafe_name || ''),
        this.op === 'update' ? Object.entries(this.vals).filter(([k]) => FIELD_LABELS[k]).map(([k, v]) => `${FIELD_LABELS[k]}: ${v === true ? 'نعم' : v === false ? 'لا' : v ?? '—'}`).join(' · ') : ''));
      commit(db, events);
      if (!this.returning) return null;
      return finish(changed.map((r) => project(db, T, decorate(T, clone(r)), spec, ctx)));
    }
  }

  // =========================================================
  // دوال السيرفر (RPC) — نسخة طبق الأصل من منطق قاعدة البيانات
  // =========================================================
  const need = (cond, msg, code) => { if (!cond) throw err(msg, code); };
  const requireTill = (ctx) => need(till(ctx.role), 'هذه العملية للمدير أو الكاشير فقط.', '42501');
  const currentShift = (db) => (db.shifts.find((s) => s.status === 'open') || {}).id || null;

  const TABLE_LABELS = { menu_items: 'صنف', categories: 'قسم', cafe_tables: 'طاولة', offers: 'عرض', events: 'فعالية', settings: 'الإعدادات', profiles: 'حساب موظف', employees: 'موظف', menu_style: 'مظهر الشريط' };
  const FIELD_LABELS = { track_stock: 'تتبّع المخزون', low_stock_threshold: 'حد التنبيه', price: 'السعر', name: 'الاسم', available: 'متوفر', active: 'فعّال', role: 'الدور', salary: 'الراتب', pay_day: 'يوم القبض', discount_value: 'الخصم', tax_percent: 'الضريبة', service_percent: 'الخدمة' };
  // سجل ما بينمحى ولا بينعدّل من أي حساب
  function audit(db, ctx, action, subject, details) {
    const p = db.profiles.find((x) => x.id === ctx.uid);
    db.audit_log.push({ id: ++db.seq.audit_log, at: nowISO(), by_name: p ? p.full_name : 'زبون', by_role: p ? p.role : null, action, subject: String(subject || ''), details: details || '' });
  }
  function cancelNow(db, ctx, o, events, reason, action) {
    // الجاهز والمسلّم والمدفوع ما بينلغى من أي حساب
    need(o.status !== 'cancelled', 'الطلب محذوف من قبل.');
    // الجاهز والمسلّم والمدفوع: لصاحب المحل فقط
    need(ctx.role === 'manager' || (!o.paid_at && !['ready', 'served'].includes(o.status)), 'ممنوع حذف أو إلغاء طلب صار جاهز أو اندفع.');
    const t = nowISO();
    Object.assign(o, { status: 'cancelled', cancelled_at: t, cancel_reason: reason, cancelled_by: ctx.uid, updated_by: ctx.uid });
    const back = {};
    db.stock_movements.filter((s) => s.order_id === o.id && s.reason === 'sale').forEach((s) => { back[s.item_id] = (back[s.item_id] || 0) - s.change; });
    Object.entries(back).forEach(([iid, q]) => {
      const mi = db.menu_items.find((m) => m.id === Number(iid));
      if (!mi) return;
      const wasOut = mi.stock_qty <= 0;
      mi.stock_qty += q;
      db.stock_movements.push({ id: ++db.seq.stock_movements, item_id: mi.id, change: q, reason: 'cancel', note: null, order_id: o.id, created_by: ctx.uid, created_at: t });
      if (wasOut && mi.track_stock) events.push(menuSignal('menu_items'));
    });
    events.push({ kind: 'pg', table: 'orders', event: 'UPDATE', new: clone(o) });
    audit(db, ctx, action || 'إلغاء طلب', `طلب #${o.id} (${o.total})`, `السبب: ${reason}`);
  }
  const needReason = (r) => { const v = String(r || '').trim(); need(v.length >= 3 && v.length <= 200, 'اكتب سبب الإلغاء (3 أحرف على الأقل).'); return v; };

  // ---------- بطاقة الأختام ----------
  const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const phoneKey = (p) => { const d = String(p || '').replace(/\D/g, ''); return d.startsWith('00') ? d.slice(2) : /^09\d{8}$/.test(d) ? '963' + d.slice(1) : d; };
  const nameKey = (n) => String(n || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim().toLowerCase();
  const loyalty = (db) => db.loyalty_settings[0];
  function cardJson(db, c, staff) {
    const s = loyalty(db);
    const o = { code: c.code, name: c.name, stamps: c.stamps, needed: s.stamps_needed, reward: s.reward, rewards_redeemed: c.rewards_redeemed, active: s.active, note: s.card_note, cafe: db.settings[0].cafe_name };
    return staff ? Object.assign(o, { phone: c.phone, last_stamp_at: c.last_stamp_at }) : o;
  }
  const loyEvent = (db, c, kind, amount, uid) => db.loyalty_events.push({ id: ++db.seq.loyalty_events, card_id: c.id, kind, amount, staff_id: uid || null, created_at: nowISO() });
  function createCard(db, name, phone, uid) {
    const s = loyalty(db), n = String(name || '').trim(), ph = phoneKey(phone);
    need(s.active, 'بطاقة الولاء غير متاحة حالياً.');
    need(n.length >= 2 && n.length <= 60, 'اكتب الاسم (حرفين على الأقل).');
    need(/^\d{7,15}$/.test(ph), 'رقم الجوال غير صحيح. اكتبه مع رمز الدولة أو يبدأ بـ 09.');
    need(!db.loyalty_cards.some((c) => c.phone === ph), 'هذا الرقم عنده بطاقة من قبل. اكبس «عندي بطاقة» واكتب نفس اسمك ورقمك.');
    const rnd = crypto.getRandomValues(new Uint8Array(10));
    const c = { id: ++db.seq.loyalty_cards, code: [...rnd].map((b) => CODE_ABC[b % 32]).join(''), name: n, phone: ph, stamps: s.welcome_stamps, rewards_redeemed: 0, last_stamp_at: s.welcome_stamps ? nowISO() : null, created_at: nowISO() };
    db.loyalty_cards.push(c);
    loyEvent(db, c, 'join', 0, uid);
    return c;
  }
  const findCard = (db, code) => { const c = db.loyalty_cards.find((x) => x.code === String(code || '').trim().toUpperCase()); need(c, 'البطاقة غير موجودة.'); return c; };

  // ---------- الرواتب ----------
  const PAY_KINDS = { salary: 'راتب', advance: 'سلفة', bonus: 'مكافأة', deduction: 'خصم' };

  const today = (db) => new Intl.DateTimeFormat('en-CA', { timeZone: db.settings[0].timezone || 'Asia/Damascus' }).format(new Date());
  function periodStart(period, ymd) {
    if (period === 'daily') return ymd;
    if (period !== 'weekly') return `${ymd.slice(0, 7)}-01`;
    const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 1) % 7));
    return d.toISOString().slice(0, 10);
  }
  function payState(db, e, date) {
    const per = e.pay_period || 'monthly', start = periodStart(per, date);
    const mine = db.salary_payments.filter((x) => x.employee_id === e.id && !x.voided_at && periodStart(per, x.period_start || `${x.month}-01`) === start);
    const total = (k) => mine.filter((x) => k.includes(x.kind)).reduce((a, x) => a + x.amount, 0);
    const paid = total(['salary', 'advance']);
    return { id: e.id, name: e.name, job: e.job, pay_period: per, pay_day: e.pay_day, salary: e.salary, period_start: start, paid, left: Math.max(e.salary + total(['bonus']) - total(['deduction']) - paid, 0) };
  }
  const usdPrice = (usd, rate) => Math.ceil(Number((usd * rate / 5).toFixed(6))) * 5;

  function mergeTable(db, ctx, o, events) {
    if (o.order_type !== 'table' || o.status === 'cancelled' || o.paid_at || !o.ticket_at) return o.id;
    const t = db.orders.filter((x) => x.id !== o.id && x.order_type === 'table' && x.table_number === o.table_number && x.status !== 'cancelled' && !x.paid_at && x.ticket_at)
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id)[0];
    if (!t) return o.id;
    db.order_items.forEach((l) => { if (l.order_id === o.id) l.order_id = t.id; });
    db.stock_movements.forEach((s) => { if (s.order_id === o.id) s.order_id = t.id; });
    Object.assign(o, { status: 'cancelled', cancelled_at: nowISO(), cancel_reason: `انضم للطلب #${t.id}`, cancelled_by: ctx.uid, merged_into: t.id });
    if (['ready', 'served'].includes(t.status)) Object.assign(t, { status: 'preparing', ready_at: null, served_at: null });
    events.push({ kind: 'pg', table: 'orders', event: 'UPDATE', new: clone(o) });
    retotal(db, t, events);
    audit(db, ctx, 'ضم طلب للطاولة', `طلب #${o.id} ← #${t.id}`, `طاولة ${o.table_number}`);
    return t.id;
  }
  function editable(db, ctx, id) {
    requireTill(ctx);
    const o = db.orders.find((x) => x.id === id);
    need(o, 'الطلب غير موجود.');
    need(o.status !== 'cancelled', 'الطلب محذوف.');
    need(!o.paid_at, 'الطلب مدفوع، ما بيتعدّل.');
    return o;
  }
  /** تطبيق عمليات تعديل طلب من السجل (متل cafe_private.apply_order_ops) */
  function applyOps(db, ctx, o, ops, events) {
    need(Array.isArray(ops) && ops.length >= 1 && ops.length <= 40, 'التعديل فاضي أو كبير.');
    ops.forEach((op) => {
      const l = op.line != null ? db.order_items.find((x) => x.id === Number(op.line) && x.order_id === o.id) : null;
      if (['qty', 'price', 'note'].includes(op.op)) need(l, 'سطر مو من هالطلب.');
      if (op.op === 'qty') {
        need(Number.isInteger(op.qty) && op.qty >= 0 && op.qty <= 50, 'الكمية بين 0 و 50.');
        if (!op.qty) db.order_items = db.order_items.filter((x) => x !== l); else Object.assign(l, { qty: op.qty, line_total: (l.unit_price - l.unit_discount) * op.qty });
      } else if (op.op === 'price') {
        need(Number.isInteger(op.price) && op.price >= 0, 'السعر غير صالح.');
        Object.assign(l, { unit_price: op.price, unit_discount: 0, line_total: op.price * l.qty });
      } else if (op.op === 'note') l.note = String(op.note || '').trim() || null;
      else if (op.op === 'add' || op.op === 'manual') {
        const m = op.op === 'add' ? db.menu_items.find((x) => x.id === Number(op.item)) : null;
        need(op.op === 'manual' || m, 'الصنف مو موجود بالمنيو.');
        const price = op.price != null ? Number(op.price) : m.price;
        db.order_items.push({ id: ++db.seq.order_items, order_id: o.id, item_id: m ? m.id : null, item_name: m ? m.name : String(op.name).trim(), category_name: m ? '' : 'يدوي', unit_price: price, unit_discount: 0, qty: Number(op.qty), note: null, line_total: price * Number(op.qty) });
      } else need(false, 'تعديل غير صالح.');
    });
    need(db.order_items.some((x) => x.order_id === o.id), 'ما بيصير الطلب يضل بلا أصناف (احذف الطلب بدل هيك).');
    const t = retotal(db, o, events).total;
    if (o.paid_at) { if (o.payment_method === 'cash') o.change_due = o.amount_received - t; else o.amount_received = t; }
    return t;
  }

  function retotal(db, o, events) {
    const lines = db.order_items.filter((x) => x.order_id === o.id);
    const sub = lines.reduce((a, l) => a + l.unit_price * l.qty, 0), disc = lines.reduce((a, l) => a + l.unit_discount * l.qty, 0);
    const net = sub - disc, srv = Math.round(net * o.service_percent / 100), tax = Math.round(net * o.tax_percent / 100);
    Object.assign(o, { subtotal: sub, discount: disc, service: srv, tax, total: net + srv + tax });
    events.push({ kind: 'pg', table: 'orders', event: 'UPDATE', new: clone(o) });
    return { order_id: o.id, subtotal: sub, discount: disc, service: srv, tax, total: o.total };
  }

  function unitDiscount(db, item) {
    const t = Date.now();
    let best = 0;
    db.offers.forEach((o) => {
      if (!o.active || o.discount_type === 'none') return;
      if (o.starts_at && Date.parse(o.starts_at) > t) return;
      if (o.ends_at && Date.parse(o.ends_at) <= t) return;
      if (!(o.item_id === item.id || o.category_id === item.category_id || (o.item_ids || []).includes(item.id) || (o.item_id == null && o.category_id == null && o.item_ids == null))) return;
      if ((o.except_ids || []).includes(item.id)) return;
      const d = o.discount_type === 'percent' ? Math.round(item.price * o.discount_value / 100) : Math.round(o.discount_value);
      best = Math.max(best, Math.min(item.price, d));
    });
    return best;
  }

  function priceLines(db, items) {
    need(Array.isArray(items), 'بيانات السلة غير صالحة.');
    need(items.length > 0, 'السلة فارغة. أضف صنفاً واحداً على الأقل.');
    need(items.length <= 30, 'عدد الأسطر في الطلب كبير جداً (الحد الأقصى 30).');
    const out = items.map((l) => {
      need(l && typeof l === 'object' && /^[0-9]{1,15}$/.test(String(l.item_id)) && /^[0-9]{1,3}$/.test(String(l.qty)), 'بيانات السلة غير صالحة.');
      need(l.note == null || typeof l.note === 'string', 'بيانات السلة غير صالحة.');
      const qty = Number(l.qty);
      const note = l.note && l.note.trim() ? l.note.trim() : null;
      need(qty >= 1 && qty <= 50, 'الكمية يجب أن تكون بين 1 و 50.');
      need(!note || note.length <= 200, 'الملاحظة طويلة جداً (الحد الأقصى 200 حرف).');
      const mi = db.menu_items.find((m) => m.id === Number(l.item_id));
      need(mi, 'أحد الأصناف في سلتك لم يعد موجوداً في المنيو. حدّث الصفحة.');
      const cat = db.categories.find((c) => c.id === mi.category_id);
      need(mi.available && cat && cat.active, `الصنف "${mi.name}" غير متوفر حالياً.`);
      const disc = unitDiscount(db, mi);
      return { item_id: mi.id, item_name: mi.name, category_name: cat.name, unit_price: mi.price, unit_discount: disc, qty, note, line_total: (mi.price - disc) * qty };
    });
    const sums = {};
    out.forEach((l) => { sums[l.item_id] = (sums[l.item_id] || 0) + l.qty; });
    Object.entries(sums).forEach(([id, q]) => {
      const mi = db.menu_items.find((m) => m.id === Number(id));
      need(!(mi.track_stock && mi.stock_qty < q), `الكمية المطلوبة من "${mi.name}" غير متوفرة في المخزون حالياً.`);
    });
    return out;
  }

  function orderTotals(db, lines) {
    const s = db.settings[0];
    const sub = lines.reduce((a, l) => a + l.unit_price * l.qty, 0);
    const disc = lines.reduce((a, l) => a + l.unit_discount * l.qty, 0);
    const net = sub - disc;
    const srv = Math.round(net * s.service_percent / 100);
    const tax = Math.round(net * s.tax_percent / 100);
    return { subtotal: sub, discount: disc, service: srv, service_percent: s.service_percent, tax, tax_percent: s.tax_percent, total: net + srv + tax, currency: s.currency };
  }

  function insertOrder(db, events, tableId, tableNumber, type, items, createdBy) {
    const lines = priceLines(db, items);
    const tot = orderTotals(db, lines);
    const id = ++db.seq.orders;
    const created = nowISO();
    const o = {
      id, table_id: tableId, table_number: tableNumber, order_type: type, created_by: createdBy, status: 'new',
      subtotal: tot.subtotal, discount: tot.discount, service: tot.service, tax: tot.tax, total: tot.total,
      service_percent: tot.service_percent, tax_percent: tot.tax_percent, created_at: created,
      started_at: null, ready_at: null, served_at: null, cancelled_at: null, updated_by: null,
      printed_at: null, deleted_at: null, ticket_at: null, merged_into: null, customer_name: null, customer_phone: null, paid_at: null, payment_method: null, amount_received: null, change_due: null, paid_by: null, shift_id: null,
    };
    db.orders.push(o);
    lines.forEach((l) => db.order_items.push(Object.assign({ id: ++db.seq.order_items, order_id: id }, l)));
    const sums = {};
    lines.forEach((l) => { sums[l.item_id] = (sums[l.item_id] || 0) + l.qty; });
    let menuChanged = false;
    Object.entries(sums).forEach(([iid, q]) => {
      const mi = db.menu_items.find((m) => m.id === Number(iid));
      if (!mi.track_stock) return;
      const wasOut = mi.stock_qty <= 0;
      mi.stock_qty -= q;
      if (!wasOut && mi.stock_qty <= 0) menuChanged = true;
      db.stock_movements.push({ id: ++db.seq.stock_movements, item_id: mi.id, change: -q, reason: 'sale', note: null, order_id: id, created_by: createdBy, created_at: created });
    });
    events.push({ kind: 'pg', table: 'orders', event: 'INSERT', new: clone(o) });
    if (menuChanged) events.push(menuSignal('menu_items'));
    return Object.assign({ order_id: id, table_number: tableNumber, order_type: type, created_at: created, lines }, tot);
  }

  function shiftSummary(db, id) {
    const s = db.shifts.find((x) => x.id === (id ?? currentShift(db)));
    if (!s) return null;
    const paid = db.orders.filter((o) => o.shift_id === s.id && o.paid_at && o.status !== 'cancelled');
    const cash = paid.filter((o) => o.payment_method === 'cash').reduce((a, o) => a + o.total, 0);
    const card = paid.filter((o) => o.payment_method === 'card').reduce((a, o) => a + o.total, 0);
    const exp = db.expenses.filter((e) => e.shift_id === s.id && e.from_drawer).reduce((a, e) => a + e.amount, 0);
    const name = (uid) => (db.profiles.find((p) => p.id === uid) || {}).full_name || null;
    return {
      id: s.id, status: s.status, opened_at: s.opened_at, closed_at: s.closed_at, opened_by: name(s.opened_by), closed_by: name(s.closed_by),
      opening_cash: s.opening_cash, cash_sales: cash, card_sales: card, paid_orders: paid.length, cash_expenses: exp,
      expected_cash: s.opening_cash + cash - exp, counted_cash: s.counted_cash, difference: s.difference, note: s.note,
      unpaid_open: db.orders.filter((o) => !o.paid_at && o.status !== 'cancelled').length,
    };
  }

  // العدّ الأعمى: الكاشير ما بيشوف المبلغ المتوقع قبل ما يعدّ ويسكّر
  function blind(ctx, s) {
    if (s && s.status === 'open' && ctx.role !== 'manager') Object.assign(s, { blind: true, cash_sales: null, card_sales: null, cash_expenses: null, expected_cash: null });
    return s;
  }
  function checkRange(from, to) {
    need(from && to && Date.parse(to) > Date.parse(from), 'نطاق التاريخ غير صالح.');
    need(Date.parse(to) - Date.parse(from) <= 400 * 864e5, 'نطاق التقرير طويل جداً (الحد الأقصى 400 يوم).');
  }
  const inRange = (ts, from, to) => ts && Date.parse(ts) >= Date.parse(from) && Date.parse(ts) < Date.parse(to);
  const sum = (arr, f) => arr.reduce((a, x) => a + Number(f(x) || 0), 0);
  function groupBy(arr, key) {
    const m = new Map();
    arr.forEach((x) => { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); });
    return m;
  }

  function applyExpense(db, ctx, e, c, reason) {
    need(e && !e.voided_at, 'المصروف غير موجود أو ملغى.');
    need(!db.salary_payments.some((x) => x.expense_id === e.id && !x.voided_at), 'هذا المصروف دفعة راتب: عدّله من تبويب «الموظفين والرواتب».');
    const was = e.shift_id;
    if (c.void) Object.assign(e, { voided_at: nowISO(), voided_by: ctx.uid, void_reason: reason, original_amount: e.amount, amount: 0 });
    else {
      need(Number.isInteger(c.amount) && c.amount > 0 && c.amount <= 1e12 && (c.description || '').length <= 200, 'بيانات المصروف غير صالحة (تأكد من النوع والمبلغ).');
      let sid = null;
      if (c.from_drawer) { sid = e.from_drawer ? e.shift_id : currentShift(db); need(sid, 'لا توجد وردية مفتوحة للدفع من الصندوق.'); }
      Object.assign(e, { category: c.category, amount: c.amount, description: (c.description || '').trim() || null, from_drawer: !!c.from_drawer, shift_id: sid });
    }
    [was, e.shift_id].forEach((id) => {
      const s = db.shifts.find((x) => x.id === id); if (!s) return;
      const exp = shiftSummary(db, s.id).expected_cash;
      if (s.status === 'open') need(exp >= 0, 'المبلغ أكبر من الموجود بالصندوق.');
      else Object.assign(s, { expected_cash: exp, difference: s.counted_cash - exp });
    });
  }

  const RPC = {
    menu_context(db, ctx, p) {
      const s = db.settings[0];
      return {
        cafe_name: s.cafe_name, currency: s.currency, tax_percent: s.tax_percent, service_percent: s.service_percent,
        tagline: s.tagline, about: s.about, address: s.address, phone: s.phone, opening_hours: s.opening_hours,
        network_ok: networkOk(db), wifi_message: s.wifi_message || null, table_valid: db.cafe_tables.some((t) => t.number === Number(p.p_table) && t.active),
      };
    },
    quote_order(db, ctx, p) {
      need(networkOk(db) || isStaff(ctx.role), 'الطلب متاح فقط من شبكة واي فاي الكافيه. اتصل بالشبكة ثم أعد المحاولة.');
      const lines = priceLines(db, p.p_items);
      return Object.assign({ lines }, orderTotals(db, lines));
    },
    place_order(db, ctx, p, events) {
      need(networkOk(db), 'الطلب متاح فقط من شبكة واي فاي الكافيه. اتصل بالشبكة ثم أعد المحاولة.');
      const minute = Date.now() - 6e4;
      const recent = (id) => db.orders.filter((o) => !o.created_by && o.table_id === id && Date.parse(o.created_at) > minute).length;
      need(p.p_table != null, 'للطلب سفري امسح رمز السفري عند الكاشير.');
      const t = db.cafe_tables.find((x) => x.number === Number(p.p_table) && x.active);
      need(t, 'رقم الطاولة غير صالح. امسح رمز QR الموجود على طاولتك مرة أخرى.');
      need(recent(t.id) < 3, 'تم إرسال طلبات كثيرة من هذه الطاولة خلال دقيقة. انتظر قليلاً ثم أعد المحاولة.');
      return insertOrder(db, events, t.id, t.number, 'table', p.p_items, null);
    },
    place_takeaway(db, ctx, p, events) {
      need(networkOk(db), 'الطلب متاح فقط من شبكة واي فاي الكافيه. اتصل بالشبكة ثم أعد المحاولة.');
      const name = String(p.p_name || '').trim().replace(/\s+/g, ' ');
      const phone = String(p.p_phone || '').replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/[\s-]/g, '');
      need(name.length >= 2 && name.length <= 40, 'اكتب اسمك (حرفين على الأقل).');
      need(/^09\d{8}$/.test(phone), 'رقم الجوال لازم يبلّش بـ09 ويكون ١٠ أرقام.');
      const r = insertOrder(db, events, null, null, 'takeaway', p.p_items, null);
      Object.assign(db.orders.find((o) => o.id === r.order_id), { customer_name: name, customer_phone: String(p.p_phone || '').trim().replace(/\s+/g, ' ') });   // متل ما انكتب
      return Object.assign(r, { customer_name: name });
    },
    pos_create_order(db, ctx, p, events) {
      requireTill(ctx);
      if (p.p_type === 'takeaway') return insertOrder(db, events, null, null, 'takeaway', p.p_items, ctx.uid);
      need(p.p_type === 'table', 'نوع الطلب غير صالح.');
      const t = db.cafe_tables.find((x) => x.number === Number(p.p_table) && x.active);
      need(t, 'اختر طاولة صحيحة وفعّالة.');
      return insertOrder(db, events, t.id, t.number, 'table', p.p_items, ctx.uid);
    },
    mark_ticket(db, ctx, p, events) {
      requireTill(ctx);
      const o = db.orders.find((x) => x.id === Number(p.p_order_id));
      need(o, 'الطلب غير موجود.');
      if (o.merged_into) return { order_id: o.merged_into, merged: true };
      if (!o.ticket_at) o.ticket_at = nowISO();
      const fin = mergeTable(db, ctx, o, events);
      return { order_id: fin, merged: fin !== o.id };
    },
    set_wifi_message(db, ctx, p, events) {
      requireTill(ctx);
      const v = String(p.p_text || '').trim() || null;
      need(!v || v.length <= 300, 'الرسالة طويلة (الحد ٣٠٠ حرف).');
      db.settings[0].wifi_message = v;
      audit(db, ctx, 'تعديل رسالة الشبكة', v ? v.slice(0, 60) : 'الرسالة الأصلية', '');
      return v;
    },
    set_line_price(db, ctx, p, events) {
      const l = db.order_items.find((x) => x.id === Number(p.p_line_id));
      need(l, 'السطر غير موجود.');
      const o = editable(db, ctx, l.order_id);
      const price = Number(p.p_unit_price);
      need(Number.isInteger(price) && price >= 0 && price <= 1e8, 'السعر غير صالح.');
      audit(db, ctx, 'تعديل سعر بالطلب', `طلب #${o.id} · ${l.item_name}`, `${l.unit_price - l.unit_discount} ← ${price}`);
      Object.assign(l, { unit_price: price, unit_discount: 0, line_total: price * l.qty });
      return retotal(db, o, events);
    },
    add_manual_line(db, ctx, p, events) {
      const o = editable(db, ctx, Number(p.p_order_id));
      const name = String(p.p_name || '').trim(), price = Number(p.p_unit_price), qty = Number(p.p_qty || 1);
      need(name && name.length <= 80, 'اكتب اسم البند.');
      need(Number.isInteger(price) && price >= 0 && price <= 1e8, 'السعر غير صالح.');
      need(Number.isInteger(qty) && qty >= 1 && qty <= 50, 'الكمية بين 1 و 50.');
      db.order_items.push({ id: ++db.seq.order_items, order_id: o.id, item_id: null, item_name: name, category_name: 'يدوي', unit_price: price, unit_discount: 0, qty, note: (p.p_note || '').trim() || null, line_total: price * qty });
      audit(db, ctx, 'إضافة بند يدوي', `طلب #${o.id} · ${name}`, `${qty} × ${price}`);
      return retotal(db, o, events);
    },
    set_menu_order(db, ctx, p, events) {
      requireTill(ctx);
      const ids = (p.p_ids || []).map(Number);
      need(ids.length && new Set(ids).size === ids.length, 'قائمة الأصناف غير صالحة.');
      let n = 0;
      ids.forEach((id, i) => { const m = db.menu_items.find((x) => x.id === id); if (m && m.sort !== (i + 1) * 10) { m.sort = (i + 1) * 10; n += 1; } });
      audit(db, ctx, 'ترتيب المنيو', 'الأصناف المتشابهة جنب بعض', `تغيّر مكان ${n} صنف`);
      events.push(menuSignal('menu_items'));
      return n;
    },
    backup_export(db, ctx) {
      requireTill(ctx);
      const skip = ['account_pins', 'pin_failures', 'pin_secret', 'push_keys', 'push_subscriptions', 'staff_pins', 'seq'];
      const tables = {};
      Object.keys(db).filter((k) => Array.isArray(db[k]) && !skip.includes(k)).forEach((k) => { tables[k] = clone(db[k]); });
      return { format: 'dailydose-backup', version: 1, created_at: nowISO(), tables };
    },
    backup_done(db, ctx, p) { requireTill(ctx); audit(db, ctx, 'نسخة احتياطية', p.p_kind === 'auto' ? 'تلقائية' : 'يدوية', ''); return null; },
    report_items(db, ctx, p) {
      need(ctx.role === 'manager', 'التقارير لصاحب المحل فقط.', '42501');
      const f = Date.parse(p.p_from), t = Date.parse(p.p_to), prev = f - (t - f);
      const live = db.orders.filter((o) => o.status !== 'cancelled' && !o.merged_into && Date.parse(o.created_at) >= prev && Date.parse(o.created_at) < t);
      const map = new Map();
      live.forEach((o) => db.order_items.filter((l) => l.order_id === o.id).forEach((l) => {
        const k = l.item_id != null ? String(l.item_id) : 'm:' + l.item_name;
        const a = map.get(k) || { item_id: l.item_id, item_name: l.item_name, category_name: l.category_name || 'يدوي', qty: 0, revenue: 0, discount: 0, orders: new Set(), last_sold: null, qty_prev: 0, revenue_prev: 0 };
        if (Date.parse(o.created_at) >= f) { a.qty += l.qty; a.revenue += l.line_total; a.discount += (l.unit_discount || 0) * l.qty; a.orders.add(o.id); if (!a.last_sold || o.created_at > a.last_sold) a.last_sold = o.created_at; }
        else { a.qty_prev += l.qty; a.revenue_prev += l.line_total; }
        map.set(k, a);
      }));
      const out = db.menu_items.map((m) => {
        const a = map.get(String(m.id)); map.delete(String(m.id));
        return { item_id: m.id, item_name: m.name, category_name: db.categories.find((c) => c.id === m.category_id)?.name || '', price: m.price, hidden: !!m.hidden, available: m.available, track_stock: m.track_stock, stock_qty: m.stock_qty, manual: false,
          qty: a?.qty || 0, revenue: a?.revenue || 0, discount: a?.discount || 0, orders: a ? a.orders.size : 0, last_sold: a?.last_sold || null, qty_prev: a?.qty_prev || 0, revenue_prev: a?.revenue_prev || 0 };
      });
      map.forEach((a) => out.push({ ...a, orders: a.orders.size, price: null, manual: a.item_id == null }));
      return { items: out, total_qty: out.reduce((s, x) => s + x.qty, 0), total_revenue: out.reduce((s, x) => s + x.revenue, 0), prev_from: new Date(prev).toISOString() };
    },
    request_order_edit(db, ctx, p, events) {
      requireTill(ctx);
      const o = db.orders.find((x) => x.id === Number(p.p_order_id));
      need(o && o.status !== 'cancelled' && !o.merged_into, 'الطلب غير موجود أو محذوف.');
      need(!db.edit_requests.some((r) => r.order_id === o.id && r.status === 'pending'), 'في تعديل لهالطلب ناطر موافقة صاحب المحل.');
      need(String(p.p_reason || '').trim().length >= 3, 'اكتب السبب.');
      const snap = JSON.stringify({ items: db.order_items, o, menu: db.menu_items });
      const before = o.total;
      const t = applyOps(db, ctx, o, p.p_ops, events);
      const mgr = ctx.role === 'manager';
      if (!mgr) { const back = JSON.parse(snap); db.order_items = back.items; Object.assign(o, back.o); db.menu_items = back.menu; }
      db.seq.edit_requests = (db.seq.edit_requests || 0) + 1;
      const row = { id: db.seq.edit_requests, order_id: o.id, ops: p.p_ops, summary: p.p_summary || null, reason: String(p.p_reason).trim(), old_total: before, new_total: t,
        status: mgr ? 'approved' : 'pending', requested_by: ctx.uid, requested_by_name: (db.profiles.find((x) => x.id === ctx.uid) || {}).full_name, requested_at: nowISO(), decided_by: mgr ? ctx.uid : null, decided_at: mgr ? nowISO() : null };
      db.edit_requests.push(row);
      events.push({ kind: 'pg', table: 'edit_requests', event: 'INSERT', new: clone(row) });
      audit(db, ctx, mgr ? 'تعديل طلب من السجل' : 'طلب تعديل طلب', `طلب #${o.id}`, `${before} ← ${t}`);
      return { id: row.id, applied: mgr, old_total: before, new_total: t };
    },
    decide_order_edit(db, ctx, p, events) {
      need(ctx.role === 'manager', 'هذه العملية لصاحب المحل فقط.', '42501');
      const r = db.edit_requests.find((x) => x.id === Number(p.p_id));
      need(r && r.status === 'pending', 'الطلب مو موجود أو انحسم من قبل.');
      const o = db.orders.find((x) => x.id === r.order_id);
      if (p.p_approve) r.new_total = applyOps(db, ctx, o, r.ops, events);
      Object.assign(r, { status: p.p_approve ? 'approved' : 'rejected', decided_by: ctx.uid, decided_at: nowISO() });
      events.push({ kind: 'pg', table: 'edit_requests', event: 'UPDATE', new: clone(r) });
      audit(db, ctx, p.p_approve ? 'موافقة على تعديل طلب' : 'رفض تعديل طلب', `طلب #${r.order_id}`, r.reason);
      return { order_id: r.order_id, approved: !!p.p_approve };
    },
    edit_line(db, ctx, p, events) {
      const l = db.order_items.find((x) => x.id === Number(p.p_line_id));
      need(l, 'السطر غير موجود.');
      const o = editable(db, ctx, l.order_id);
      const qty = Number(p.p_qty);
      need(Number.isInteger(qty) && qty >= 0 && qty <= 50, 'الكمية بين 0 و 50.');
      const note = String(p.p_note || '').trim() || null;
      const delta = qty - l.qty;
      need(!(delta < 0 && o.printed_at && ctx.role !== 'manager'), 'انطبعتله فاتورة: التنقيص أو الشيل بدو صاحب المحل.', '42501');
      need(qty > 0 || db.order_items.filter((x) => x.order_id === o.id).length > 1, 'هاد آخر صنف بالطلب: احذف الطلب كامل بدل هيك.');
      const m = l.item_id != null && db.menu_items.find((x) => x.id === l.item_id);
      if (m && m.track_stock && delta) { need(delta < 0 || m.stock_qty >= delta, `الكمية المطلوبة من "${m.name}" مو موجودة بالمخزون.`); m.stock_qty -= delta; }
      if (!qty) { db.order_items = db.order_items.filter((x) => x !== l); audit(db, ctx, 'شيل صنف من الطلب', `طلب #${o.id} · ${l.item_name}`, ''); }
      else { Object.assign(l, { qty, note, line_total: (l.unit_price - l.unit_discount) * qty }); audit(db, ctx, 'تعديل صنف بالطلب', `طلب #${o.id} · ${l.item_name}`, ''); }
      return retotal(db, o, events);
    },
    add_menu_line(db, ctx, p, events) {
      const o = editable(db, ctx, Number(p.p_order_id));
      const qty = Number(p.p_qty || 1);
      need(Number.isInteger(qty) && qty >= 1 && qty <= 50, 'الكمية بين 1 و 50.');
      const m = db.menu_items.find((x) => x.id === Number(p.p_item_id));
      need(m, 'الصنف مو موجود بالمنيو.');
      need(!m.track_stock || m.stock_qty >= qty, `الكمية المطلوبة من "${m.name}" مو موجودة بالمخزون.`);
      const custom = p.p_unit_price == null ? null : Number(p.p_unit_price);
      need(custom == null || (Number.isInteger(custom) && custom >= 0 && custom <= 1e8), 'السعر غير صالح.');
      const cat = db.categories.find((c) => c.id === m.category_id);
      db.order_items.push({ id: ++db.seq.order_items, order_id: o.id, item_id: m.id, item_name: m.name, category_name: cat?.name || '', unit_price: custom ?? m.price, unit_discount: 0, qty, note: (p.p_note || '').trim() || null, line_total: (custom ?? m.price) * qty });
      if (m.track_stock) m.stock_qty -= qty;
      audit(db, ctx, 'إضافة صنف للطلب', `طلب #${o.id} · ${m.name}`, `${qty} × ${custom ?? m.price}`);
      return retotal(db, o, events);
    },
    move_table(db, ctx, p, events) {
      requireTill(ctx);
      const from = Number(p.p_from), to = Number(p.p_to);
      need(from && to && from !== to, 'اختر طاولة تانية.');
      const t = db.cafe_tables.find((x) => x.number === to && x.active);
      need(t, 'الطاولة المختارة غير موجودة أو متوقفة.');
      const list = db.orders.filter((o) => o.order_type === 'table' && o.table_number === from && (['new', 'preparing', 'ready'].includes(o.status) || (o.status === 'served' && !o.paid_at)));
      need(list.length, 'ما في طلبات مفتوحة على هالطاولة.');
      list.forEach((o) => { Object.assign(o, { table_id: t.id, table_number: to, updated_by: ctx.uid }); events.push({ kind: 'pg', table: 'orders', event: 'UPDATE', new: clone(o) }); });
      (db.service_calls || []).filter((c) => c.table_number === from && !c.done_at).forEach((c) => { c.table_number = to; events.push({ kind: 'pg', table: 'service_calls', event: 'UPDATE', new: clone(c) }); });
      audit(db, ctx, 'نقل طاولة', `من ${from} إلى ${to}`, 'الطلبات: ' + list.map((o) => o.id).join('، '));
      list.forEach((o) => mergeTable(db, ctx, o, events));
      return list.length;
    },
    delete_employee(db, ctx, p) {
      need(ctx.role === 'manager', 'حذف الموظف لصاحب المحل فقط.', '42501');
      const e = db.employees.find((x) => x.id === Number(p.p_id));
      need(e && !e.deleted_at, 'الموظف غير موجود.');
      const paid = db.salary_payments.some((x) => x.employee_id === e.id);
      if (paid) Object.assign(e, { active: false, deleted_at: nowISO() }); else db.employees = db.employees.filter((x) => x !== e);
      audit(db, ctx, 'حذف موظف', e.name, paid ? 'دفعات رواتبه محفوظة' : '');
      return paid ? 'hidden' : 'deleted';
    },
    set_usd_rate(db, ctx, p, events) {
      need(ctx.role === 'manager', 'سعر الصرف لصاحب المحل فقط.', '42501');
      const rate = Number(p.p_rate);
      need(rate > 0 && rate <= 1e8, 'سعر الصرف غير صالح.');
      Object.assign(db.fx_settings[0], { usd_rate: rate, updated_at: nowISO() });
      let n = 0;
      db.item_usd.forEach((u) => {
        const m = db.menu_items.find((x) => x.id === u.item_id);
        if (m && m.price !== usdPrice(u.usd, rate)) { m.price = usdPrice(u.usd, rate); n += 1; }
      });
      audit(db, ctx, 'تغيير سعر الصرف', String(rate), `تغيّر سعر ${n} صنف`);
      events.push(menuSignal('menu_items'));
      return n;
    },
    set_item_usd(db, ctx, p, events) {
      need(ctx.role === 'manager', 'هذه العملية لصاحب المحل فقط.', '42501');
      const m = db.menu_items.find((x) => x.id === Number(p.p_item));
      need(m, 'الصنف غير موجود.');
      if (p.p_usd == null) { db.item_usd = db.item_usd.filter((x) => x.item_id !== m.id); return m.price; }
      const rate = db.fx_settings[0].usd_rate;
      need(rate, 'حدد سعر الصرف أولاً.');
      const value = Math.round(Number(p.p_usd) * 100) / 100;
      need(value >= 0.01 && value <= 100000, 'السعر بالدولار غير صالح.');
      db.item_usd = db.item_usd.filter((x) => x.item_id !== m.id).concat({ item_id: m.id, usd: value });
      m.price = usdPrice(value, rate);
      events.push(menuSignal('menu_items'));
      return m.price;
    },
    pos_send_order(db, ctx, p, events) {
      requireTill(ctx);
      need(p.p_ref, 'رقم الطلب من الجهاز ناقص.');
      const old = db.orders.find((o) => o.client_ref === p.p_ref);
      if (old) return Object.assign({ order_id: old.id, lines: db.order_items.filter((l) => l.order_id === old.id), duplicate: true }, old);
      const table = p.p_type === 'table' ? db.cafe_tables.find((x) => x.number === Number(p.p_table) && (p.p_offline_at || x.active)) : null;
      need(p.p_type === 'takeaway' || (p.p_type === 'table' && (table || p.p_offline_at)), 'اختر طاولة صحيحة وفعّالة.');
      // طلب انسجّل بدون نت انباع فعلًا: ما منرفضه إذا الصنف خلص
      const kept = p.p_offline_at ? db.menu_items.map((m) => ({ m, available: m.available, track: m.track_stock })) : [];
      kept.forEach((k) => { k.m.available = true; k.m.track_stock = false; });
      let r;
      try { r = insertOrder(db, events, table ? table.id : null, p.p_type === 'table' ? Number(p.p_table) : null, p.p_type, p.p_items, ctx.uid); }
      finally { kept.forEach((k) => { k.m.available = k.available; k.m.track_stock = k.track; }); }
      const o = db.orders.find((x) => x.id === r.order_id);
      o.client_ref = p.p_ref;
      if (p.p_offline_at) { o.created_at = p.p_offline_at; o.offline_at = p.p_offline_at; r.created_at = p.p_offline_at; audit(db, ctx, 'طلب انسجّل بدون نت', `طلب #${o.id} (${o.total})`, ''); }
      // سعر خاص من الكاشير (dd_0023)
      const mine = db.order_items.filter((l) => l.order_id === o.id).sort((x, y) => x.id - y.id);
      let changed = 0;
      (p.p_items || []).forEach((it, i) => {
        if (it.price == null || !mine[i]) return;
        const price = Number(it.price);
        need(Number.isInteger(price) && price >= 0 && price <= 1e8, 'السعر غير صالح.');
        const l = mine[i];
        if (price === l.unit_price - l.unit_discount) return;
        audit(db, ctx, 'سعر خاص من الكاشير', `طلب #${o.id} · ${l.item_name}`, `${l.unit_price - l.unit_discount} ← ${price}`);
        Object.assign(l, { unit_price: price, unit_discount: 0, line_total: price * l.qty });
        changed += 1;
      });
      if (changed) { const t = retotal(db, o, events); return { ...r, ...t, order_id: o.id, lines: clone(mine) }; }
      return r;
    },
    pay_order(db, ctx, p, events) {
      requireTill(ctx);
      const sid = currentShift(db);
      need(sid, 'لا توجد وردية مفتوحة. افتح وردية من تبويب "الوردية والصندوق" قبل التحصيل.');
      const o = db.orders.find((x) => x.id === Number(p.p_order_id));
      need(o, 'الطلب غير موجود.');
      need(o.status !== 'cancelled', 'لا يمكن تحصيل طلب ملغى.');
      need(!o.paid_at, 'هذا الطلب مدفوع مسبقاً.');
      need(['cash', 'card'].includes(p.p_method), 'طريقة الدفع غير صالحة.');
      let recv = o.total;
      if (p.p_method === 'cash') {
        recv = p.p_received == null ? o.total : Number(p.p_received);
        need(recv >= o.total, 'المبلغ المستلم أقل من الإجمالي.');
        need(recv <= 1e12, 'المبلغ غير صالح.');
      }
      Object.assign(o, { paid_at: nowISO(), payment_method: p.p_method, amount_received: recv, change_due: recv - o.total, paid_by: ctx.uid, shift_id: sid });
      events.push({ kind: 'pg', table: 'orders', event: 'UPDATE', new: clone(o) });
      audit(db, ctx, 'تحصيل طلب', `طلب #${o.id} (${o.total})`, p.p_method === 'cash' ? 'نقدي' : 'بطاقة');
      return { order_id: o.id, total: o.total, received: recv, change: recv - o.total, method: p.p_method };
    },
    pos_pay_offline(db, ctx, p, events) {
      requireTill(ctx);
      need(p.p_ref, 'رقم الدفعة من الجهاز ناقص.');
      const dup = db.orders.find((o) => o.pay_ref === p.p_ref);
      if (dup) return { order_id: dup.id, total: dup.total, received: dup.amount_received, change: dup.change_due, method: dup.payment_method, duplicate: true };
      const o = p.p_order_id != null ? db.orders.find((x) => x.id === Number(p.p_order_id)) : db.orders.find((x) => x.client_ref === p.p_order_ref);
      need(o, 'الطلب لسا ما ارتفع أو مو موجود.');
      need(!o.merged_into, `الطلب انضم للطلب #${o.merged_into} — حصّله من هناك.`);
      need(o.status !== 'cancelled', `الطلب #${o.id} انحذف قبل ما يرتفع التحصيل.`);
      need(!o.paid_at, `الطلب #${o.id} مدفوع من قبل.`);
      need(['cash', 'card'].includes(p.p_method), 'طريقة الدفع غير صالحة.');
      const sid = currentShift(db);
      need(sid, 'لا توجد وردية مفتوحة. افتح وردية لترتفع الدفعات الناطرة.');
      let recv = p.p_method === 'cash' ? (p.p_received == null ? o.total : Number(p.p_received)) : o.total;
      let short = 0;
      if (recv < o.total) { short = o.total - recv; recv = o.total; }
      const at = p.p_paid_at && Date.parse(p.p_paid_at) <= Date.now() ? p.p_paid_at : nowISO();
      Object.assign(o, { paid_at: at, payment_method: p.p_method, amount_received: recv, change_due: recv - o.total, paid_by: ctx.uid, shift_id: sid, pay_ref: p.p_ref });
      events.push({ kind: 'pg', table: 'orders', event: 'UPDATE', new: clone(o) });
      audit(db, ctx, 'تحصيل بدون نت', `طلب #${o.id} (${o.total})`, p.p_method === 'cash' ? 'نقدي' : 'بطاقة');
      return { order_id: o.id, total: o.total, received: recv, change: recv - o.total, method: p.p_method, short };
    },
    set_order_status(db, ctx, p, events) {
      need(isStaff(ctx.role), 'غير مصرّح. سجّل الدخول بحساب موظف فعّال.', '42501');
      const o = db.orders.find((x) => x.id === Number(p.p_order_id));
      need(o, 'الطلب غير موجود.');
      need(!['served', 'cancelled'].includes(o.status), 'لا يمكن تعديل طلب مُسلَّم أو ملغى.');
      const ns = p.p_status;
      need(STATUS_ORDER.includes(ns), 'بعض القيم غير صالحة.', '22P02');
      need(ns !== 'new' && STATUS_ORDER.indexOf(ns) > STATUS_ORDER.indexOf(o.status), 'لا يمكن إرجاع الطلب إلى حالة سابقة.');
      need(!(ctx.role === 'kitchen' && !['preparing', 'ready'].includes(ns)), 'حساب المطبخ يمكنه فقط بدء التحضير أو تحديد الطلب كجاهز.', '42501');
      need(!(ns === 'cancelled' && o.paid_at), 'لا يمكن إلغاء طلب مدفوع.');
      if (ns === 'cancelled') {
        need(ctx.role === 'manager', 'الإلغاء بدو موافقة صاحب المحل. ابعت طلب إلغاء مع السبب.', '42501');
        cancelNow(db, ctx, o, events, needReason(p.p_reason));
        db.cancel_requests.filter((r) => r.order_id === o.id && r.status === 'pending').forEach((r) => Object.assign(r, { status: 'approved', decided_by: ctx.uid, decided_at: nowISO() }));
        return null;
      }
      const t = nowISO();
      o.status = ns;
      if (ns === 'preparing') o.started_at = t;
      if (ns === 'ready') o.ready_at = t;
      if (ns === 'served') o.served_at = t;
      o.updated_by = ctx.uid;
      events.push({ kind: 'pg', table: 'orders', event: 'UPDATE', new: clone(o) });
      return null;
    },
    // ---------- التكلفة والمقادير (dd_0033) ----------
    costing_data(db, ctx) {
      need(ctx.role === 'manager', 'هذه العملية لصاحب المحل فقط.', '42501');
      ingDefaults(db);
      const name = (id) => db.profiles.find((x) => x.id === id)?.full_name;
      return {
        ingredients: db.ingredients.map((i) => ({ ...i, used_in: db.recipe_lines.filter((r) => r.ingredient_id === i.id).length })).sort((a, b) => a.name.localeCompare(b.name, 'ar')),
        recipes: db.recipe_lines.map((r) => ({ ...r })),
        moves: db.ingredient_movements.slice(-80).reverse().map((m) => { const i = db.ingredients.find((x) => x.id === m.ingredient_id); return { ...m, name: i?.name || '—', unit: i?.unit, by: name(m.created_by) || (m.reason === 'sale' ? 'زبون' : null) }; }),
      };
    },
    ingredients_stock(db, ctx) {
      requireTill(ctx); ingDefaults(db);
      return db.ingredients.map(({ id, name, unit, pack_size, stock_qty, low_threshold }) => ({ id, name, unit, pack_size, stock_qty, low_threshold })).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    },
    save_ingredient(db, ctx, p) {
      need(ctx.role === 'manager', 'هذه العملية لصاحب المحل فقط.', '42501'); ingDefaults(db);
      const name = String(p.p_name || '').trim().replace(/\s+/g, ' ');
      need(name.length >= 1 && name.length <= 60, 'اكتب اسم المادة.');
      need(['g', 'ml', 'pc'].includes(p.p_unit), 'اختر الوحدة.');
      need(Number(p.p_pack_size) > 0, 'حجم العبوة غير صحيح.');
      need(Number.isInteger(Number(p.p_pack_price)) && Number(p.p_pack_price) >= 0, 'سعر العبوة غير صحيح.');
      need(Number(p.p_low) >= 0, 'حد التنبيه غير صحيح.');
      need(!db.ingredients.some((i) => i.name.toLowerCase() === name.toLowerCase() && i.id !== p.p_id), 'في مادة بنفس الاسم.');
      if (p.p_id == null) {
        const id = (db.seq.ingredients = (db.seq.ingredients || 0) + 1);
        db.ingredients.push({ id, name, unit: p.p_unit, pack_size: Number(p.p_pack_size), pack_price: Number(p.p_pack_price), stock_qty: Number(p.p_stock) > 0 ? Number(p.p_stock) : 0, low_threshold: Number(p.p_low) });
        if (Number(p.p_stock) > 0) db.ingredient_movements.push({ id: (db.seq.ingredient_movements = (db.seq.ingredient_movements || 0) + 1), ingredient_id: id, change: Number(p.p_stock), reason: 'restock', order_id: null, note: 'رصيد افتتاحي', created_by: ctx.uid, created_at: nowISO() });
        audit(db, ctx, 'إضافة مادة خام', name, '');
        return id;
      }
      const i = db.ingredients.find((x) => x.id === Number(p.p_id)); need(i, 'المادة غير موجودة.');
      need(i.unit === p.p_unit || !db.recipe_lines.some((r) => r.ingredient_id === i.id), 'ما فيك تغيّر وحدة مادة مستعملة بالمقادير. اعمل مادة جديدة.');
      if (i.pack_price !== Number(p.p_pack_price) || i.pack_size !== Number(p.p_pack_size)) audit(db, ctx, 'تعديل سعر مادة خام', name, `${i.pack_size} بـ ${i.pack_price} ← ${p.p_pack_size} بـ ${p.p_pack_price}`);
      Object.assign(i, { name, unit: p.p_unit, pack_size: Number(p.p_pack_size), pack_price: Number(p.p_pack_price), low_threshold: Number(p.p_low) });
      return i.id;
    },
    delete_ingredient(db, ctx, p) {
      need(ctx.role === 'manager', 'هذه العملية لصاحب المحل فقط.', '42501'); ingDefaults(db);
      const n = db.recipe_lines.filter((r) => r.ingredient_id === Number(p.p_id)).length;
      need(!n, `هالمادة داخلة بمقادير ${n} صنف. شيلها من المقادير أول.`);
      const i = db.ingredients.find((x) => x.id === Number(p.p_id)); need(i, 'المادة غير موجودة.');
      db.ingredients = db.ingredients.filter((x) => x !== i);
      db.ingredient_movements = db.ingredient_movements.filter((m) => m.ingredient_id !== i.id);
      audit(db, ctx, 'حذف مادة خام', i.name, '');
      return null;
    },
    save_recipe(db, ctx, p) {
      need(ctx.role === 'manager', 'هذه العملية لصاحب المحل فقط.', '42501'); ingDefaults(db);
      const m = db.menu_items.find((x) => x.id === Number(p.p_item)); need(m, 'الصنف غير موجود.');
      const lines = Array.isArray(p.p_lines) ? p.p_lines : null;
      need(lines && lines.length <= 40, 'المقادير غير صالحة.');
      need(lines.every((l) => typeof l.ingredient_id === 'number' && typeof l.qty === 'number' && l.qty > 0 && l.qty <= 100000 && db.ingredients.some((i) => i.id === l.ingredient_id)), 'المقادير غير صالحة: اختر المادة واكتب كمية أكبر من صفر.');
      need(new Set(lines.map((l) => l.ingredient_id)).size === lines.length, 'نفس المادة مكتوبة مرتين.');
      db.recipe_lines = db.recipe_lines.filter((r) => r.item_id !== m.id).concat(lines.map((l) => ({ item_id: m.id, ingredient_id: l.ingredient_id, qty: Math.round(l.qty * 100) / 100 })));
      audit(db, ctx, 'تعديل مقادير صنف', m.name, `${lines.length} مادة`);
      return null;
    },
    move_ingredient(db, ctx, p) {
      requireTill(ctx); ingDefaults(db);
      need(['restock', 'waste', 'adjust'].includes(p.p_reason), 'سبب الحركة غير صالح.');
      need(p.p_reason === 'restock' || ctx.role === 'manager', 'التالف والجرد لصاحب المحل فقط.', '42501');
      need(p.p_pack_price == null || ctx.role === 'manager', 'تغيير السعر لصاحب المحل فقط.', '42501');
      const ch = Math.round(Number(p.p_change) * 100) / 100;
      need(ch && Math.abs(ch) <= 1e8, 'الكمية غير صحيحة.');
      need(!(p.p_reason === 'restock' && ch < 0), 'التوريد لازم يكون كمية موجبة.');
      need(!(p.p_reason === 'waste' && ch > 0), 'التالف لازم يكون كمية سالبة.');
      const i = db.ingredients.find((x) => x.id === Number(p.p_id)); need(i, 'المادة غير موجودة.');
      i.stock_qty = Math.round((i.stock_qty + ch) * 100) / 100;
      if (p.p_pack_price != null) i.pack_price = Number(p.p_pack_price);
      db.ingredient_movements.push({ id: (db.seq.ingredient_movements = (db.seq.ingredient_movements || 0) + 1), ingredient_id: i.id, change: ch, reason: p.p_reason, order_id: null, note: (p.p_note || '').trim() || null, created_by: ctx.uid, created_at: nowISO() });
      if (p.p_reason !== 'restock') audit(db, ctx, p.p_reason === 'waste' ? 'تالف مادة خام' : 'جرد مادة خام', i.name, String(ch));
      return i.stock_qty;
    },
    adjust_stock(db, ctx, p, events) {
      requireTill(ctx);
      need(ctx.role === 'manager' || p.p_reason === 'restock', 'التالف وتصحيح الجرد لصاحب المحل فقط.', '42501');
      need(['restock', 'waste', 'adjust'].includes(p.p_reason), 'سبب الحركة غير صالح.');
      const ch = Number(p.p_change);
      need(Number.isInteger(ch) && ch !== 0 && Math.abs(ch) <= 100000, 'الكمية غير صالحة.');
      need(!(p.p_reason === 'restock' && ch < 0), 'التوريد يجب أن يكون بكمية موجبة.');
      need(!(p.p_reason === 'waste' && ch > 0), 'التالف يجب أن يكون بكمية سالبة.');
      need(!p.p_note || p.p_note.length <= 200, 'الملاحظة طويلة جداً.');
      const mi = db.menu_items.find((m) => m.id === Number(p.p_item_id));
      need(mi, 'الصنف غير موجود.');
      need(mi.stock_qty + ch >= 0, 'لا يمكن أن يصبح المخزون أقل من صفر.');
      const wasOut = mi.track_stock && mi.stock_qty <= 0;
      mi.stock_qty += ch;
      audit(db, ctx, 'حركة مخزون', mi.name, `${ch > 0 ? '+' : ''}${ch}`);
      db.stock_movements.push({ id: ++db.seq.stock_movements, item_id: mi.id, change: ch, reason: p.p_reason, note: (p.p_note || '').trim() || null, order_id: null, created_by: ctx.uid, created_at: nowISO() });
      if (mi.track_stock && wasOut !== (mi.stock_qty <= 0)) events.push(menuSignal('menu_items'));
      return mi.stock_qty;
    },
    set_item_available(db, ctx, p, events) {
      need(isStaff(ctx.role), 'غير مصرّح.', '42501');
      const mi = db.menu_items.find((m) => m.id === Number(p.p_item_id));
      need(mi, 'الصنف غير موجود.');
      mi.available = !!p.p_available;
      audit(db, ctx, mi.available ? 'صنف صار متوفر' : 'صنف نفد', mi.name, '');
      events.push(menuSignal('menu_items'));
      return null;
    },
    shift_summary(db, ctx, p) { requireTill(ctx); return blind(ctx, shiftSummary(db, p.p_shift_id)); },
    open_shift(db, ctx, p) {
      requireTill(ctx);
      const v = Number(p.p_opening_cash);
      need(p.p_opening_cash != null && v >= 0 && v <= 1e12, 'مبلغ بداية الوردية غير صالح.');
      need(!currentShift(db), 'يوجد وردية مفتوحة بالفعل.');
      audit(db, ctx, 'فتح وردية', '', `رصيد البداية ${v}`);
      db.shifts.push({ id: ++db.seq.shifts, status: 'open', opened_by: ctx.uid, opened_at: nowISO(), opening_cash: v, closed_by: null, closed_at: null, expected_cash: null, counted_cash: null, difference: null, note: null });
      return blind(ctx, shiftSummary(db, null));
    },
    close_shift(db, ctx, p) {
      requireTill(ctx);
      const id = currentShift(db);
      need(id, 'لا توجد وردية مفتوحة.');
      const c = Number(p.p_counted_cash);
      need(p.p_counted_cash != null && c >= 0 && c <= 1e12, 'المبلغ المعدود غير صالح.');
      need(!p.p_note || p.p_note.length <= 300, 'الملاحظة طويلة جداً.');
      const s = shiftSummary(db, id);
      Object.assign(db.shifts.find((x) => x.id === id), { status: 'closed', closed_by: ctx.uid, closed_at: nowISO(), expected_cash: s.expected_cash, counted_cash: c, difference: c - s.expected_cash, note: (p.p_note || '').trim() || null });
      audit(db, ctx, 'إغلاق وردية', `وردية #${id}`, `المعدود ${c} · الفرق ${c - s.expected_cash}`);
      return shiftSummary(db, id);
    },
    // ---------- تعديل المصاريف ومنع التكرار (dd_0035) ----------
    add_expense_once(db, ctx, p) {
      requireTill(ctx);
      db.request_keys ||= {};
      if (db.request_keys[p.p_key]) return { ...db.request_keys[p.p_key], repeated: true };
      const desc = (p.p_description || '').trim() || null;
      need(p.p_force || !db.expenses.some((e) => e.created_by === ctx.uid && !e.voided_at && e.category === p.p_category && e.amount === Number(p.p_amount) && (e.description || null) === desc && Date.now() - Date.parse(e.created_at) < 3 * 6e4), 'نفس المصروف تسجّل من شوي.', 'P0097');
      const res = { id: RPC.add_expense(db, ctx, { ...p, p_spent_at: null }) };
      db.request_keys[p.p_key] = res;
      return res;
    },
    pay_employee_once(db, ctx, p, events) {
      requireTill(ctx);
      db.request_keys ||= {};
      if (db.request_keys[p.p_key]) return { ...db.request_keys[p.p_key], repeated: true };
      const res = { result: RPC.pay_employee(db, ctx, p, events) ?? null };
      db.request_keys[p.p_key] = res;
      return res;
    },
    request_expense_edit(db, ctx, p, events) {
      requireTill(ctx);
      db.expense_requests ||= [];
      const e = db.expenses.find((x) => x.id === Number(p.p_expense_id));
      need(e && !e.voided_at, 'المصروف غير موجود أو ملغى.');
      need(!db.expense_requests.some((r) => r.expense_id === e.id && r.status === 'pending'), 'في تعديل لهالمصروف ناطر موافقة صاحب المحل.');
      const reason = needReason(p.p_reason), mgr = ctx.role === 'manager';
      const before = { category: e.category, amount: e.amount, description: e.description, from_drawer: e.from_drawer };
      if (mgr) applyExpense(db, ctx, e, p.p_changes, reason);
      else { const snap = JSON.stringify([db.expenses, db.shifts]); applyExpense(db, ctx, e, p.p_changes, reason); const [ex, sh] = JSON.parse(snap); db.expenses = ex; db.shifts = sh; }
      const row = { id: (db.seq.expense_requests = (db.seq.expense_requests || 0) + 1), expense_id: e.id, changes: p.p_changes, before, reason, status: mgr ? 'approved' : 'pending',
        requested_by: ctx.uid, requested_by_name: (db.profiles.find((x) => x.id === ctx.uid) || {}).full_name, requested_at: nowISO(), decided_by: mgr ? ctx.uid : null, decided_at: mgr ? nowISO() : null };
      db.expense_requests.push(row);
      events.push({ kind: 'pg', table: 'expense_requests', event: 'INSERT', new: clone(row) });
      audit(db, ctx, mgr ? 'تعديل مصروف' : 'طلب تعديل مصروف', `مصروف #${e.id}`, reason);
      return { id: row.id, applied: mgr };
    },
    decide_expense_edit(db, ctx, p, events) {
      need(ctx.role === 'manager', 'هذه العملية لصاحب المحل فقط.', '42501');
      const r = (db.expense_requests || []).find((x) => x.id === Number(p.p_id));
      need(r && r.status === 'pending', 'الطلب مو موجود أو انحسم من قبل.');
      if (p.p_approve) applyExpense(db, ctx, db.expenses.find((x) => x.id === r.expense_id), r.changes, r.reason);
      Object.assign(r, { status: p.p_approve ? 'approved' : 'rejected', decided_by: ctx.uid, decided_at: nowISO() });
      events.push({ kind: 'pg', table: 'expense_requests', event: 'UPDATE', new: clone(r) });
      audit(db, ctx, p.p_approve ? 'موافقة على تعديل مصروف' : 'رفض تعديل مصروف', `مصروف #${r.expense_id}`, r.reason);
      return { expense_id: r.expense_id, approved: !!p.p_approve };
    },
    add_expense(db, ctx, p) {
      requireTill(ctx);
      let sid = null;
      if (p.p_from_drawer) { sid = currentShift(db); need(sid, 'لا توجد وردية مفتوحة للدفع من الصندوق.'); need(Number(p.p_amount) <= shiftSummary(db, sid).expected_cash, 'المبلغ أكبر من الموجود بالصندوق.'); }
      const okCat = ['supplies', 'salaries', 'rent', 'utilities', 'maintenance', 'marketing', 'other'].includes(p.p_category);
      const amt = Number(p.p_amount);
      need(okCat && amt > 0 && amt <= 1e12 && (!p.p_description || p.p_description.length <= 200), 'بيانات المصروف غير صالحة (تأكد من النوع والمبلغ).');
      const id = ++db.seq.expenses;
      db.expenses.push({ id, category: p.p_category, amount: amt, description: (p.p_description || '').trim() || null, from_drawer: !!p.p_from_drawer, shift_id: sid, spent_at: p.p_spent_at || nowISO(), created_by: ctx.uid, created_at: nowISO() });
      return id;
    },
    report_sales(db, ctx, p) {
      need(ctx.role === 'manager', 'التقارير متاحة للمدير فقط.', '42501');
      checkRange(p.p_from, p.p_to);
      const tz = db.settings[0].timezone || 'Asia/Damascus';
      const o = db.orders.filter((x) => inRange(x.created_at, p.p_from, p.p_to));
      const ok = o.filter((x) => x.status !== 'cancelled');
      const ids = new Set(ok.map((x) => x.id));
      const li = db.order_items.filter((x) => ids.has(x.order_id));
      const prep = ok.filter((x) => x.ready_at);
      const ymd = (ts) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(ts));
      const hour = (ts) => Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(new Date(ts)));
      const agg = (m, k) => [...m].map(([key, rows]) => ({ [k]: key, orders: rows.length, revenue: sum(rows, (r) => r.total) }));
      return {
        summary: {
          orders: ok.length, subtotal: sum(ok, (x) => x.subtotal), discount: sum(ok, (x) => x.discount), service: sum(ok, (x) => x.service),
          tax: sum(ok, (x) => x.tax), revenue: sum(ok, (x) => x.total), avg_order: ok.length ? Math.round(sum(ok, (x) => x.total) / ok.length) : 0,
          items_sold: sum(li, (x) => x.qty), cancelled: o.filter((x) => x.status === 'cancelled').length,
          avg_prep_min: prep.length ? Math.round(sum(prep, (x) => Date.parse(x.ready_at) - Date.parse(x.created_at)) / prep.length / 6e4 * 10) / 10 : null,
        },
        by_day: agg(groupBy(ok, (x) => ymd(x.created_at)), 'day').sort((a, b) => a.day.localeCompare(b.day)),
        by_hour: agg(groupBy(ok, (x) => hour(x.created_at)), 'hour').sort((a, b) => a.hour - b.hour),
        top_items: [...groupBy(li, (x) => x.item_name)].map(([k, rows]) => ({ item_name: k, qty: sum(rows, (r) => r.qty), revenue: sum(rows, (r) => r.line_total) })).sort((a, b) => b.qty - a.qty).slice(0, 15),
        by_category: [...groupBy(li, (x) => x.category_name || '—')].map(([k, rows]) => ({ category: k, qty: sum(rows, (r) => r.qty), revenue: sum(rows, (r) => r.line_total) })).sort((a, b) => b.revenue - a.revenue),
        by_table: agg(groupBy(ok.filter((x) => x.table_number != null), (x) => x.table_number), 'table_number').sort((a, b) => a.table_number - b.table_number),
      };
    },
    report_inventory(db, ctx, p) {
      need(ctx.role === 'manager', 'الجرد متاح للمدير فقط.', '42501');
      checkRange(p.p_from, p.p_to);
      return db.menu_items.map((mi) => {
        const mv = db.stock_movements.filter((m) => m.item_id === mi.id);
        const inP = mv.filter((m) => inRange(m.created_at, p.p_from, p.p_to));
        const by = (r) => sum(inP.filter((m) => m.reason === r), (m) => m.change);
        const soldQty = sum(db.order_items.filter((oi) => {
          if (oi.item_id !== mi.id) return false;
          const o = db.orders.find((x) => x.id === oi.order_id);
          return o && o.status !== 'cancelled' && inRange(o.created_at, p.p_from, p.p_to);
        }), (oi) => oi.qty);
        return {
          id: mi.id, name: mi.name, category: (db.categories.find((c) => c.id === mi.category_id) || {}).name, track_stock: mi.track_stock,
          current_qty: mi.stock_qty, low_stock_threshold: mi.low_stock_threshold,
          opening_qty: mi.stock_qty - sum(mv.filter((m) => Date.parse(m.created_at) >= Date.parse(p.p_from)), (m) => m.change),
          closing_qty: mi.stock_qty - sum(mv.filter((m) => Date.parse(m.created_at) >= Date.parse(p.p_to)), (m) => m.change),
          restocked: by('restock'), wasted: -by('waste'), adjusted: by('adjust'), returned: by('cancel'), sold_qty: soldQty,
        };
      }).sort((a, b) => String(a.category).localeCompare(String(b.category)) || a.name.localeCompare(b.name));
    },
    report_pnl(db, ctx, p) {
      need(ctx.role === 'manager', 'التقارير متاحة للمدير فقط.', '42501');
      checkRange(p.p_from, p.p_to);
      const paid = db.orders.filter((o) => inRange(o.paid_at, p.p_from, p.p_to) && o.status !== 'cancelled');
      const ex = db.expenses.filter((e) => inRange(e.spent_at, p.p_from, p.p_to));
      const unpaid = db.orders.filter((o) => !o.paid_at && o.status !== 'cancelled' && inRange(o.created_at, p.p_from, p.p_to));
      const revenue = sum(paid, (o) => o.total);
      const expenses = sum(ex, (e) => e.amount);
      return {
        revenue, paid_orders: paid.length,
        cash: sum(paid.filter((o) => o.payment_method === 'cash'), (o) => o.total), card: sum(paid.filter((o) => o.payment_method === 'card'), (o) => o.total),
        discounts: sum(paid, (o) => o.discount), service: sum(paid, (o) => o.service), tax: sum(paid, (o) => o.tax), expenses,
        expenses_by_category: [...groupBy(ex, (e) => e.category)].map(([k, rows]) => ({ category: k, total: sum(rows, (r) => r.amount), count: rows.length })).sort((a, b) => b.total - a.total),
        net_profit: revenue - expenses, unpaid_count: unpaid.length, unpaid_total: sum(unpaid, (o) => o.total),
        shifts: db.shifts.filter((s) => inRange(s.opened_at, p.p_from, p.p_to)).sort((a, b) => a.opened_at.localeCompare(b.opened_at))
          .map((s) => ({ id: s.id, opened_at: s.opened_at, closed_at: s.closed_at, opening_cash: s.opening_cash, expected_cash: s.expected_cash, counted_cash: s.counted_cash, difference: s.difference })),
      };
    },
    call_service(db, ctx, p, events) {
      need(networkOk(db), 'هالخدمة متاحة من شبكة واي فاي الكافيه.');
      need(['waiter', 'charcoal', 'bill'].includes(p.p_kind), 'طلب غير صالح.');
      const n = Number(p.p_table);
      need(db.cafe_tables.some((t) => t.number === n && t.active), 'رقم الطاولة غير صالح. امسح رمز QR الموجود على طاولتك مرة أخرى.');
      if (db.service_calls.some((c) => c.table_number === n && c.kind === p.p_kind && !c.done_at && Date.parse(c.created_at) > Date.now() - 3e5)) return 'pending';
      need(db.service_calls.filter((c) => c.table_number === n && Date.parse(c.created_at) > Date.now() - 6e4).length < 3, 'انبعتت نداءات كتيرة. انتظر دقيقة.');
      const row = { id: ++db.seq.service_calls, table_number: n, kind: p.p_kind, created_at: nowISO(), done_at: null, done_by: null };
      db.service_calls.push(row);
      events.push({ kind: 'pg', table: 'service_calls', event: 'INSERT', new: clone(row) });
      return 'sent';
    },
    resolve_call(db, ctx, p, events) {
      need(ctx.role, 'غير مصرّح.', '42501');
      const c = db.service_calls.find((x) => x.id === Number(p.p_id));
      if (!c || c.done_at || !seesCall(db, ctx, c.kind)) return null;
      Object.assign(c, { done_at: nowISO(), done_by: ctx.uid });
      events.push({ kind: 'pg', table: 'service_calls', event: 'UPDATE', new: clone(c) });
      return null;
    },
    pin_employees(db, ctx) { need(ctx.role === 'manager', 'هذه العملية لصاحب المحل فقط.', '42501'); return db.employees.filter((e) => db.pins[e.account_id]).map((e) => e.id); },
    pin_accounts(db, ctx) { requireTill(ctx); return db.profiles.filter((p) => ['kitchen', 'waiter', 'shisha'].includes(p.role)).map((p) => ({ id: p.id, full_name: p.full_name, role: p.role, active: p.active, has_pin: !!db.pins[p.id] })); },
    my_call_kinds(db, ctx) { need(ctx.role, 'غير مصرّح.', '42501'); return callKinds(db, ctx.uid); },
    log_print(db, ctx, p) {
      requireTill(ctx);
      const old = db.print_log.find((x) => x.ref === p.p_ref);
      if (old) return { id: old.id, repeated: true };
      let snap = clone(p.p_snapshot), off = !!p.p_offline;
      if (typeof snap.copy_of === 'number') {
        const src = db.print_log.find((x) => x.id === snap.copy_of && x.kind === p.p_kind);
        need(src, 'الورقة الأصلية غير موجودة بالسجل.');
        snap = clone(src.snapshot); off = src.offline;
      } else if (!off && p.p_ref_id) {
        const o = p.p_kind === 'invoice' && db.orders.find((x) => x.id === Number(p.p_ref_id));
        if (o) snap = clone(Object.assign({}, o, { order_items: db.order_items.filter((i) => i.order_id === o.id) }));
        if (p.p_kind === 'shift') snap = blind(ctx, shiftSummary(db, Number(p.p_ref_id))) || snap;
      }
      const no = String(p.p_ref_id ?? snap.id ?? ''), orderAt = snap.created_at || snap.opened_at || null;
      const me = db.profiles.find((x) => x.id === ctx.uid) || {};
      const row = { id: (db.seq.print_log = (db.seq.print_log || 0) + 1), ref: p.p_ref, at: p.p_at || nowISO(), kind: p.p_kind, ref_id: p.p_ref_id, doc_no: no, order_at: orderAt,
        total: p.p_kind === 'invoice' && typeof snap.total === 'number' ? snap.total : null,
        copy: db.print_log.filter((x) => x.kind === p.p_kind && x.doc_no === no && x.order_at === orderAt).length + 1,
        offline: off, snapshot: snap, printed_by: ctx.uid, printed_by_name: me.full_name || null, printed_by_role: me.role || null };
      db.print_log.push(row);
      return { id: row.id, copy: row.copy };
    },
    mark_printed(db, ctx, p, events) {
      requireTill(ctx);
      const o = db.orders.find((x) => x.id === Number(p.p_order_id));
      need(o, 'الطلب غير موجود.');
      const first = !o.printed_at;
      if (first) o.printed_at = nowISO();
      audit(db, ctx, first ? 'طباعة فاتورة' : 'إعادة طباعة فاتورة', `طلب #${o.id} (${o.total})`, '');
      events.push({ kind: 'pg', table: 'orders', event: 'UPDATE', new: clone(o) });
      return null;
    },
    delete_order(db, ctx, p, events) {
      requireTill(ctx);
      const o = db.orders.find((x) => x.id === Number(p.p_order_id));
      need(o && o.status !== 'cancelled', 'الطلب غير موجود أو محذوف من قبل.');
      let reason = 'حذف خلال ربع ساعة، قبل الجاهزية وقبل الفاتورة', owner = ctx.role === 'manager';
      if (owner) reason = needReason(p.p_reason);
      else {
        need(!['ready', 'served'].includes(o.status), 'الطلب صار جاهز: حذفه بدو موافقة صاحب المحل.');
        need(!o.paid_at, 'ممنوع حذف طلب مدفوع.');
        need(!o.printed_at, 'انطبعتله فاتورة: حذفه بدو موافقة صاحب المحل.');
        need(Date.now() - Date.parse(o.created_at) <= 15 * 6e4, 'مرّ أكتر من ربع ساعة: حذفه بدو موافقة صاحب المحل مع السبب.');
      }
      cancelNow(db, ctx, o, events, reason, owner ? `حذف طلب (${o.paid_at ? 'مدفوع' : 'غير مدفوع'})` : 'حذف طلب');
      o.deleted_at = nowISO();
      db.cancel_requests.filter((r) => r.order_id === o.id && r.status === 'pending').forEach((r) => Object.assign(r, { status: 'approved', decided_by: ctx.uid, decided_at: nowISO() }));
      return null;
    },
    request_cancel(db, ctx, p, events) {
      requireTill(ctx);
      const o = db.orders.find((x) => x.id === Number(p.p_order_id));
      need(o, 'الطلب غير موجود.');
      need(o.status !== 'cancelled', 'الطلب محذوف من قبل.');
      need(!db.cancel_requests.some((r) => r.order_id === o.id && r.status === 'pending'), 'طلب الحذف مبعوت وناطر موافقة صاحب المحل.');
      const reason = needReason(p.p_reason);
      const r = { id: ++db.seq.cancel_requests, order_id: o.id, total: o.total, reason, status: 'pending', requested_by: ctx.uid, requested_by_name: db.profiles.find((x) => x.id === ctx.uid).full_name, requested_at: nowISO(), decided_by: null, decided_at: null };
      db.cancel_requests.push(r);
      audit(db, ctx, 'طلب حذف', `طلب #${o.id} (${o.total})`, `السبب: ${reason}`);
      events.push({ kind: 'pg', table: 'cancel_requests', event: 'INSERT', new: clone(r) });
      return r.id;
    },
    decide_cancel(db, ctx, p, events) {
      need(ctx.role === 'manager', 'الموافقة لصاحب المحل فقط.', '42501');
      const r = db.cancel_requests.find((x) => x.id === Number(p.p_id));
      need(r && r.status === 'pending', 'هذا الطلب انحسم من قبل.');
      const o = db.orders.find((x) => x.id === r.order_id);
      const ok = !!p.p_approve;
      if (ok) need(o && o.status !== 'cancelled', 'الطلب محذوف من قبل. ارفض طلب الإلغاء.');
      Object.assign(r, { status: ok ? 'approved' : 'rejected', decided_by: ctx.uid, decided_at: nowISO() });
      if (ok) { cancelNow(db, ctx, o, events, r.reason, `موافقة على حذف (طلبه ${r.requested_by_name})`); o.deleted_at = nowISO(); }
      else audit(db, ctx, 'رفض حذف', `طلب #${r.order_id}`, `طلبه: ${r.requested_by_name}`);
      events.push({ kind: 'pg', table: 'cancel_requests', event: 'UPDATE', new: clone(r) });
      return null;
    },
    void_expense(db, ctx, p) {
      need(ctx.role === 'manager', 'هذه العملية للمدير فقط.', '42501');
      const e = db.expenses.find((x) => x.id === Number(p.p_id));
      need(e && !e.voided_at, 'المصروف غير موجود أو ملغى.');
      need(!db.salary_payments.some((x) => x.expense_id === e.id), 'هذا المصروف دفعة راتب: ألغيه من تبويب «الرواتب».');
      const reason = needReason(p.p_reason);
      audit(db, ctx, 'إلغاء مصروف', `${e.amount}`, `السبب: ${reason}`);
      Object.assign(e, { voided_at: nowISO(), voided_by: ctx.uid, void_reason: reason, original_amount: e.amount, amount: 0 });
      return null;
    },
    pay_list(db, ctx) { requireTill(ctx); return db.employees.filter((e) => e.active && !e.deleted_at).map((e) => payState(db, e, today(db))).sort((a, b) => a.name.localeCompare(b.name, 'ar')); },
    pay_employee(db, ctx, p) {
      requireTill(ctx);
      const emp = db.employees.find((x) => x.id === Number(p.p_employee_id));
      need(emp && !emp.deleted_at, 'الموظف غير موجود.');
      need(emp.active, 'الموظف متوقف.');
      need(PAY_KINDS[p.p_kind], 'نوع الدفعة غير صالح.');
      need(ctx.role === 'manager' || ['salary', 'advance'].includes(p.p_kind), 'المكافأة والخصم لصاحب المحل فقط.', '42501');
      const amt = Number(p.p_amount);
      need(Number.isInteger(amt) && amt > 0 && amt <= 1e10, 'المبلغ غير صالح.');
      const date = ctx.role === 'manager' && p.p_date ? p.p_date : today(db);
      const state = payState(db, emp, date);
      if (['salary', 'advance'].includes(p.p_kind)) need(amt <= state.left, `المبلغ أكبر من الباقي لهالفترة (${state.left}).`);
      const when = emp.pay_period === 'daily' ? `يوم ${state.period_start}` : emp.pay_period === 'weekly' ? `أسبوع ${state.period_start}` : `شهر ${date.slice(0, 7)}`;
      let expenseId = null;
      if (p.p_kind !== 'deduction') {
        let sid = null;
        if (p.p_from_drawer) { sid = currentShift(db); need(sid, 'لا توجد وردية مفتوحة للدفع من الصندوق.'); need(amt <= shiftSummary(db, sid).expected_cash, 'المبلغ أكبر من الموجود بالصندوق.'); }
        expenseId = ++db.seq.expenses;
        db.expenses.push({ id: expenseId, category: 'salaries', amount: amt, description: [`${PAY_KINDS[p.p_kind]} ${emp.name} — ${when}`, (p.p_note || '').trim()].filter(Boolean).join(' · '), from_drawer: !!p.p_from_drawer, shift_id: sid, spent_at: nowISO(), created_by: ctx.uid, created_at: nowISO() });
      }
      const row = { id: ++db.seq.salary_payments, employee_id: emp.id, month: date.slice(0, 7), period_start: state.period_start, kind: p.p_kind, amount: amt, from_drawer: !!p.p_from_drawer && !!expenseId, expense_id: expenseId, note: (p.p_note || '').trim() || null, paid_at: nowISO(), paid_by: ctx.uid, voided_at: null, void_reason: null };
      db.salary_payments.push(row);
      audit(db, ctx, `تسجيل ${PAY_KINDS[p.p_kind]}`, emp.name, `${amt} · ${when}`);
      return Object.assign(payState(db, emp, date), { payment_id: row.id });
    },
    pay_salary(db, ctx, p) {
      need(ctx.role === 'manager', 'الرواتب لصاحب المحل فقط.', '42501');
      const emp = db.employees.find((x) => x.id === Number(p.p_employee_id));
      need(emp, 'الموظف غير موجود.');
      need(PAY_KINDS[p.p_kind], 'نوع الدفعة غير صالح.');
      const amt = Number(p.p_amount);
      need(Number.isInteger(amt) && amt > 0 && amt <= 1e10, 'المبلغ غير صالح.');
      need(/^\d{4}-(0[1-9]|1[0-2])$/.test(p.p_month || ''), 'اختر الشهر.');
      need(!p.p_note || p.p_note.length <= 200, 'الملاحظة طويلة جداً.');
      let expenseId = null;
      if (p.p_kind !== 'deduction') {   // الخصم ما بيطلّع مصاري
        let sid = null;
        if (p.p_from_drawer) { sid = currentShift(db); need(sid, 'لا توجد وردية مفتوحة للدفع من الصندوق.'); need(amt <= shiftSummary(db, sid).expected_cash, 'المبلغ أكبر من الموجود بالصندوق.'); }
        expenseId = ++db.seq.expenses;
        db.expenses.push({ id: expenseId, category: 'salaries', amount: amt, description: `${PAY_KINDS[p.p_kind]} ${emp.name} — ${p.p_month}`, from_drawer: !!p.p_from_drawer, shift_id: sid, spent_at: nowISO(), created_by: ctx.uid, created_at: nowISO() });
      }
      const row = { id: ++db.seq.salary_payments, employee_id: emp.id, month: p.p_month, kind: p.p_kind, amount: amt, from_drawer: !!p.p_from_drawer && !!expenseId, expense_id: expenseId, note: (p.p_note || '').trim() || null, paid_at: nowISO(), paid_by: ctx.uid, voided_at: null, void_reason: null };
      db.salary_payments.push(row);
      audit(db, ctx, `تسجيل ${PAY_KINDS[p.p_kind]}`, emp.name, `${amt} · شهر ${p.p_month}`);
      return row.id;
    },
    void_salary(db, ctx, p) {
      need(ctx.role === 'manager', 'الرواتب لصاحب المحل فقط.', '42501');
      const row = db.salary_payments.find((x) => x.id === Number(p.p_id));
      need(row && !row.voided_at, 'الدفعة غير موجودة أو ملغاة.');
      const reason = needReason(p.p_reason);
      const e = db.expenses.find((x) => x.id === row.expense_id);
      if (e) {
        Object.assign(e, { voided_at: nowISO(), voided_by: ctx.uid, void_reason: reason, original_amount: e.amount, amount: 0 });
      }
      Object.assign(row, { voided_at: nowISO(), void_reason: reason });
      audit(db, ctx, 'إلغاء دفعة راتب', (db.employees.find((x) => x.id === row.employee_id) || {}).name, `${row.amount} · السبب: ${reason}`);
      return null;
    },
    loyalty_card(db, ctx, p) { const c = db.loyalty_cards.find((x) => x.code === p.p_code); return c ? cardJson(db, c) : null; },
    loyalty_join(db, ctx, p) {
      need(loyalty(db).allow_signup, 'التسجيل من الجوال متوقف حالياً. اطلب من الكاشير يعملك بطاقة.');
      const minute = Date.now() - 6e4;
      need(db.loyalty_cards.filter((c) => Date.parse(c.created_at) > minute).length < 20, 'ضغط كبير حالياً، جرّب بعد دقيقة.');
      return cardJson(db, createCard(db, p.p_name, p.p_phone, null));
    },
    loyalty_recover(db, ctx, p) {
      const ph = phoneKey(p.p_phone), now = Date.now();
      db.recover_fails = (db.recover_fails || []).filter((x) => x.at > now - 36e5);
      if (db.recover_fails.filter((x) => x.phone === ph).length >= 5) return { error: 'محاولات كتيرة على هالرقم. جرّب بعد ساعة، أو اطلب من الكاشير.' };
      const c = db.loyalty_cards.find((x) => x.phone === ph);
      if (!c || nameKey(c.name) !== nameKey(p.p_name)) { db.recover_fails.push({ phone: ph, at: now }); return { error: 'الاسم أو الرقم ما بيطابقوا بطاقة مسجّلة. اكتبهم متل أول مرة، أو اطلب من الكاشير.' }; }
      return cardJson(db, c);
    },
    loyalty_staff_create(db, ctx, p) { requireTill(ctx); const c = createCard(db, p.p_name, p.p_phone, ctx.uid); audit(db, ctx, 'بطاقة ولاء جديدة', c.name, ''); return cardJson(db, c, true); },
    loyalty_find(db, ctx, p) {
      requireTill(ctx);
      const q = String(p.p_query || '').trim().toUpperCase();
      if (!q) return [...db.loyalty_cards].sort((a, b) => String(b.last_stamp_at || b.created_at).localeCompare(String(a.last_stamp_at || a.created_at))).slice(0, 30).map((c) => cardJson(db, c, true));
      const code = q.replace(/-/g, '');
      if (/^[A-HJ-NP-Z2-9]{10}$/.test(code)) return db.loyalty_cards.filter((c) => c.code === code).map((c) => cardJson(db, c, true));
      const d = phoneKey(q);
      const hits = /^\d+$/.test(d) && d.length >= 4 ? db.loyalty_cards.filter((c) => c.phone.endsWith(d)) : db.loyalty_cards.filter((c) => nameKey(c.name).includes(nameKey(q)));
      return hits.slice(0, 20).map((c) => cardJson(db, c, true));
    },
    loyalty_stamp(db, ctx, p) {
      requireTill(ctx);
      const s = loyalty(db), c = findCard(db, p.p_code);
      need(s.active, 'بطاقة الولاء متوقفة من الإعدادات.');
      if (s.daily_limit) {
        const day = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Damascus' }).format(new Date(t));
        const today = db.loyalty_events.filter((e) => e.card_id === c.id && ['stamp', 'unstamp'].includes(e.kind) && day(e.created_at) === day(Date.now())).reduce((a, e) => a + (e.kind === 'stamp' ? e.amount : -e.amount), 0);
        need(today < s.daily_limit, `وصلت البطاقة لحد اليوم (${s.daily_limit} أختام).`);
      }
      c.stamps = Math.min(100, c.stamps + 1); c.last_stamp_at = nowISO();
      loyEvent(db, c, 'stamp', 1, ctx.uid); audit(db, ctx, 'ختم ولاء', c.name, `${c.stamps}/${s.stamps_needed}`);
      return cardJson(db, c, true);
    },
    loyalty_unstamp(db, ctx, p) {
      requireTill(ctx); const c = findCard(db, p.p_code);
      need(c.stamps > 0, 'لا يوجد ختم للتراجع عنه.');
      c.stamps -= 1; loyEvent(db, c, 'unstamp', 1, ctx.uid); audit(db, ctx, 'تراجع عن ختم', c.name, `${c.stamps}`);
      return cardJson(db, c, true);
    },
    loyalty_redeem(db, ctx, p) {
      requireTill(ctx); const s = loyalty(db), c = findCard(db, p.p_code);
      need(c.stamps >= s.stamps_needed, `باقي ${s.stamps_needed - c.stamps} أختام قبل الهدية.`);
      c.stamps -= s.stamps_needed; c.rewards_redeemed += 1;
      loyEvent(db, c, 'redeem', s.stamps_needed, ctx.uid); audit(db, ctx, 'تسليم هدية ولاء', c.name, s.reward);
      return cardJson(db, c, true);
    },
    loyalty_save_settings(db, ctx, p) {
      need(ctx.role === 'manager', 'إعدادات البطاقة لصاحب المحل فقط.', '42501');
      const needed = Number(p.p_needed), reward = String(p.p_reward || '').trim(), w = Number(p.p_welcome || 0), lim = Number(p.p_limit || 0), note = String(p.p_note || '').trim();
      need(Number.isInteger(needed) && needed >= 2 && needed <= 30, 'عدد الأختام بين 2 و 30.');
      need(reward.length >= 1 && reward.length <= 60, 'اكتب الهدية (حتى 60 حرف).');
      need(Number.isInteger(w) && w >= 0 && w <= 5 && Number.isInteger(lim) && lim >= 0 && lim <= 20 && note.length <= 200, 'قيم الإعدادات غير صالحة.');
      Object.assign(loyalty(db), { stamps_needed: needed, reward, welcome_stamps: w, daily_limit: lim, card_note: note, active: !!p.p_active, allow_signup: !!p.p_signup });
      audit(db, ctx, 'تعديل إعدادات الولاء', reward, `${needed} أختام`);
      return null;
    },
    loyalty_delete_card(db, ctx, p) {
      need(ctx.role === 'manager', 'هذه العملية لصاحب المحل فقط.', '42501');
      const c = findCard(db, p.p_code);
      db.loyalty_cards = db.loyalty_cards.filter((x) => x !== c);
      db.loyalty_events = db.loyalty_events.filter((x) => x.card_id !== c.id);
      audit(db, ctx, 'حذف بطاقة ولاء', c.name, `${c.stamps} أختام`);
      return null;
    },
    loyalty_edit_card(db, ctx, p) {
      need(ctx.role === 'manager', 'تعديل البطاقة لصاحب المحل فقط.', '42501');
      const c = findCard(db, p.p_code), n = String(p.p_name || '').trim(), ph = phoneKey(p.p_phone), st = Number(p.p_stamps);
      need(n.length >= 2 && n.length <= 60 && /^\d{7,15}$/.test(ph) && Number.isInteger(st) && st >= 0 && st <= 100, 'بيانات البطاقة غير صالحة.');
      need(!db.loyalty_cards.some((x) => x.id !== c.id && x.phone === ph), 'الرقم مستعمل ببطاقة تانية.');
      audit(db, ctx, 'تعديل بطاقة ولاء', c.name, `الأختام ${c.stamps} ← ${st}`);
      Object.assign(c, { name: n, phone: ph, stamps: st });
      return cardJson(db, c, true);
    },
    my_network_ip(db, ctx) {
      need(ctx.role, 'غير مصرّح.', '42501');
      return { ip: DEMO_IP, suggested: DEMO_IP + '/32', allowed_now: networkOk(db) };
    },
    set_wifi_lock(db, ctx, p, events) {
      need(till(ctx.role), 'هذه العملية للمدير أو الكاشير فقط.', '42501');
      const list = (p.p_networks || []).map((x) => String(x).trim()).filter(Boolean);
      need(list.length <= 10, 'الحد الأقصى 10 عناوين.');
      const nets = list.map((v) => {
        const m = v.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(\/(\d{1,2}))?$/);
        need(m && m.slice(1, 5).every((x) => Number(x) <= 255) && (!m[6] || Number(m[6]) <= 32), `العنوان "${v}" غير صالح. مثال صحيح: 185.12.34.56`);
        return m[5] ? v : v + '/32';
      });
      need(!(p.p_enabled && !nets.length), 'أضف عنوان شبكة واحد على الأقل قبل تفعيل القفل.');
      const s = db.settings[0];
      s.wifi_lock = !!p.p_enabled;
      s.allowed_networks = [...new Set(nets)];
      events.push(menuSignal('settings'));
      return { wifi_lock: s.wifi_lock, allowed_networks: s.allowed_networks };
    },
  };

  const offlineError = () => ({ data: null, error: { message: 'TypeError: Failed to fetch' } });   // محاكاة انقطاع النت
  async function rpc(name, params) {
    await delay(80 + Math.random() * 120);
    if (!navigator.onLine) return offlineError();
    const fn = RPC[name];
    if (!fn) return { data: null, error: { message: `function ${name} not found`, code: 'PGRST202' } };
    try {
      const db = db0();
      const events = [];
      const data = fn(db, me(), params || {}, events);
      syncIngredients(db, me());
      commit(db, events);
      return { data: data === undefined ? null : clone(data), error: null };
    } catch (e) {
      return { data: null, error: { message: e.message, code: e.code || 'P0001', details: null, hint: null } };
    }
  }

  // =========================================================
  // القنوات اللحظية
  // =========================================================
  function channel(name) {
    const handlers = [];
    const ch = {
      topic: name,
      on(type, filter, cb) { handlers.push({ type, filter: filter || {}, cb }); return ch; },
      subscribe(cb) { channels.add(ch); setTimeout(() => cb && cb('SUBSCRIBED'), 30); return ch; },
      unsubscribe() { channels.delete(ch); return Promise.resolve('ok'); },
      send() { return Promise.resolve('ok'); },
      _deliver(ev) {
        handlers.forEach((h) => {
          if (h.type === 'postgres_changes' && ev.kind === 'pg' && (h.filter.table === ev.table) && (h.filter.event === '*' || h.filter.event === ev.event)) {
            setTimeout(() => h.cb({ eventType: ev.event, table: ev.table, schema: 'public', new: ev.new || {}, old: ev.old || {} }), 0);
          }
          if (h.type === 'broadcast' && ev.kind === 'broadcast' && ev.topic === name && (!h.filter.event || h.filter.event === ev.event)) {
            setTimeout(() => h.cb({ event: ev.event, payload: ev.payload, type: 'broadcast' }), 0);
          }
        });
      },
    };
    return ch;
  }

  // =========================================================
  // المساعد الذكي: ردود تجريبية جاهزة (لا اتصال بأي سيرفر)
  // =========================================================
  const realFetch = window.fetch.bind(window);
  window.fetch = async function (url, opts) {
    if (String(url).startsWith('https://demo-assistant.invalid')) {
      await delay(700);
      let q = '';
      try { const m = JSON.parse(opts.body).messages; q = String(m[m.length - 1].content || ''); } catch (e) { /* تجاهل */ }
      const db = load();
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const paid = db.orders.filter((o) => o.paid_at && Date.parse(o.paid_at) >= today.getTime());
      const rev = paid.reduce((a, o) => a + o.total, 0);
      const low = db.menu_items.filter((m) => m.track_stock && m.stock_qty <= m.low_stock_threshold).map((m) => `${m.name} (${m.stock_qty})`);
      let reply;
      if (/مخزون|ناقص|نفد/.test(q)) reply = low.length ? `الأصناف التي تحتاج توريد: ${low.join('، ')}.` : 'كل الأصناف المتتبَّعة بكميات جيدة.';
      else if (/مبيع|دخل|اليوم|محصل/.test(q)) reply = `اليوم تم تحصيل ${paid.length} طلب بإجمالي ${rev.toLocaleString('en-US')} ${db.settings[0].currency}.`;
      else reply = 'هذا مساعد تجريبي 🤖 بعد الربط الحقيقي يجاوب على أي سؤال عن مبيعاتك ومخزونك وطلباتك. جرّب: "كم مبيعات اليوم؟" أو "شو الناقص بالمخزون؟"';
      return new Response(JSON.stringify({ reply }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return realFetch(url, opts);
  };

  // =========================================================
  // الواجهة: شريط "نسخة تجريبية" + دخول سريع بضغطة
  // =========================================================
  function guideOrderId() {
    try { return (JSON.parse(localStorage.getItem(GUIDE_KEY) || 'null') || {}).orderId || null; } catch (e) { return null; }
  }

  function resetDemo() {
    try {
      localStorage.removeItem(DB_KEY);
      localStorage.removeItem(GUIDE_KEY);
            Object.keys(localStorage).filter((k) => k.startsWith('dailydose-cart-')).forEach((k) => localStorage.removeItem(k));
    } catch (e) { /* تجاهل */ }
    cache = null;
    bc?.postMessage({ kind: 'reset' });
    location.reload();
  }
  bc?.addEventListener('message', (m) => { if (m.data && m.data.kind === 'reset') location.reload(); });

  function ui() {
    const ribbon = document.createElement('div');
    ribbon.textContent = 'نسخة تجريبية — الطلبات ما بتوصل للمحل';
    ribbon.setAttribute('role', 'note');
    ribbon.style.cssText = 'position:fixed;z-index:9999;inset-inline-start:0;bottom:0;pointer-events:none;background:#c9a45c;color:#032e24;font:800 11px/1.8 Cairo,system-ui,sans-serif;padding:2px 10px;border-start-end-radius:10px';
    const addRibbon = () => document.body.appendChild(ribbon);
    if (!document.getElementById('print-area')) addRibbon(); else { ribbon.className = 'no-print'; addRibbon(); }
    // أزرار الدخول السريع على شاشة تسجيل الدخول
    const addQuick = () => {
      const form = document.querySelector('.login-box form, form.login-box');
      if (!form || form.querySelector('.pvd-quick')) return;
      const box = document.createElement('div');
      box.className = 'pvd-quick';
      box.innerHTML = '<p>نسخة تجريبية — اضغط للدخول مباشرة</p><div>'
        + '<button type="button" data-as="manager">👔 صاحب المحل</button><button type="button" data-as="cashier">💵 كاشير ١</button><button type="button" data-as="cashier2">💵 كاشير ٢</button><button type="button" data-as="kitchen">👨‍🍳 مطبخ</button><button type="button" data-as="waiter">🛎️ كرسون</button><button type="button" data-as="shisha">🔥 أراكيل</button></div>';
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-as]');
        if (!b) return;
        form.querySelector('[name=email]').value = ROLE_EMAIL[b.dataset.as];
        form.querySelector('[name=password]').value = PASSWORD;
        form.requestSubmit();
      });
      form.appendChild(box);
    };
    new MutationObserver(addQuick).observe(document.body, { childList: true, subtree: true });
    addQuick();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ui); else ui();

  // =========================================================
  // الواجهة البرمجية المطابقة لـ supabase-js
  // =========================================================
  const client = {
    from: (t) => new Query(t),
    rpc,
    auth,
    channel,
    removeChannel: (ch) => { channels.delete(ch); return Promise.resolve('ok'); },
    functions: {
      async invoke(name, opts) {
        if (name === 'notify-waiters') return { data: { publicKey: null }, error: null };
        if (name === 'pin-login') {
          const b = (opts && opts.body) || {}, db = db0(), ctx = me();
          const fail = (m) => ({ data: null, error: { message: m, context: { json: async () => ({ error: m }) } } });
          const PIN = ['kitchen', 'waiter', 'shisha'];
          const active = (p) => p && p.active && !db.employees.some((e) => e.account_id === p.id && !e.active);
          if (b.action === 'login') {
            const p = db.profiles.find((x) => db.pins[x.id] === b.pin && PIN.includes(x.role) && active(x));
            return p ? { data: { token_hash: 'demo:' + p.email }, error: null } : fail('الرمز غير صحيح.');
          }
          if (!['manager', 'cashier'].includes(ctx.role)) return fail('هذه العملية لصاحب المحل أو الكاشير.');
          const pinProblem = (id) => (!/^\d{6}$/.test(b.pin || '') ? 'الرمز لازم يكون ٦ أرقام.' : Object.entries(db.pins).some(([k, v]) => v === b.pin && k !== id) ? 'هالرمز مستعمل لعامل تاني. اختر غيره.' : null);
          const make = (name, role) => {
            const id = crypto.randomUUID();
            db.profiles.push({ id, full_name: name, role, active: true, email: 'pin-' + id + '@pin.dailydose.app', created_at: nowISO() });
            return db.profiles[db.profiles.length - 1];
          };
          if (b.action === 'create') {
            if (!PIN.includes(b.role)) return fail('الوظيفة غير صالحة.');
            const bad = pinProblem(null); if (bad) return fail(bad);
            const p = make(b.name, b.role); db.pins[p.id] = b.pin; commit(db, []); return { data: { ok: true }, error: null };
          }
          let p = db.profiles.find((x) => x.id === b.account_id);
          let emp = null;
          if (!b.account_id) {
            if (ctx.role !== 'manager') return fail('هذه العملية لصاحب المحل.');
            emp = db.employees.find((e) => e.id === Number(b.employee_id));
            if (!emp) return fail('الموظف غير موجود.');
            p = db.profiles.find((x) => x.id === emp.account_id);
          }
          if (p && !PIN.includes(p.role)) return fail('رمز الدخول للمطبخ والكرسون والأراكيل فقط.');
          if (b.action === 'set') {
            const bad = pinProblem(p && p.id); if (bad) return fail(bad);
            if (!p) {
              const role = emp.recv_waiter ? 'waiter' : emp.recv_charcoal ? 'shisha' : ['مطبخ', 'باريستا'].includes(emp.job) ? 'kitchen' : null;
              if (!role) return fail('حدد وظيفته أولاً.');
              p = make(emp.name, role); emp.account_id = p.id;
            }
            db.pins[p.id] = b.pin; p.active = true;
          } else {
            if (!p) return fail('ما إله حساب دخول.');
            if (b.action === 'remove') delete db.pins[p.id];
            p.active = b.action === 'toggle' && !!b.active;
          }
          commit(db, []);
          return { data: { ok: true }, error: null };
        }
        if (name === 'manage-staff' && opts && opts.body && opts.body.action === 'set_active') {
          const db = db0(), t = db.profiles.find((x) => x.id === opts.body.user_id);
          if (t) t.active = !!opts.body.active;
          commit(db, []);
          return { data: { ok: true }, error: null };
        }
        if (name === 'manage-staff' && opts && opts.body && opts.body.action === 'create') {
          const b = opts.body, db = db0(), ctx = me();
          const fail = (m) => ({ data: null, error: { message: m, context: { json: async () => ({ error: m }) } } });
          if (ctx.role !== 'manager') return fail('هذه العملية لصاحب المحل فقط.');
          if (db.profiles.some((x) => x.email === b.email)) return fail('هذا البريد مسجّل مسبقاً.');
          const id = crypto.randomUUID();
          db.profiles.push({ id, full_name: b.full_name, role: b.role, active: true, email: b.email, created_at: nowISO() });
          commit(db, []);
          return { data: { ok: true, id }, error: null };
        }
        const msg = 'إضافة الموظفين وكلمات السر بتشتغل لما نربط القاعدة الحقيقية.';
        return { data: null, error: { message: msg, context: { json: async () => ({ error: msg }) } } };
      },
    },
  };
  window.supabase = { createClient: () => client };
  window.PV_DEMO = { reset: resetDemo, accounts: ROLE_EMAIL, password: PASSWORD };
})();
