// تقريب الأسعار للأعلى بخطوة المحل (5 أو 10) — نفس حساب الخادم (dd_0048 + dd_0049).
// الخادم هو المعتمد؛ هذا للمعاينة على الشاشة ولحساب الطلب دون إنترنت.
const KEY = 'dd-round-step';
let STEP = Number(localStorage.getItem(KEY)) === 10 ? 10 : 5;

export const roundStep = () => STEP;
export function setRoundStep(s) {
  STEP = Number(s) === 10 ? 10 : 5;
  try { localStorage.setItem(KEY, String(STEP)); } catch { /* التخزين محجوب */ }
}
/** يقرّب للأعلى لأقرب خطوة */
export const roundUp = (v, s = STEP) => Math.ceil(Number((v / s).toFixed(6))) * s;
/** يصحّح الخصم حتى يصير السعر بعده مقرَّباً للأعلى (ولا يتجاوز السعر قبل الخصم) */
export const roundedOff = (price, off) => (off > 0 ? price - Math.min(price, roundUp(price - off)) : 0);
/** يقرأ الخطوة الحالية من الخادم (متاحة للجميع) */
export async function loadRoundStep(client) {
  try { const { data, error } = await client.rpc('price_round_step'); if (!error && data) setRoundStep(data); } catch { /* دون إنترنت: آخر خطوة محفوظة */ }
}
