// =========================================================
// Daily Dose — حجز طاولة من المنيو (dd_0052)
// يظهر زر «احجز طاولة» فقط إذا فعّل المحل الحجز. يختار الزبون اليوم والوقت وعدد الأشخاص،
// والخادم يتحقق من الدوام والسعة (عدد الطاولات) ويمنع التكرار.
// =========================================================
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DB_SCHEMA } from './config.js?v=190';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { db: { schema: DB_SCHEMA }, auth: { persistSession: false, autoRefreshToken: false } });
const TZ = 'Asia/Damascus';
const STORE = 'dd-reserve-me';
const ymd = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
const hm = (d) => new Intl.DateTimeFormat('ar-SY-u-nu-latn', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(d);
const dayName = (s, i) => (i === 0 ? 'اليوم' : i === 1 ? 'غداً' : new Intl.DateTimeFormat('ar-SY-u-nu-latn', { timeZone: TZ, weekday: 'short', day: 'numeric' }).format(new Date(`${s}T12:00:00`)));

function el(tag, attrs = {}, kids = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of [].concat(kids)) if (c) n.append(c);
  return n;
}

// ملاحظة تثبيت الحجز على رقم المحل
function confirmNote(phone, call) {
  return el('div', { class: 'rsv-note' }, [
    el('p', {}, ['لتثبيت الحجز يرجى التواصل على الرقم ', el('a', { href: `tel:${phone}`, dir: 'ltr', text: phone })]),
    call ? el('a', { class: 'btn btn-line rsv-call', href: `tel:${phone}`, text: 'اتصل الآن لتثبيت الحجز' }) : null,
  ]);
}

let st = { day: null, data: null, sel: null, party: 2, err: '', busy: false, done: null };
let root = null;

async function loadDay(day) {
  st.day = day; st.sel = null; st.data = null; st.err = '';
  paint();
  const { data, error } = await db.rpc('public_table_day', { p_day: day });
  if (error) st.err = error.message; else st.data = data;
  paint();
}

function slots() {
  const d = st.data;
  if (!d?.enabled || !d.from) return [];
  const out = [];
  const step = 30 * 60000, dur = d.minutes * 60000;
  const now = Date.parse(d.now) + 15 * 60000;
  for (let t = Date.parse(d.from); t + dur <= Date.parse(d.to); t += step) {
    const busy = d.taken.filter((x) => Date.parse(x.from) < t + dur && Date.parse(x.to) > t).length >= d.capacity;
    out.push({ t, past: t < now, busy });
  }
  return out;
}

function paint() {
  if (!root) return;
  const me = (() => { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; } })();
  const body = root.querySelector('.rsv-body');
  body.replaceChildren();
  if (st.done) {
    body.append(el('div', { class: 'rsv-done' }, [
      el('h3', { text: 'سُجّل حجزك مبدئياً' }),
      el('p', { text: `${dayName(ymd(new Date(st.done.starts_at)), -1)} · ${hm(new Date(st.done.starts_at))} · ${st.done.party} أشخاص` }),
      st.data?.phone ? confirmNote(st.data.phone, true) : el('p', { class: 'rsv-muted', text: 'سيتواصل معك المحل لتثبيت الحجز. نراك قريباً.' }),
      el('button', { type: 'button', class: 'btn btn-gold', text: 'تم', onclick: close }),
    ]));
    return;
  }
  const today = ymd(new Date());
  const days = Array.from({ length: 8 }, (_, i) => { const d = new Date(`${today}T12:00:00`); d.setDate(d.getDate() + i); return ymd(d); });
  body.append(el('p', { class: 'rsv-label', text: 'اختر اليوم' }),
    el('div', { class: 'rsv-days' }, days.map((d, i) => el('button', { type: 'button', class: `rsv-chip${d === st.day ? ' on' : ''}`, text: dayName(d, i), onclick: () => loadDay(d) }))));
  if (st.err) { body.append(el('p', { class: 'rsv-err', role: 'alert', text: st.err })); return; }
  if (!st.data) { body.append(el('p', { class: 'rsv-muted', text: 'جارٍ تحميل الأوقات…' })); return; }
  if (!st.data.enabled) { body.append(el('p', { class: 'rsv-muted', text: 'الحجز غير متاح حالياً.' })); return; }
  const list = slots();
  const free = list.filter((s) => !s.past && !s.busy);
  body.append(el('p', { class: 'rsv-label', text: 'اختر الوقت' }),
    free.length ? el('div', { class: 'rsv-slots' }, list.filter((s) => !s.past).map((s) => el('button', {
      type: 'button', class: `rsv-slot${st.sel === s.t ? ' on' : ''}`, disabled: s.busy, 'aria-pressed': st.sel === s.t ? 'true' : 'false',
      text: hm(new Date(s.t)) + (s.busy ? ' · محجوز' : ''), onclick: () => { st.sel = s.t; paint(); },
    }))) : el('p', { class: 'rsv-muted', text: 'لا توجد أوقات متاحة في هذا اليوم. جرّب يوماً آخر.' }));
  if (st.data.phone) body.append(confirmNote(st.data.phone));
  if (!st.sel) return;
  const name = el('input', { class: 'rsv-input', id: 'rsv-name', maxlength: '60', autocomplete: 'name', value: me.name || '' });
  const phone = el('input', { class: 'rsv-input', id: 'rsv-phone', type: 'tel', dir: 'ltr', inputmode: 'numeric', maxlength: '10', placeholder: '09xxxxxxxx', autocomplete: 'tel', value: me.phone || '' });
  const count = el('b', { class: 'rsv-n', text: String(st.party) });
  const step = (k) => { st.party = Math.min(30, Math.max(1, st.party + k)); count.textContent = String(st.party); };
  const err = el('p', { class: 'rsv-err', role: 'alert' });
  const send = el('button', { type: 'button', class: 'btn btn-gold rsv-send', text: 'تأكيد الحجز' });
  send.addEventListener('click', async () => {
    if (st.busy) return;
    st.busy = true; send.disabled = true; err.textContent = '';
    const { data, error } = await db.rpc('public_table_reserve', { p_name: name.value.trim(), p_phone: phone.value.trim(), p_party: st.party, p_at: new Date(st.sel).toISOString() });
    st.busy = false; send.disabled = false;
    if (error) { err.textContent = error.message; return; }
    try { localStorage.setItem(STORE, JSON.stringify({ name: name.value.trim(), phone: phone.value.trim() })); } catch { /* تجاهل */ }
    st.done = data; paint();
  });
  body.append(
    el('div', { class: 'rsv-party' }, [el('span', { text: 'عدد الأشخاص' }), el('div', { class: 'rsv-step' }, [
      el('button', { type: 'button', 'aria-label': 'أقل', text: '−', onclick: () => step(-1) }), count,
      el('button', { type: 'button', 'aria-label': 'أكثر', text: '+', onclick: () => step(1) })])]),
    el('label', { for: 'rsv-name', class: 'rsv-label', text: 'الاسم' }), name,
    el('label', { for: 'rsv-phone', class: 'rsv-label', text: 'رقم الجوال' }), phone,
    err, send);
}

function close() {
  root?.remove(); root = null;
  document.documentElement.classList.remove('rsv-open');
}

function open() {
  if (root) return;
  st = { day: null, data: null, sel: null, party: st.party || 2, err: '', busy: false, done: null };
  root = el('div', { class: 'rsv-bg', onclick: (e) => { if (e.target === root) close(); } }, [
    el('div', { class: 'rsv', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'حجز طاولة' }, [
      el('div', { class: 'rsv-head' }, [el('h2', { text: 'احجز طاولة' }), el('button', { type: 'button', class: 'rsv-x', 'aria-label': 'إغلاق', text: '✕', onclick: close })]),
      el('div', { class: 'rsv-body' }),
    ]),
  ]);
  document.body.append(root);
  document.documentElement.classList.add('rsv-open');
  addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { close(); removeEventListener('keydown', esc); } });
  loadDay(ymd(new Date()));
}

// يظهر الزر فقط إذا كان الحجز مفعّلاً
(async () => {
  const { data } = await db.rpc('public_table_day', { p_day: ymd(new Date()) });
  if (!data?.enabled) return;
  const row = document.querySelector('.hero .row');
  if (!row) return;
  row.append(el('button', { type: 'button', class: 'btn btn-line', id: 'rsvBtn', text: 'احجز طاولة', onclick: open }));
})();
