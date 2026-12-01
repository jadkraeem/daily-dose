// فترات القبض (نفس حساب السيرفر، والسيرفر هو المعتمد)
export const PERIODS = { monthly: 'شهري', weekly: 'أسبوعي', daily: 'يومي' };
export const SALARY_LABEL = { monthly: 'الراتب الشهري', weekly: 'الأجر الأسبوعي', daily: 'الأجر اليومي' };
export const NOW_LABEL = { monthly: 'هالشهر', weekly: 'هالأسبوع', daily: 'اليوم' };
export const WEEKDAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];   // pay_day من ١ إلى ٧
export const periodOf = (e) => e.pay_period || 'monthly';

const iso = (d) => d.toISOString().slice(0, 10);
const utc = (ymd) => new Date(`${ymd}T12:00:00Z`);
const shift = (ymd, n) => { const d = utc(ymd); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
/** ترتيب اليوم بالأسبوع: السبت ٠ */
const weekIndex = (ymd) => (utc(ymd).getUTCDay() + 1) % 7;

export function periodStart(period, ymd) {
  if (period === 'daily') return ymd;
  if (period === 'weekly') return shift(ymd, -weekIndex(ymd));
  return `${ymd.slice(0, 7)}-01`;
}

/** موعد القبض للفترة اللي فيها هالتاريخ */
export function dueDate(e, ymd) {
  const p = periodOf(e);
  if (p === 'daily') return ymd;
  if (p === 'weekly') return shift(periodStart('weekly', ymd), Math.min(Math.max(e.pay_day, 1), 7) - 1);
  const [y, m] = ymd.split('-').map(Number);
  return `${ymd.slice(0, 7)}-${String(Math.min(e.pay_day, new Date(y, m, 0).getDate())).padStart(2, '0')}`;
}

/** حساب فترة موظف: المستحق = الأجر + المكافآت − الخصومات، والباقي = المستحق − (السلف + المدفوع) */
export function periodAccount(e, payments, ymd) {
  const p = periodOf(e);
  const start = periodStart(p, ymd);
  const mine = payments.filter((x) => x.employee_id === e.id && !x.voided_at && periodStart(p, x.period_start || `${x.month}-01`) === start);
  const sum = (k) => mine.filter((x) => x.kind === k).reduce((a, x) => a + Number(x.amount), 0);
  const [salary, advance, bonus, deduction] = ['salary', 'advance', 'bonus', 'deduction'].map(sum);
  const due = Number(e.salary) + bonus - deduction;
  return { salary, advance, bonus, deduction, due, paid: salary + advance, left: due - salary - advance };
}
