// أجوبة فورية للمساعد: محسوبة مباشرة من بيانات المحل (دقيقة، وبتشتغل حتى لو خدمة الذكاء الاصطناعي وقفت)
import { sb, money, fmtNum, todayYMD, dayStart, addDays, minutesSince } from './common.js?v=160';
import { fmtQty, levelOf } from './casher/ingredients.js?v=160';

const STATUS = { new: 'جديد', preparing: 'قيد التحضير', ready: 'جاهز' };
const place = (o) => (o.order_type === 'takeaway' ? 'سفري' : `طاولة ${o.table_number}`);
const must = (r) => { if (r.error) throw new Error('ما قدرت أقرأ البيانات. تأكد من الإنترنت.'); return r.data; };

async function ordersSince(days) {
  return must(await sb.from('orders').select('id, status, total, paid_at, payment_method, order_type, table_number, created_at, order_items(item_name, qty)')
    .gte('created_at', dayStart(addDays(todayYMD(), -days)).toISOString()).order('created_at', { ascending: false }).limit(1000));
}
const countItems = (orders) => {
  const m = new Map();
  orders.filter((o) => o.status !== 'cancelled').forEach((o) => (o.order_items || []).forEach((l) => m.set(l.item_name, (m.get(l.item_name) || 0) + l.qty)));
  return [...m].sort((a, b) => b[1] - a[1]);
};

async function today() {
  const o = (await ordersSince(0)).filter((x) => x.status !== 'cancelled');
  if (!o.length) return 'ما في طلبات اليوم لسا.';
  const paid = o.filter((x) => x.paid_at);
  const sum = (l) => l.reduce((n, x) => n + Number(x.total), 0);
  const open = o.filter((x) => !x.paid_at);
  const top = countItems(o).slice(0, 3);
  return [`📊 ملخص اليوم`,
    `• الطلبات: ${fmtNum(o.length)}`,
    `• المحصّل: ${money(sum(paid))} (كاش ${money(sum(paid.filter((x) => x.payment_method === 'cash')))} · بطاقة ${money(sum(paid.filter((x) => x.payment_method === 'card')))})`,
    open.length ? `• غير محصّل: ${money(sum(open))} (${open.length} طلب)` : '• كل الطلبات محصّلة ✓',
    top.length ? `• الأكثر مبيعاً: ${top.map(([n, q]) => `${n} (${q})`).join('، ')}` : ''].filter(Boolean).join('\n');
}

async function top() {
  const list = countItems(await ordersSince(0)).slice(0, 8);
  return list.length ? `🔥 الأكثر مبيعاً اليوم\n${list.map(([n, q], i) => `${i + 1}. ${n} — ${q}`).join('\n')}` : 'ما انباع شي اليوم لسا.';
}

async function late(ctx) {
  const limit = ctx.lateMinutes || 15;
  const o = must(await sb.from('orders').select('id, status, order_type, table_number, created_at').in('status', ['new', 'preparing']).order('created_at'));
  const slow = o.filter((x) => minutesSince(x.created_at) >= limit);
  if (!slow.length) return `✓ ما في طلبات متأخرة (أكتر من ${limit} دقيقة). المفتوحة هلق: ${o.length}`;
  return `⏱️ طلبات متأخرة (${slow.length})\n${slow.map((x) => `• #${x.id} ${place(x)} — ${Math.floor(minutesSince(x.created_at))} دقيقة (${STATUS[x.status]})`).join('\n')}`;
}

async function stock() {
  const [it, ing] = await Promise.all([
    sb.from('menu_items').select('name, stock_qty, low_stock_threshold').eq('track_stock', true), sb.rpc('ingredients_stock')]);
  const items = must(it);
  const mats = must(ing).filter((x) => Number(x.low_threshold) > 0);   // المواد الخام اللي إلها حد تنبيه
  if (!items.length && !mats.length) return 'ما في شي متتبَّع بالمخزون. حط «نبّهني عند» للمواد من «التكلفة والمقادير»، أو ضيف أصناف من «المخزون والكميات».';
  const low = [
    ...mats.filter((x) => levelOf(x) !== 'ok').map((x) => `• ${x.name}: ${levelOf(x) === 'out' ? 'خلصت' : `باقي ${fmtQty(x.stock_qty, x.unit)}`}`),
    ...items.filter((x) => x.stock_qty <= x.low_stock_threshold).map((x) => `• ${x.name}: ${x.stock_qty <= 0 ? 'نفد' : `باقي ${x.stock_qty}`}`),
  ];
  if (low.length) return [`📦 بدها توريد (${low.length})`, ...low].join('\n');
  return `✓ ما في نقص: ${[mats.length && `${mats.length} مادة خام`, items.length && `${items.length} صنف`].filter(Boolean).join(' و')} تحت المراقبة، وكلها بكميات جيدة.`;
}

async function offerIdea() {
  const [orders, items, cats] = await Promise.all([ordersSince(13),
    sb.from('menu_items').select('name, price, category_id, sold_out'), sb.from('categories').select('id, name')]);
  const sold = new Map(countItems(orders));
  if (sold.size < 3) return '💡 لسا ما في مبيعات كافية لاقتراح مبني على أرقامك. جرّب بعد كم يوم.';
  const menu = must(items).filter((x) => !x.sold_out);
  const names = new Map(must(cats).map((c) => [c.id, c.name]));
  const byCat = new Map();
  menu.forEach((m) => byCat.set(m.category_id, (byCat.get(m.category_id) || 0) + (sold.get(m.name) || 0)));
  const [weakId] = [...byCat].sort((a, b) => a[1] - b[1])[0];
  const best = [...sold][0] || countItems(orders)[0];
  const quiet = menu.filter((m) => m.category_id === weakId).sort((a, b) => (sold.get(a.name) || 0) - (sold.get(b.name) || 0))[0];
  return `💡 اقتراح (من مبيعات آخر ١٤ يوم)\n• أضعف قسم: ${names.get(weakId)}\n• جرّب خصم ١٥٪ على «${quiet.name}» (${money(quiet.price)})\n• أو عرض مع الأكثر مبيعاً «${best[0]}»: الاتنين سوا بسعر أقل\nالخصم بينعمل من «إدارة العروض» (لصاحب المحل).`;
}

async function salaries() {
  const list = must(await sb.rpc('pay_list'));
  if (!list.length) return 'ما في موظفين مضافين بعد.';
  const when = { daily: 'اليوم', weekly: 'هالأسبوع', monthly: 'هالشهر' };
  const rows = list.filter((x) => x.left > 0);
  return rows.length ? `👥 الأجور الباقية\n${rows.map((x) => `• ${x.name}: ${money(x.left)} — ${when[x.pay_period]}`).join('\n')}` : '✓ كل الأجور مدفوعة.';
}

export function quickActions(role) {
  const till = role === 'manager' || role === 'cashier';
  return [
    ...(till ? [{ label: '📊 ملخص اليوم', run: today }, { label: '🔥 الأكثر مبيعاً', run: top }] : []),
    { label: '⏱️ الطلبات المتأخرة', run: late },
    ...(till ? [{ label: '📦 الناقص بالمخزون', run: stock }, { label: '💡 اقتراح عرض', run: offerIdea }] : []),
    ...(role === 'manager' ? [{ label: '👥 الرواتب المستحقة', run: salaries }] : []),
  ];
}
