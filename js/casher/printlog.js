// تسجيل كل ورقة بتنبعت للطابعة. التسجيل ما بيوقّف الطباعة أبداً:
// بينحفظ على الجهاز أولاً، وبيرتفع لحاله (وإذا النت مقطوع بيرتفع لما يرجع)
import { sb } from '../common.js?v=189';
import { withTimeout, isNetworkError, onOfflineChange } from '../offline.js?v=189';

const KEY = 'ddpro-print-log';
const MAX = 300;
let user = null;
let sending = false;
let started = false;

const read = () => { try { const q = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(q) ? q : []; } catch { return []; } };
const write = (q) => { try { localStorage.setItem(KEY, JSON.stringify(q.slice(-MAX))); } catch { /* تجاهل */ } };

const ORDER_FIELDS = ['id', 'order_type', 'table_number', 'customer_name', 'customer_phone', 'created_at', 'subtotal', 'discount', 'service', 'tax', 'total', 'pay_discount', 'pay_discount_pct', 'payment_method', 'amount_received', 'change_due'];
const LINE_FIELDS = ['item_id', 'item_name', 'qty', 'note', 'unit_price', 'unit_discount', 'line_total'];
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
const slim = (kind, doc) => (kind === 'shift' ? { ...doc } : { ...pick(doc, ORDER_FIELDS), order_items: (doc.order_items || []).map((l) => pick(l, LINE_FIELDS)) });

/** kind: invoice | kitchen | shift */
export function logPrint(kind, doc, { offline = false, copyOf = null } = {}) {
  try {
    const local = typeof doc.id !== 'number';
    const snap = copyOf ? { ...slim(kind, doc), copy_of: copyOf } : slim(kind, doc);
    write([...read(), { ref: crypto.randomUUID(), by: user, kind, id: local ? null : doc.id, doc: snap, offline: offline || local, at: new Date().toISOString() }]);
  } catch { return; }
  return flush();
}

async function flush() {
  if (sending || !user) return;
  sending = true;
  try {
    // كل حساب بيرفع طبعاته هو، حتى ما تنكتب باسم غيره
    for (const e of read().filter((x) => x.by === user)) {
      const { error } = await withTimeout(sb.rpc('log_print', { p_ref: e.ref, p_kind: e.kind, p_ref_id: e.id, p_snapshot: e.doc, p_offline: e.offline, p_at: e.at }));
      if (!error) { write(read().filter((x) => x.ref !== e.ref)); continue; }
      // بلا نت أو القاعدة لسا بلا ملف التحديث أو الجلسة خلصت: بتضل ناطرة
      if (isNetworkError(error) || ['PGRST202', '42501', 'PGRST301', 'PGRST302', 'PGRST303'].includes(error.code) || /JWT|Bad Gateway|Service Unavailable|Gateway Time/i.test(error.message || '')) break;
      const tries = (e.tries || 0) + 1;   // خطأ بالبيانات نفسها: منجرّب كم مرة وبعدين منتركها
      write(read().flatMap((x) => (x.ref !== e.ref ? [x] : tries < 10 ? [{ ...x, tries }] : [])));
    }
  } finally { sending = false; }
}

export function startPrintLog(userId) {
  user = userId;
  if (!started) {
    started = true;
    window.addEventListener('online', flush);
    setInterval(() => { if (read().length) flush(); }, 30000);
    onOfflineChange(() => flush());
  }
  flush();
}
export { flush as flushPrintLog };
