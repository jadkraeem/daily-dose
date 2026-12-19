// =========================================================
// البيع وقت انقطاع النت: الطلبات والتحصيل والمصاريف
//   - نسخة محفوظة على الجهاز من المنيو والإعدادات
//   - طابور طلبات بيترفع لحاله لما يرجع النت
//   - كل طلب إله رقم فريد (ref) فالسيرفر ما بيسجّله مرتين
// =========================================================
import { sb } from './common.js?v=192';
import { roundedOff } from './price-round.js?v=192';

const QUEUE = 'ddpro-offline-queue';
const SEQ = 'ddpro-offline-seq';
const CACHE = 'ddpro-cache-';

export function remember(key, value) {
  try { localStorage.setItem(CACHE + key, JSON.stringify(value)); } catch { /* تجاهل */ }
}
export function recall(key) {
  try { return JSON.parse(localStorage.getItem(CACHE + key) || 'null'); } catch { return null; }
}

export const isNetworkError = (e) => !!e && (!navigator.onLine
  || /Failed to fetch|NetworkError|Load failed|fetch failed|AbortError|TimeoutError/i.test(`${e.name || ''} ${e.message || e}`));

/** يحدّ مدة انتظار السيرفر، حتى ما يعلق الكاشير إذا الواي فاي شغّال بلا إنترنت */
export function withTimeout(request, ms = 10000) {
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(() => resolve({ data: null, error: { message: 'TimeoutError' } }), ms); });
  return Promise.race([Promise.resolve(request).catch((error) => ({ data: null, error })), late]).finally(() => clearTimeout(timer));
}

// ---------- حالة الاتصال ----------
let down = false;
let needsUpdate = false;
let syncing = false;
const watchers = new Set();
const emit = () => watchers.forEach((fn) => fn());
export const isOffline = () => !navigator.onLine || down;
export const onOfflineChange = (fn) => { watchers.add(fn); fn(); };
export const syncState = () => ({ offline: isOffline(), syncing, needsUpdate, queue: queue() });
export function markDown(v) { if (down !== v) { down = v; emit(); } }

// ---------- الطابور ----------
export function queue() {
  try { const q = JSON.parse(localStorage.getItem(QUEUE) || '[]'); return Array.isArray(q) ? q : []; } catch { return []; }
}
function write(list) { localStorage.setItem(QUEUE, JSON.stringify(list)); emit(); }

/** يحفظ الطلب على الجهاز. يرمي خطأ إذا ما انحفظ، حتى ما ينطبع طلب ضايع */
export function enqueue(entry) {
  let no = 1;
  try { no = Number(localStorage.getItem(SEQ) || 0) + 1; } catch { /* تجاهل */ }
  const saved = { ...entry, no: `ب-${no}`, error: null };
  localStorage.setItem(SEQ, String(no));
  write([...queue(), saved]);
  return saved;
}

/** تحصيل بدون نت: بينحفظ ورا الطلب تبعه بالطابور، وبيرتفع بعده */
export function enqueuePay(entry) {
  const saved = { ...entry, kind: 'pay', error: null };
  write([...queue(), saved]);
  return saved;
}
export const pendingPays = () => queue().filter((e) => e.kind === 'pay');

/** مصروف بدون إنترنت: يُحفظ على الجهاز بمفتاحه الفريد، ويُرفع بوقته الحقيقي (dd_0043) */
export function enqueueExpense(entry) {
  const saved = { ...entry, kind: 'expense', error: null };
  write([...queue(), saved]);
  return saved;
}
export const pendingExpenses = () => queue().filter((e) => e.kind === 'expense');
/** الطلبات فقط (من دون التحصيل والمصاريف) */
export const isOrderEntry = (e) => !e.kind || e.kind === 'order';
export const isPaidLocally = (orderKey) => queue().some((e) => e.kind === 'pay' && (e.order_id === orderKey || e.order_ref === orderKey));

/** شيل عملية فشلت من الطابور (بعد ما الكاشير يقرر) */
export function dropEntry(ref) { write(queue().filter((e) => e.ref !== ref)); }

const sendPay = (e) => withTimeout(sb.rpc('pos_pay_offline', {
  p_ref: e.ref, p_order_id: e.order_id, p_order_ref: e.order_ref, p_method: e.method, p_received: e.received, p_paid_at: e.at,
}));

const sendExpense = (e) => withTimeout(sb.rpc('add_expense_offline', {
  p_key: e.ref, p_category: e.category, p_amount: e.amount, p_description: e.description, p_from_drawer: e.from_drawer, p_spent_at: e.at,
}));

export const sendOrder = (e, offlineAt = null) => withTimeout(sb.rpc('pos_send_order', {
  p_ref: e.ref, p_type: e.type, p_table: e.table, p_items: e.items, p_offline_at: offlineAt,
}));

/** خطأ مؤقت: الطلب بيضل ناطر وبينعاد لحاله */
const isTemporary = (e) => ['42501', 'PGRST301', 'PGRST302', 'PGRST303', '57014', '40001', '40P01', '53300'].includes(e.code)
  || /^PGRST00/.test(e.code || '') || /JWT|permission denied|Bad Gateway|Service Unavailable|Gateway Time/i.test(e.message || '');

let onSynced = () => {};
/** يرفع الطلبات الناطرة بالترتيب، واحد واحد */
export async function syncNow({ retryFailed = false } = {}) {
  if (syncing || !navigator.onLine) return;
  if (retryFailed) write(queue().map((e) => ({ ...e, error: null })));
  const waiting = queue().filter((e) => !e.error);
  if (!waiting.length) return;
  syncing = true; emit();
  const done = [];
  try {
    for (const entry of waiting) {
      const { data, error } = entry.kind === 'pay' ? await sendPay(entry)
        : entry.kind === 'expense' ? await sendExpense(entry) : await sendOrder(entry, entry.at);
      if (error && isNetworkError(error)) { down = true; break; }
      down = false;
      if (error?.code === 'PGRST202') { needsUpdate = true; break; }
      needsUpdate = false;
      if (error && isTemporary(error)) break;
      if (error) { write(queue().map((e) => (e.ref === entry.ref ? { ...e, error: error.message } : e))); continue; }
      // اسم الزبون ورقمه لطلب السفري المحفوظ دون إنترنت
      if (entry.customer && !entry.kind) await withTimeout(sb.rpc('pos_set_customer', { p_ref: entry.ref, p_name: entry.customer.name, p_phone: entry.customer.phone })).catch(() => {});
      write(queue().filter((e) => e.ref !== entry.ref));
      done.push({ entry, data });
    }
  } finally {
    syncing = false; emit();
    if (done.length) onSynced(done);
  }
}

async function ping() {
  if (!navigator.onLine) { emit(); return; }
  const { error } = await withTimeout(sb.from('settings').select('currency').maybeSingle(), 8000);
  markDown(!!error && isNetworkError(error));
  if (!down) syncNow();
}

/** يحفظ ملفات الصفحة على الجهاز حتى تفتح بدون نت */
function keepPageFiles() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.ready.then((reg) => {
    const urls = [location.href.split('#')[0], ...performance.getEntriesByType('resource').map((r) => r.name)]
      .filter((u) => u.startsWith(location.origin));
    reg.active?.postMessage({ type: 'keep', urls });
  }).catch(() => {});
}

export function startOffline(handlers = {}) {
  onSynced = handlers.onSynced || onSynced;
  addEventListener('online', () => { emit(); ping(); });
  addEventListener('offline', emit);
  addEventListener('storage', (e) => { if (e.key === QUEUE) emit(); });
  setInterval(ping, 15000);
  setTimeout(keepPageFiles, 4000);
  ping();
}

// ---------- حساب الإجمالي على الجهاز (نفس حساب السيرفر، والسيرفر بيعيد حسابه عند الرفع) ----------
/** اسم الصنف مع كلمة القسم، متل القاعدة (dd_0037): «وجبة زنجر» غير «صندويش زنجر» */
export function lineName(it, items, cats) {
  const cat = (cats || []).find((c) => c.id === it.category_id);
  const dup = () => items.some((x) => x.category_id !== it.category_id && x.name.trim() === it.name.trim());
  const label = String(cat?.order_label ?? (cat && dup() ? cat.name : '')).trim();
  return !label || `${it.name.trim()} `.startsWith(`${label} `) ? it.name : `${label} ${it.name.trim()}`;
}

export function quoteLocal({ items, offers, settings, cats, type }, lines) {
  const now = Date.now();
  const out = lines.map((l) => {
    const raw = items.find((i) => i.id === l.item_id);
    // سعر السفري (إن وُجد) لطلبات السفري، وإلا سعر الطاولة
    const it = type === 'takeaway' && raw.price_out != null ? { ...raw, price: raw.price_out } : raw;
    let off = 0;
    (offers || []).forEach((o) => {
      if (o.active === false || o.discount_type === 'none') return;
      if ((o.starts_at && Date.parse(o.starts_at) > now) || (o.ends_at && Date.parse(o.ends_at) <= now)) return;
      if (!(o.item_id === it.id || o.category_id === it.category_id || (o.item_ids || []).includes(it.id) || (o.item_id == null && o.category_id == null && o.item_ids == null))) return;
      if ((o.except_ids || []).includes(it.id)) return;
      const d = o.discount_type === 'percent' ? Math.round(it.price * o.discount_value / 100) : Math.round(o.discount_value);
      off = Math.max(off, Math.min(it.price, d));
    });
    off = roundedOff(it.price, off);   // السعر بعد الخصم مقرَّب للأعلى كما في الخادم
    const name = lineName(it, items, cats);
    if (l.price != null) return { item_name: name, qty: l.qty, note: l.note, unit_price: l.price, unit_discount: 0, line_total: l.price * l.qty };
    return { item_name: name, qty: l.qty, note: l.note, unit_price: it.price, unit_discount: off, line_total: (it.price - off) * l.qty };
  });
  return totalsOf(out, settings);
}

/** حساب السيرفر + الأسعار الخاصة اللي حطّها الكاشير (السيرفر بيطبّقها وقت الإرسال) */
export function repriceQuote(data, lines, settings) {
  if (!lines.some((l) => l.price != null)) return data;
  const out = (data.lines || []).map((x, i) => (lines[i]?.price != null
    ? { ...x, unit_price: lines[i].price, unit_discount: 0, line_total: lines[i].price * x.qty } : x));
  return totalsOf(out, { service_percent: data.service_percent ?? settings?.service_percent, tax_percent: data.tax_percent ?? settings?.tax_percent });
}

function totalsOf(out, settings) {
  const subtotal = out.reduce((a, l) => a + l.unit_price * l.qty, 0);
  const discount = out.reduce((a, l) => a + l.unit_discount * l.qty, 0);
  const net = subtotal - discount;
  const service = Math.round(net * Number(settings?.service_percent || 0) / 100);
  const tax = Math.round(net * Number(settings?.tax_percent || 0) / 100);
  return { lines: out, subtotal, discount, service, tax, total: net + service + tax };
}
