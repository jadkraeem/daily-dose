// منيو الزبون (تصميم ديلي دوز المعتمد) — الأسعار والطلب بيتأكدوا على السيرفر
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DB_SCHEMA, LOYALTY_STORE } from './config.js?v=134';

const dbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  db: { schema: DB_SCHEMA }, auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'dd-menu' },
});
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id);
const fmt = (n) => Number(n).toLocaleString('en-US');
const CUR = 'ل.س';

// رقم الطاولة من رمز QR (?table=7). بينحفظ لهالتبويب ٧ دقايق من آخر استعمال، وبينشال من الرابط
// حتى ما يرجع الزبون يطلب من سجل المتصفح بعد ما يروح: لازم يمسح الكود من جديد
const SCAN_KEY = 'dd-table-scan';
const SCAN_LIFE = 7 * 60e3;
/** أي استعمال (إضافة، طلب، نداء) بيمدّد الجلسة ٧ دقايق كمان */
function touchScan() {
  if (!tableFromQR) return;
  try { sessionStorage.setItem(SCAN_KEY, JSON.stringify({ t: tableFromQR, at: Date.now() })); } catch { /* تخزين محجوب */ }
}
const rawTable = new URLSearchParams(location.search).get('table');
// رمز السفري: ?table=takeaway (بيطلب باسمه ورقمه وبيستلم من الكاشير)
const scanned = rawTable && rawTable.trim() === 'takeaway' ? 'takeaway' : rawTable && /^[0-9]{1,3}$/.test(rawTable.trim()) ? Number(rawTable.trim()) : null;
const isTakeaway = () => tableFromQR === 'takeaway';
const CONTACT_KEY = 'dd-takeaway-contact';
const digits = (v) => String(v || '').replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/[\s-]/g, '');
function readScan() {
  try {
    const s = JSON.parse(sessionStorage.getItem(SCAN_KEY) || 'null');
    return s && Date.now() - s.at < SCAN_LIFE ? s.t : null;
  } catch { return null; }
}
if (scanned) {
  try { sessionStorage.setItem(SCAN_KEY, JSON.stringify({ t: scanned, at: Date.now() })); } catch { /* تخزين محجوب */ }
  history.replaceState(null, '', location.pathname + location.hash);
}
let tableFromQR = scanned || readScan();

// بناء آمن: كل نص من القاعدة بيروح textContent
function h(tag, attrs, kids) {
  const el = document.createElement(tag);
  if (attrs) for (const k in attrs) { const v = attrs[k]; if (v == null || v === false) continue; if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v; else el.setAttribute(k, v === true ? '' : v); }
  (kids || []).forEach((c) => { if (c != null) el.append(c); });
  return el;
}
// أيقونات خطية (نصوص ثابتة منّا، مو من القاعدة)
const ICONS = {
  cup: '<path d="M14 24h30v12a14 14 0 0 1-14 14h-2a14 14 0 0 1-14-14z"/><path d="M44 28h4a6 6 0 0 1 0 12h-4"/><path d="M12 54h38"/><path d="M24 12c-2 3 2 5 0 8M31 12c-2 3 2 5 0 8"/>',
  espresso: '<path d="M20 30h20v8a10 10 0 0 1-10 10 10 10 0 0 1-10-10z"/><path d="M40 33h3a4 4 0 0 1 0 8h-3"/><path d="M14 52h34"/><path d="M27 20c-1.5 2 1.5 4 0 6M33 20c-1.5 2 1.5 4 0 6"/>',
  tea: '<path d="M16 26h26v10a13 13 0 0 1-26 0z"/><path d="M42 29h3a5 5 0 0 1 0 10h-3"/><path d="M29 26V14"/><rect x="25" y="9" width="8" height="6" rx="1"/>',
  frappe: '<path d="M18 22h28l-3 34a3 3 0 0 1-3 3H24a3 3 0 0 1-3-3z"/><path d="M16 17h32v5H16z"/><path d="M36 17l4-11"/><path d="M21 30c6 3 16 3 22 0"/>',
  juice: '<path d="M20 18h24l-4 40H24z"/><path d="M21 28h22"/><path d="M36 18l6-12"/><circle cx="46" cy="19" r="6"/><path d="M46 13v12M40 19h12"/>',
  cake: '<path d="M10 50h44"/><path d="M14 50V36l36-10v24"/><path d="M14 36l36-10"/><path d="M14 43c8-3 20-6 36-10"/>',
  pancake: '<path d="M12 46c0 3 9 6 20 6s20-3 20-6"/><path d="M12 46v-5c0-3 9-5 20-5s20 2 20 5v5"/><path d="M14 36c0-3 8-5 18-5s18 2 18 5"/><path d="M24 31c0-5 4-9 8-9s8 4 8 9"/>',
  shisha: '<path d="M24 58h16"/><path d="M26 58c-6-4-6-14 6-16 12 2 12 12 6 16"/><path d="M32 42V22"/><path d="M25 22h14l-2-6H27z"/><path d="M30 11h4"/><path d="M32 32c10 0 17 5 18 14"/>',
  plus: '<path d="M32 14v36M14 32h36"/>', minus: '<path d="M14 32h36"/>'
};
function icon(name, cls) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 64 64'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls); s.innerHTML = ICONS[name] || ICONS.cup; return s; }
function iconFor(code, ar) {
  if (code === 'shisha') return 'shisha';
  if (code === 'dessert') return /بان كيك|وافل|كريب/.test(ar) ? 'pancake' : 'cake';
  if (code === 'cold') return /فراب|شيك|ايس|آيس|أيس|سموذي/.test(ar) ? 'frappe' : 'juice';
  if (/شاي|زهورات|بابونج|زنجبيل|كمون|ميلو/.test(ar)) return 'tea';
  if (/اسبريسو|تركية|ميكاتو/.test(ar)) return 'espresso';
  return 'cup';
}

// ---------- المنيو من القاعدة ----------
let sections = [], items = {}, cart = [], offers = [];  // cart: [{id, name, price, qty, note}]
const codeFor = (name) => /أراكيل|أركيلة|شيشة/.test(name) ? 'shisha' : /حلو/.test(name) ? 'dessert' : /بارد|عصائر/.test(name) ? 'cold' : 'hot';
const EN = { hot: 'HOT DRINKS', cold: 'COLD DRINKS', dessert: 'DESSERTS', shisha: 'SHISHA' };
// خصم العرض للعرض على الشاشة فقط: السعر الحقيقي بيتحسب على السيرفر
function discountOf(m) {
  const now = Date.now(); let best = 0;
  offers.forEach((o) => {
    if (o.discount_type === 'none' || (o.starts_at && Date.parse(o.starts_at) > now) || (o.ends_at && Date.parse(o.ends_at) <= now)) return;
    if (!(o.item_id === m.id || o.category_id === m.category_id || (o.item_ids || []).includes(m.id) || (o.item_id == null && o.category_id == null && o.item_ids == null))) return;
    const d = o.discount_type === 'percent' ? Math.round(m.price * o.discount_value / 100) : Math.round(o.discount_value);
    best = Math.max(best, Math.min(m.price, d));
  });
  return best;
}

let menuSig = '';
async function loadMenu() {
  const [{ data: cats, error: e1 }, { data: prods, error: e2 }, { data: offs, error: e3 }] = await Promise.all([
    dbClient.from('categories').select('id, name, sort').order('sort').order('id'),
    dbClient.from('menu_items').select('id, category_id, name, name_en, price, sort, sold_out, off_label').order('sort').order('id'),
    dbClient.from('offers').select('id, title, discount_type, discount_value, item_id, item_ids, category_id, starts_at, ends_at').order('id')
  ]);
  if (e1 || e2 || e3 || !prods) throw (e1 || e2 || e3 || new Error('no data'));
  offers = offs || [];
  const sig = JSON.stringify([cats, prods, offers]);
  if (built && sig === menuSig) return;   // ما تغيّر شي: ما منهزّ الشاشة
  menuSig = sig;
  items = {};
  sections = (cats || []).map((c) => {
    const code = codeFor(c.name);
    return {
      id: c.id, name: c.name, code, en: EN[code],
      items: prods.filter((p) => p.category_id === c.id).map((p) => {
        const off = discountOf(p);
        const it = { id: String(p.id), ar: p.name, en: p.name_en || '', price: p.price - off, was: off ? p.price : 0, ok: !p.sold_out, label: p.off_label || '' };
        items[it.id] = it; return it;
      })
    };
  }).filter((s) => s.items.length);
  cart.forEach((l) => { if (items[l.id]) l.price = items[l.id].price; });
  renderMenu();
}

// ---------- نزول الأصناف ----------
// كل صنف بينزل لما يوصل للشاشة، واللي بيظهروا سوا بينزلوا ورا بعض
const dropper = new IntersectionObserver((es) => es.filter((e) => e.isIntersecting).forEach((e, i) => {
  const el = e.target; dropper.unobserve(el);
  el.style.setProperty('--d', Math.min(i, 7) * 90 + 'ms');
  el.classList.replace('wait', 'drop');
}), { rootMargin: '0px 0px -30px 0px' });
function armDrop(list) {
  if (reduce) return;
  list.forEach((el) => { dropper.unobserve(el); el.classList.remove('drop'); el.classList.add('wait'); dropper.observe(el); });
}
$('menu').addEventListener('animationend', (e) => { if (e.animationName === 'drop') e.target.classList.remove('drop'); });

let built = false;
function renderMenu() {
  const menu = $('menu'), tabs = $('tabs');
  const scrollKeep = scrollY;
  menu.textContent = ''; tabs.querySelectorAll('a').forEach((a) => a.remove());
  let n = 0;
  sections.forEach((s, si) => {
    tabs.insertBefore(h('a', { href: '#cat-' + si, 'data-i': si, text: s.name }), $('tabBar'));
    menu.append(h('section', { class: 'cat', id: 'cat-' + si }, [
      h('div', { class: 'cat-head' }, [
        h('div', null, [h('span', { class: 'label', text: String(si + 1).padStart(2, '0') + ' — ' + s.items.length + ' صنف' }), h('h2', { class: built ? '' : 'rise', text: s.name })]),
        h('span', { class: 'en', text: s.en })
      ]),
      h('div', { class: 'items' }, s.items.map((it) => card(it, ++n, s.code)))
    ]));
  });
  // الأصناف اللي انحذفت من الكاشير بتنشال من الطلب
  cart = cart.filter((l) => items[l.id] && items[l.id].ok);
  sync(); observe(); if (!built) armDrop(menu.querySelectorAll('.item'));   // التحديث اللحظي بيضل صامت
  built = true; current = null; onScroll();
  if (scrollKeep) scrollTo(0, scrollKeep);
}

function card(it, n, code) {
  const price = fmt(it.price);
  return h('article', { class: 'item' + (it.ok ? '' : ' off') }, [
    h('div', { class: 'top' }, [h('span', { class: 'idx', text: String(n).padStart(3, '0') }), it.ok ? null : h('span', { class: 'tag', text: it.label || 'نفد حاليًا' })]),
    icon(iconFor(code, it.ar), 'ic'),
    h('h3', { text: it.ar }),
    h('p', { class: 'sub', text: it.en }),
    h('div', { class: 'foot' }, [
      h('span', { class: 'price' }, [h('span', { class: built ? '' : 'decode', 'data-v': price, text: price }), h('small', { text: CUR }), it.was ? h('s', { class: 'was', text: fmt(it.was) }) : null]),
      h('span', { 'data-ctl': it.id }, [ctl(it)])
    ])
  ]);
}
function ctl(it) {
  if (!it.ok) return h('button', { type: 'button', class: 'add', disabled: true, text: it.label || 'نفد' });
  const q = qtyOf(it.id);
  if (!q) { const b = h('button', { type: 'button', class: 'add', 'data-add': it.id, 'aria-label': 'أضف ' + it.ar }); b.append(icon('plus')); return b; }
  const plus = h('button', { type: 'button', 'data-add': it.id, 'aria-label': 'زد ' + it.ar }), minus = h('button', { type: 'button', 'data-dec': it.id, 'aria-label': 'أنقص ' + it.ar });
  plus.append(icon('plus')); minus.append(icon('minus'));
  return h('span', { class: 'qty' }, [plus, h('output', { text: String(q) }), minus]);
}

// ---------- السلة ----------
const qtyOf = (id) => { const l = cart.find((x) => x.id === id); return l ? l.qty : 0; };
function add(id) {
  const it = items[id]; if (!it || !it.ok) return;
  if (!tableFromQR || !readScan()) { expire(); toast('امسح رمز QR على طاولتك لتطلب'); return; }
  touchScan();
  const l = cart.find((x) => x.id === id);
  if (l) l.qty = Math.min(50, l.qty + 1); else cart.push({ id, name: it.ar, price: it.price, qty: 1, note: '' });
  sync(); toast('أُضيف ' + it.ar);
}
function dec(id) { const l = cart.find((x) => x.id === id); if (!l) return; l.qty--; if (!l.qty) cart.splice(cart.indexOf(l), 1); sync(); }
function totals() { return cart.reduce((a, l) => ({ n: a.n + l.qty, t: a.t + l.qty * l.price }), { n: 0, t: 0 }); }
function sync() {
  const s = totals();
  $('cartN').textContent = s.n; $('cartT').textContent = fmt(s.t) + ' ' + CUR; $('navCount').textContent = s.n;
  $('cartbar').classList.toggle('on', s.n > 0);
  document.querySelectorAll('[data-ctl]').forEach((box) => { const it = items[box.dataset.ctl]; if (it) box.replaceChildren(ctl(it)); });
  if (document.body.classList.contains('open-order') && !sent) drawOrder();
}

// ---------- فاتورة الطلب ----------
let sent = null, lastFocus = null, errMsg = '';
function print(pr) {
  if (!pr) return; if (reduce) { pr.style.setProperty('--p', 1); return; }
  const t0 = performance.now();
  pr.style.setProperty('--p', 0);
  (function step(t) { const k = Math.min(1, (t - t0) / 900); pr.style.setProperty('--p', (1 - Math.pow(1 - k, 3)).toFixed(3)); if (k < 1) requestAnimationFrame(step); })(t0);
}
function openOrder() {
  lastFocus = document.activeElement; sent = null; errMsg = '';
  drawOrder(); document.body.classList.add('open-order'); document.body.style.overflow = 'hidden';
  print($('sheet').querySelector('.rc-printer'));
  setTimeout(() => { const c = $('sheet').querySelector('.close'); if (c) c.focus({ preventScroll: true }); }, 60);
}
function closeOrder() {
  document.body.classList.remove('open-order'); document.body.style.overflow = '';
  if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
}
function rcHead() { return h('div', { class: 'rc-head' }, [h('span', { class: 'logo' }, ['Daily Dose', h('small', { text: 'CAFE & MORE' })])]); }
const tableLabel = () => isTakeaway() ? 'سفري' : tableFromQR ? 'طاولة ' + tableFromQR : 'طلب عام';
const now = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Damascus' });

function drawOrder() {
  const sheet = $('sheet'), s = totals();
  const kids = [rcHead(),
    h('div', { class: 'rc-row', style: 'margin-top:10px' }, [h('span', { text: sent ? 'طلب #' + sent.no : 'طلب جديد' }), h('span', { dir: 'ltr', text: now() })]),
    h('div', { class: 'rc-row' }, [h('span', { text: tableLabel() }), h('span', { text: sent ? 'وصل للكاشير' : tableFromQR && !isTakeaway() ? 'يصلك إلى طاولتك' : 'استلمه من الكاشير' })]),
    h('div', { class: 'rc-sep' })];
  if (sent) {
    sent.items.forEach((i) => kids.push(h('div', { class: 'line' }, [
      h('div', { class: 'rc-row' }, [h('span', { text: i.qty + '× ' + i.name }), h('span', { text: fmt(i.price * i.qty) })]),
      i.note ? h('div', { style: 'opacity:.7', text: '— ' + i.note }) : null])));
  } else if (!cart.length) {
    kids.push(h('p', { style: 'text-align:center;opacity:.6;margin:6px 0', text: 'الطلب فاضي. اختر من المنيو.' }));
  } else {
    cart.forEach((l, i) => {
      const plus = h('button', { type: 'button', 'data-add': l.id, 'aria-label': 'زد ' + l.name }), minus = h('button', { type: 'button', 'data-dec': l.id, 'aria-label': 'أنقص ' + l.name });
      plus.append(icon('plus')); minus.append(icon('minus'));
      const note = h('input', { type: 'text', id: 'note-' + l.id, maxlength: '200', placeholder: 'ملاحظة: سكر زيادة، بلا ثلج…', value: l.note, 'aria-label': 'ملاحظة على ' + l.name });
      note.addEventListener('input', () => { l.note = note.value; });
      kids.push(h('div', { class: 'line' }, [
        h('div', { class: 'rc-row' }, [h('b', { text: l.name }), h('span', { text: fmt(l.qty * l.price) })]),
        h('div', { class: 'ctl' }, [h('span', { text: fmt(l.price) + ' × ' + l.qty }), h('span', { class: 'qty' }, [plus, h('output', { text: String(l.qty) }), minus])]),
        note]));
    });
  }
  kids.push(h('div', { class: 'rc-sep' }),
    h('div', { class: 'rc-row' }, [h('b', { text: 'المجموع' }), h('span', { text: CUR })]),
    h('div', { class: 'totalbox' }, [h('div', { class: 'rc-big', text: fmt(sent ? sent.total : s.t) }), sent ? h('span', { class: 'rc-stamp', text: 'تم الإرسال' }) : null]),
    h('div', { class: 'rc-sep' }));
  if (isTakeaway() && !sent && cart.length) {
    let c = {}; try { c = JSON.parse(localStorage.getItem(CONTACT_KEY) || '{}'); } catch { /* تجاهل */ }
    const name = h('input', { type: 'text', id: 'tw-name', maxlength: '40', autocomplete: 'name', placeholder: 'اسمك', value: c.name || '', 'aria-label': 'اسمك' });
    const phone = h('input', { type: 'tel', id: 'tw-phone', maxlength: '14', inputmode: 'numeric', autocomplete: 'tel', dir: 'ltr', placeholder: '09xxxxxxxx', value: c.phone || '', 'aria-label': 'رقم الجوال' });
    kids.push(h('div', { class: 'tw-contact' }, [h('b', { text: 'لاستلام طلبك' }), name, phone]));
  }
  if (errMsg) kids.push(h('p', { class: 'err', role: 'alert', text: errMsg }));
  if (sent) {
    kids.push(h('p', { style: 'text-align:center;margin:0', text: isTakeaway() ? 'طلبك عم يتحضّر. استلمه من الكاشير باسمك ورقم الطلب.' : tableFromQR ? 'طلبك عم يتحضّر، وبيوصلك على الطاولة.' : 'طلبك عم يتحضّر. استلمه من الكاشير برقم الطلب.' }),
      h('button', { type: 'button', class: 'rc-btn', id: 'doneBtn' }, [h('span', { text: 'تمام' }), h('span', { text: '✓' })]));
  } else {
    kids.push(h('button', { type: 'button', class: 'rc-btn', id: 'sendBtn', disabled: !cart.length }, [h('span', { text: 'أرسل الطلب للكاشير' }), h('span', { text: '↖' })]));
  }
  kids.push(h('div', { class: 'rc-barcode', 'aria-hidden': 'true' }), h('div', { class: 'rc-foot', text: 'شكرًا لزيارتك · Daily Dose' }));
  const focusId = document.activeElement && document.activeElement.id;
  sheet.replaceChildren(h('button', { type: 'button', class: 'close', 'data-close': '1', 'aria-label': 'إغلاق', text: '✕' }),
    h('div', { class: 'rc-printer' }, [h('div', { class: 'rc-slot' }, [h('article', { class: 'rc' }, kids)])]));
  if (focusId && $(focusId)) $(focusId).focus({ preventScroll: true });
}

async function sendOrder() {
  if (!cart.length) return;
  if (!readScan()) { errMsg = 'انتهت الجلسة. امسح رمز QR من جديد.'; expire(); drawOrder(); return; }
  let contact = null;
  if (isTakeaway()) {
    contact = { name: ($('tw-name')?.value || '').trim().replace(/\s+/g, ' '), phone: digits($('tw-phone')?.value) };
    if (contact.name.length < 2) { errMsg = 'اكتب اسمك.'; drawOrder(); $('tw-name')?.focus(); return; }
    if (!/^09\d{8}$/.test(contact.phone)) { errMsg = 'رقم الجوال لازم يبلّش بـ09 ويكون ١٠ أرقام.'; drawOrder(); $('tw-phone')?.focus(); return; }
    try { localStorage.setItem(CONTACT_KEY, JSON.stringify(contact)); } catch { /* تجاهل */ }
  }
  touchScan();
  const btn = $('sendBtn'); btn.disabled = true; btn.firstChild.textContent = 'عم نبعت الطلب…'; errMsg = '';
  try {
    // السعر بيتحسب بالسيرفر (place_order)، منبعت رقم الصنف والكمية والملاحظة بس
    const items = cart.map((l) => ({ item_id: Number(l.id), qty: l.qty, note: (l.note || '').trim() }));
    const { data: res, error } = contact
      ? await dbClient.rpc('place_takeaway', { p_items: items, p_name: contact.name, p_phone: contact.phone })
      : await dbClient.rpc('place_order', { p_table: tableFromQR, p_items: items });
    if (error) throw error;
    sent = { no: String(res.order_id), items: res.lines.map((l) => ({ qty: l.qty, name: l.item_name, price: l.unit_price - l.unit_discount, note: l.note })), total: Number(res.total) || 0 };
    cart = []; sync(); drawOrder(); print($('sheet').querySelector('.rc-printer'));
  } catch (e) {
    const m = (e && e.message) || '';
    errMsg = /[\u0600-\u06FF]/.test(m) ? m : 'ما قدرنا نبعت الطلب. تأكد من الإنترنت وجرّب مرة تانية، أو اطلب من الكاشير.';
    drawOrder();
  }
}

let tt;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), 1700); }

// ---------- الشريط المايل: إعلانات وفعاليات الكاشير (وإذا ما في، كلمات الكافيه) ----------
const TAPE_DEFAULT = ['Daily Dose', 'CAFE & MORE', 'أكثر من مجرد قهوة', 'GOOD COFFEE • GOOD MOOD', 'اجمع الأختام والقهوة علينا'];
function renderTape(words) {
  let loop = words.slice(); while (loop.length < 8) loop = loop.concat(words);
  $('tape').replaceChildren(...loop.concat(loop).map((t) => h('span', { text: t })));
  DDTape.speed($('tape'), tapeStyle.tape_speed);
}

// مظهر الشريط من الكاشير: السرعة واللون والإضاءة (إذا الجدول لسا ما انعمل منضل على الافتراضي)
let tapeStyle = DDTape.DEFAULT, styleSig = '';
async function loadTapeStyle() {
  const { data, error } = await dbClient.from('menu_style').select('tape_speed, tape_color, tape_bright, tape_glow').maybeSingle();
  if (error) return;
  const next = DDTape.clean(data), sig = JSON.stringify(next); if (sig === styleSig) return;
  styleSig = sig; tapeStyle = next;
  DDTape.apply($('tape').parentElement, $('tape'), tapeStyle);
}
let tapeSig = '';
async function loadTape() {
  const [{ data: promos, error: e1 }, { data: events, error: e2 }] = await Promise.all([
    dbClient.from('offers').select('title').order('id', { ascending: false }),
    dbClient.from('events').select('title, description').order('id', { ascending: false })
  ]);
  if (e1 || e2) throw (e1 || e2);
  const words = (promos || []).map((p) => p.title).concat((events || []).map((e) => e.title + (e.description ? ' · ' + e.description : ''))).filter(Boolean);
  const sig = JSON.stringify(words); if (sig === tapeSig) return; tapeSig = sig;   // بلا إعادة رسم إذا ما تغيّر شي
  renderTape(words.length ? words : TAPE_DEFAULT);
}

// ---------- بطاقة الأختام ----------
async function loadLoyalty() {
  const rc = $('loyRc');
  let c = null, code = null;
  try { code = localStorage.getItem(LOYALTY_STORE); } catch (e) { /* تخزين محجوب */ }
  if (code && /^[A-HJ-NP-Z2-9]{10}$/.test(code)) { try { const r = await dbClient.rpc('loyalty_card', { p_code: code }); c = r.data; } catch (e) { c = null; } }
  const needed = c ? c.needed : 8, have = c ? Math.min(c.stamps, c.needed) : 3, ready = c && c.stamps >= c.needed;
  const stamps = h('div', { class: 'rc-stamps' }); for (let i = 0; i < Math.min(needed, 15); i++) stamps.append(h('i', { class: i < have ? 'on' : '', text: i < have ? '☕' : '' }));
  rc.replaceChildren(rcHead(),
    h('div', { class: 'rc-row', style: 'margin-top:10px' }, [h('span', { text: 'بطاقة الأختام' }), h('span', { text: c ? c.name : 'مثال' })]),
    h('div', { class: 'rc-sep' }), stamps, h('div', { class: 'rc-sep' }),
    h('div', { class: 'rc-row' }, [h('b', { text: ready ? 'هديتك جاهزة' : 'باقيلك' }), h('b', { text: ready ? (c.reward || '') : (needed - have) + ' أختام' })]),
    h('div', { class: 'rc-barcode', 'aria-hidden': 'true' }));
  if (c) {
    $('loyBadge').textContent = have + '/' + needed; $('loyBadge').hidden = false; $('loyChip').classList.toggle('ready', !!ready);
    $('loyTitle').textContent = ready ? 'هديتك جاهزة يا ' + c.name + '!' : 'أهلًا ' + c.name;
    $('loyText').textContent = ready ? 'عندك ' + c.reward + '. افتح بطاقتك واعرضها للكاشير.' : 'معك ' + have + ' من ' + needed + ' أختام. باقيلك ' + (needed - c.stamps) + ' لـ' + c.reward + '.';
    $('loyBtn').textContent = 'افتح بطاقتي ↖';
  }
}

// ---------- الحركة ----------
let io, current = null;
function decode(el) {
  const v = el.dataset.v; let n = 0;
  const iv = setInterval(() => { n++; el.textContent = v.split('').map((c, i) => /\d/.test(c) && i >= n / 2 ? String(Math.floor(Math.random() * 10)) : c).join(''); if (n / 2 > v.length) { clearInterval(iv); el.textContent = v; } }, 45);
}
function observe() {
  if (!io) io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return; e.target.classList.add('in');
    if (e.target.classList.contains('decode') && !reduce) decode(e.target);
    if (e.target.id === 'loyPrinter') print(e.target);
    io.unobserve(e.target);
  }), { threshold: .25 });
  document.querySelectorAll('.rise:not(.in), .decode, #loyPrinter').forEach((el) => io.observe(el));
}
function moveBar(a) { const tabs = $('tabs'), r = a.getBoundingClientRect(), pr = tabs.getBoundingClientRect(); $('tabBar').style.width = r.width + 'px'; $('tabBar').style.transform = 'translateX(' + (r.left - pr.left + tabs.scrollLeft) + 'px)'; }
function onScroll() {
  $('nav').classList.toggle('scrolled', scrollY > 40);
  // الزر العائم بيظهر بس بعد ما الزرين اللي تحت العروض يطلعوا من الشاشة لفوق
  const away = $('svcTop').getBoundingClientRect().bottom > 70;
  $('svc').classList.toggle('away', away); if (away && !$('svcMenu').hidden) svcOpen(false);
  const secs = document.querySelectorAll('.cat'); if (!secs.length) return;
  const line = $('tabs').getBoundingClientRect().bottom + 40; let act = secs[0];   // القسم اللي تحت التبويبات
  secs.forEach((s) => { if (s.getBoundingClientRect().top <= line) act = s; });
  setActive(act);
}
function setActive(act) {
  if (act === current) return; current = act;
  const tabs = $('tabs');
  tabs.querySelectorAll('a').forEach((a) => {
    const on = 'cat-' + a.dataset.i === act.id; a.setAttribute('aria-current', String(on));
    if (!on) return;
    moveBar(a);
    if (tabs.scrollWidth <= tabs.clientWidth) return;
    const r = a.getBoundingClientRect(), t = tabs.getBoundingClientRect();
    tabs.scrollBy({ left: (r.left + r.width / 2) - (t.left + t.width / 2), behavior: reduce ? 'auto' : 'smooth' });
  });
}
$('tabs').addEventListener('click', (e) => {
  const a = e.target.closest('a[data-i]'); if (!a) return;
  e.preventDefault();
  const sec = $('cat-' + a.dataset.i); if (!sec) return;
  const bar = $('tabs').parentElement, under = (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight;
  scrollTo(0, Math.ceil(sec.getBoundingClientRect().top + scrollY - under));
  armDrop(sec.querySelectorAll('.item'));   // الضغط على قسم بيعيد الحركة
  onScroll();
});

// ---------- التفاعل ----------
document.addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.add) return add(t.dataset.add);
  if (t.dataset.dec) return dec(t.dataset.dec);
  if (t.dataset.close || t.id === 'doneBtn') return closeOrder();
  if (t.id === 'cartBtn' || t.id === 'navCart') return openOrder();
  if (t.id === 'sendBtn') return sendOrder();
});
$('sheetBg').addEventListener('click', closeOrder);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('open-order')) closeOrder(); });
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', () => { current = null; onScroll(); });
document.fonts && document.fonts.ready.then(() => { current = null; onScroll(); });

// ---------- نداء الخدمة من الطاولة ----------
function svcOpen(on) { $('svcMenu').hidden = !on; $('svcFab').setAttribute('aria-expanded', String(on)); }
async function callService(kind, btn) {
  if (!readScan()) { expire(); toast('امسح رمز QR على طاولتك من جديد'); return; }
  touchScan();
  btn.disabled = true;
  const { data, error } = await dbClient.rpc('call_service', { p_table: tableFromQR, p_kind: kind });
  btn.disabled = false; svcOpen(false);
  if (error) { toast(/[\u0600-\u06FF]/.test(error.message) ? error.message : 'ما قدرنا نبعت النداء. نادي النادل مباشرة.'); return; }
  if (data === 'sent') dbClient.functions.invoke('notify-waiters', { body: {} }).catch(() => {});   // إشعار موبايلات الكراسين
  toast(data === 'pending' ? 'نداءك واصل، جايين لعندك' : kind === 'charcoal' ? 'وصل: رح نغيّرلك الفحم' : kind === 'bill' ? 'وصل: رح نجيبلك الفاتورة' : 'وصل: جاي لعندك');
}
$('svcFab').addEventListener('click', () => svcOpen($('svcMenu').hidden));
['svcTop', 'svcMenu'].forEach((id) => $(id).addEventListener('click', (e) => { const b = e.target.closest('[data-call]'); if (b) callService(b.dataset.call, b); }));

// ---------- التشغيل ----------
// إذا المتصفح رجّع الصفحة من ذاكرته، منحمّلها من جديد (طاولة وأسعار حديثة)
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
// الجلسة خلصت والصفحة لسا مفتوحة: منرجع لعرض المنيو بلا طلب
function expire() { if (!tableFromQR) return; tableFromQR = null; cart = []; sync(); showWhere(); }
setInterval(() => { if (tableFromQR && !readScan()) expire(); }, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && tableFromQR && !readScan()) expire(); });
function showWhere() {
  $('svc').hidden = $('svcTop').hidden = !tableFromQR || isTakeaway();
  $('where').textContent = isTakeaway() ? '// سفري · استلم طلبك من الكاشير' : tableFromQR ? '// طاولة ' + tableFromQR + ' · يصلك الطلب لطاولتك' : '// امسح رمز QR على طاولتك لتطلب';
  $('infoTable').replaceChildren(...(isTakeaway() ? ['طلب سفري', h('br'), 'من الكاشير'] : tableFromQR ? ['طاولتك', h('br'), 'رقم ' + tableFromQR] : ['طلب من الطاولة', h('br'), 'امسح رمز QR']));
}
showWhere();
renderTape(TAPE_DEFAULT);
observe(); loadLoyalty(); sync();


(async function start() {
  try {
    const { data } = await dbClient.rpc('menu_context', { p_table: isTakeaway() ? 0 : tableFromQR || 0 });
    if (data && data.network_ok === false) {
      if (data.wifi_message) $('access-denied').querySelector('p').textContent = data.wifi_message;
      $('access-denied').classList.add('on'); return;
    }
    if (data && tableFromQR && !isTakeaway() && data.table_valid === false) { tableFromQR = null; showWhere(); }
  } catch (e) { /* إذا فشل الفحص بيضل المنيو مفتوح، والسيرفر بيرفض الطلب من برّا */ }
  const refresh = () => { loadMenu().catch(() => {}); loadTape().catch(() => {}); loadTapeStyle().catch(() => {}); };
  // أول تحميل. إذا فشل منكمّل التحديث لحتى يرجع النت
  try { await loadMenu(); }
  catch (e) { if ($('menuState')) $('menuState').textContent = 'ما قدرنا نحمّل المنيو. تأكد من الإنترنت وحدّث الصفحة.'; }
  loadTape().catch(() => {});
  loadTapeStyle().catch(() => {});
  document.fonts && document.fonts.ready.then(() => DDTape.speed($('tape'), tapeStyle.tape_speed));

  // 1) لحظي: أي تعديل من الكاشير (سعر، «نفد»، صنف جديد، عرض، فعالية، مظهر الشريط) بيوصل فورًا
  let live = null;
  function subscribeLive() {
    if (live) dbClient.removeChannel(live);
    live = dbClient.channel('menu-updates').on('broadcast', { event: 'changed' }, () => refresh()).subscribe();
  }
  subscribeLive();
  // 2) شبكة أمان: الجوال بيقطع الاتصال الحي لما الشاشة تنطفي. منحدّث كل 8 ثواني وعند الرجوع للصفحة (وبس إذا في تغيير بنعيد الرسم)
  setInterval(() => { if (!document.hidden) refresh(); }, 8000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { subscribeLive(); loadLoyalty(); } });
  addEventListener('online', subscribeLive);
})();
