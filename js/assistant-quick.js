// أجوبة فورية للمساعد: محسوبة مباشرة من بيانات المحل (دقيقة، وبتشتغل حتى لو خدمة الذكاء الاصطناعي وقفت)
import { sb, money, fmtNum, todayYMD, dayStart, addDays, minutesSince } from './common.js';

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
  const i = must(await sb.from('menu_items').select('name, stock_qty, low_stock_threshold').eq('track_stock', true));
  if (!i.length) return 'ما في أصناف متتبَّعة بالمخزون. ضيفها من «المخزون والكميات».';
  const low = i.filter((x) => x.stock_qty <= x.low_stock_threshold).sort((a, b) => a.stock_qty - b.stock_qty);
  return low.length ? `📦 بدها توريد\n${low.map((x) => `• ${x.name}: ${x.stock_qty <= 0 ? 'نفد' : `باقي ${x.stock_qty}`}`).join('\n')}` : `✓ كل الأصناف المتتبَّعة (${i.length}) بكميات جيدة.`;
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
  const [emp, pays] = await Promise.all([sb.from('employees').select('id, name, salary, pay_day').eq('active', true),
    sb.from('salary_payments').select('employee_id, amount, kind, voided_at').eq('month', todayYMD().slice(0, 7))]);
  const list = must(emp);
  if (!list.length) return 'ما في موظفين مضافين بعد.';
  const p = must(pays).filter((x) => !x.voided_at);
  const day = Number(todayYMD().slice(8));
  const rows = list.map((e) => {
    const sum = (k) => p.filter((x) => x.employee_id === e.id && x.kind === k).reduce((n, x) => n + Number(x.amount), 0);
    return { e, left: Number(e.salary) + sum('bonus') - sum('deduction') - sum('salary') - sum('advance') };
  }).filter((x) => x.left > 0);
  return rows.length ? `👥 رواتب هالشهر الباقية\n${rows.map((x) => `• ${x.e.name}: ${money(x.left)} — يوم ${x.e.pay_day}${x.e.pay_day < day ? ' (متأخر)' : x.e.pay_day === day ? ' (اليوم)' : ''}`).join('\n')}` : '✓ كل الرواتب مدفوعة هالشهر.';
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
