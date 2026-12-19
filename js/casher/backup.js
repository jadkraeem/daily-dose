// النسخ الاحتياطي: نسخة هلق، أو تلقائية يومي/أسبوعي على هالجهاز، والملف بينحفظ باللابتوب وبينبعت عالواتس
import { sb, html, setHTML, $, toast, errMsg, withBusy, fmtDateTime, waLinkNumber } from '../common.js?v=192';
import { isOffline } from '../offline.js?v=192';
import { mountRestore } from './restore.js?v=192';

const PLAN_KEY = 'ddpro-backup-plan';
const LOG_KEY = 'ddpro-backup-log';
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

const readJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
export const getPlan = () => ({ mode: 'off', time: '23:30', day: 5, phone: '', ...readJSON(PLAN_KEY, {}) });
const setPlan = (p) => localStorage.setItem(PLAN_KEY, JSON.stringify(p));
const getLog = () => readJSON(LOG_KEY, []);
function addLog(entry) { localStorage.setItem(LOG_KEY, JSON.stringify([entry, ...getLog()].slice(0, 15))); }

// ---------- مجلد الحفظ (إذا المتصفح بيدعم، وإلا مجلد التنزيلات) ----------
const canPickFolder = 'showDirectoryPicker' in window;
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('ddpro-backup', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function kv(key, value) {
  const db = await idb();
  return new Promise((res, rej) => {
    const tx = db.transaction('kv', value === undefined ? 'readonly' : 'readwrite');
    const st = tx.objectStore('kv');
    const r = value === undefined ? st.get(key) : value === null ? st.delete(key) : st.put(value, key);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function folder(ask) {
  if (!canPickFolder) return null;
  const h = await kv('dir').catch(() => null);
  if (!h) return null;
  let p = await h.queryPermission({ mode: 'readwrite' });
  if (p === 'prompt' && ask) p = await h.requestPermission({ mode: 'readwrite' });
  return p === 'granted' ? h : null;
}

// ---------- عمل النسخة ----------
const stamp = (d = new Date()) => {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`;
};

async function build() {
  const { data, error } = await sb.rpc('backup_export');
  if (error) throw error;
  const name = `dailydose-backup-${stamp()}.json`;
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  const t = data.tables || {};
  return { file, name, summary: { orders: t.orders?.length ?? 0, items: t.menu_items?.length ?? 0, expenses: t.expenses?.length ?? 0 } };
}

function download(file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** بيعمل نسخة وبيحفظها: بالمجلد المختار إذا مسموح، وإلا بالتنزيلات. بيرجّع الملف */
export async function runBackup(kind = 'manual') {
  const { file, name, summary } = await build();
  let where = 'التنزيلات';
  const dir = await folder(kind === 'manual');
  if (dir) {
    const fh = await dir.getFileHandle(name, { create: true });
    const w = await fh.createWritable(); await w.write(file); await w.close();
    where = dir.name;
  } else download(file);
  addLog({ at: new Date().toISOString(), name, size: file.size, kind, where, ...summary });
  sb.rpc('backup_done', { p_kind: kind, p_size: file.size }).then(() => {}, () => {});
  return { file, where };
}

/** إرسال النسخة عالواتس: مشاركة الملف مباشرة إذا الجهاز بيدعم، وإلا منحفظه ومنفتح واتساب برسالة */
export async function shareBackup(file, phone) {
  const text = `نسخة احتياطية — Daily Dose · ${fmtDateTime(new Date().toISOString())}`;
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: file.name, text }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  const num = waLinkNumber(phone);
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(`${text}\nالملف: ${file.name} (بمجلد التنزيلات، ارفقه بالرسالة 📎)`)}`, '_blank', 'noopener');
  return 'link';
}

// ---------- المواعيد ----------
/** آخر موعد كان لازم تنعمل فيه نسخة (أو null) */
function lastSlot(plan, now = new Date()) {
  if (plan.mode === 'off') return null;
  const [h, m] = String(plan.time || '23:30').split(':').map(Number);
  const slot = new Date(now); slot.setHours(h || 0, m || 0, 0, 0);
  if (plan.mode === 'daily') { if (slot > now) slot.setDate(slot.getDate() - 1); return slot; }
  const back = (slot.getDay() - Number(plan.day) + 7) % 7;
  slot.setDate(slot.getDate() - back);
  if (slot > now) slot.setDate(slot.getDate() - 7);
  return slot;
}
function nextSlot(plan) {
  const last = lastSlot(plan);
  if (!last) return null;
  const n = new Date(last); n.setDate(n.getDate() + (plan.mode === 'daily' ? 1 : 7));
  return n;
}
const lastAuto = () => getLog().find((x) => x.kind === 'auto');

let timer = null;
let busy = false;
/** بيشتغل وقت الكاشير مفتوح: إذا فات موعد نسخة (حتى لو اللابتوب كان مطفي) بيعملها */
export function startBackupScheduler() {
  const tick = async () => {
    const plan = getPlan();
    const slot = lastSlot(plan);
    if (!slot || busy || isOffline()) return;
    if (plan.since && slot < new Date(plan.since)) return;   // الموعد كان قبل ما ينضبط الجدول
    const done = lastAuto();
    if (done && new Date(done.at) >= slot) return;
    if (Date.now() - slot.getTime() > 8 * 86400e3 && done) return;
    busy = true;
    try {
      const r = await runBackup('auto');
      toast(`💾 انعملت النسخة الاحتياطية التلقائية (${r.where})`, 'success', 6000);
    } catch (e) { console.warn('backup', e); } finally { busy = false; }
  };
  clearInterval(timer);
  timer = setInterval(tick, 60e3);
  setTimeout(tick, 15e3);
}

// ---------- التبويب ----------
export function mount(root, ctx) {
  // الاسترجاع لصاحب المحل فقط، في مكان مستقل حتى لا يُعاد رسمه مع النسخ
  setHTML(root, html`<div data-bk></div><div data-rs></div>`);
  const el = $('[data-bk]', root);
  if (ctx.isManager) mountRestore($('[data-rs]', root)).catch(() => {});
  async function render() {
    const plan = getPlan();
    const log = getLog();
    const dir = canPickFolder ? await kv('dir').catch(() => null) : null;
    const next = nextSlot(plan);
    setHTML(el, html`
      <div class="page-head"><h2>النسخ الاحتياطي</h2></div>
      <div class="grid-2">
        <section class="card">
          <h3 style="margin-bottom:6px">💾 نسخة هلق</h3>
          <p class="muted" style="margin-bottom:12px">ملف فيه كل شي: المنيو، الطلبات، الورديات، المصاريف، الموظفين، الولاء والمخزون.</p>
          <div class="row" style="gap:8px">
            <button class="btn btn-gold" data-now type="button">💾 اعمل نسخة هلق</button>
            <button class="btn" data-wa type="button">📤 نسخة وابعتها عالواتس</button>
          </div>
          <p class="muted" style="font-size:13px;margin-top:10px">آخر نسخة: <b>${log[0] ? fmtDateTime(log[0].at) : 'لسا ما انعملت'}</b></p>
        </section>
        <form class="card" data-plan novalidate>
          <h3 style="margin-bottom:10px">⏰ النسخة التلقائية</h3>
          <div class="seg seg-wide" style="margin-bottom:12px">
            ${[['off', 'بلا'], ['daily', 'يومي'], ['weekly', 'أسبوعي']].map(([k, l]) => html`<button type="button" data-mode="${k}" class="${plan.mode === k ? 'on' : ''}">${l}</button>`)}
          </div>
          <div class="grid-2 ${plan.mode === 'off' ? 'hidden' : ''}" data-when>
            <div class="field"><label for="bk-time">الساعة</label><input class="input num" id="bk-time" name="time" type="time" value="${plan.time}"></div>
            <div class="field ${plan.mode === 'weekly' ? '' : 'hidden'}" data-day><label for="bk-day">اليوم</label>
              <select class="input" id="bk-day" name="day">${DAYS.map((d, i) => html`<option value="${i}" ${Number(plan.day) === i ? html`selected` : ''}>${d}</option>`)}</select></div>
          </div>
          <div class="field"><label for="bk-phone">رقم واتساب لإرسال النسخة (اختياري)</label>
            <input class="input num" id="bk-phone" name="phone" inputmode="tel" dir="ltr" maxlength="20" placeholder="09xxxxxxxx" value="${plan.phone}"></div>
          <p class="muted" style="font-size:13px;margin-bottom:10px">${plan.mode === 'off' ? 'النسخة التلقائية مطفية.' : html`الجاية: <b>${next ? fmtDateTime(next.toISOString()) : '—'}</b>. إذا كان اللابتوب مطفي بوقتها، بتنعمل أول ما تفتح الكاشير.`}</p>
          <button class="btn btn-gold" type="submit">حفظ المواعيد</button>
        </form>
      </div>
      <section class="card" style="margin-top:14px">
        <h3 style="margin-bottom:6px">📁 وين بتنحفظ</h3>
        ${canPickFolder ? html`<p class="muted" style="margin-bottom:10px">${dir ? html`بمجلد <b>${dir.name}</b> على هاللابتوب.` : 'بمجلد «التنزيلات» (Downloads). فيك تختار مجلد خاص للنسخ.'}</p>
          <div class="row" style="gap:8px"><button class="btn" data-pick type="button">📁 ${dir ? 'غيّر المجلد' : 'اختر مجلد'}</button>
          ${dir ? html`<button class="btn btn-ghost" data-unpick type="button">رجّعها للتنزيلات</button>` : ''}</div>`
        : html`<p class="muted">بتنحفظ بمجلد «التنزيلات» (Downloads) على هالجهاز.</p>`}
      </section>
      <section class="card" style="margin-top:14px">
        <h3 style="margin-bottom:8px">🗂️ آخر النسخ على هالجهاز</h3>
        ${log.length ? html`<div class="table-wrap"><table class="data"><thead><tr><th>الوقت</th><th>النوع</th><th>الملف</th><th>الحجم</th><th>طلبات</th></tr></thead>
          <tbody>${log.map((x) => html`<tr><td>${fmtDateTime(x.at)}</td><td>${x.kind === 'auto' ? 'تلقائية' : 'يدوية'}</td><td dir="ltr">${x.name}</td>
            <td class="num">${Math.max(1, Math.round(x.size / 1024))} KB</td><td class="num">${x.orders}</td></tr>`)}</tbody></table></div>`
        : html`<p class="muted">لسا ما في نسخ.</p>`}
      </section>`);
  }

  el.addEventListener('click', async (e) => {
    const md = e.target.closest('[data-mode]');
    if (md) {
      const f = $('[data-plan]', el);
      f.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b === md));
      f.dataset.mode = md.dataset.mode;
      $('[data-when]', f).classList.toggle('hidden', md.dataset.mode === 'off');
      $('[data-day]', f).classList.toggle('hidden', md.dataset.mode !== 'weekly');
      return;
    }
    const now = e.target.closest('[data-now]'), wa = e.target.closest('[data-wa]');
    if (now || wa) {
      if (isOffline()) { toast('النسخة بدها نت. جرّب لما يرجع.', 'error'); return; }
      await withBusy(now || wa, async () => {
        try {
          const r = await runBackup('manual');
          toast(`انحفظت النسخة (${r.where})`, 'success');
          if (wa) await shareBackup(r.file, getPlan().phone);
        } catch (err) { toast(err.code === 'PGRST202' ? 'القاعدة بدها ملف التحديث dd_0029.' : errMsg(err), 'error', 6000); }
        render();
      });
      return;
    }
    if (e.target.closest('[data-pick]')) {
      try { const h = await window.showDirectoryPicker({ id: 'ddpro-backup', mode: 'readwrite' }); await kv('dir', h); toast(`النسخ رح تنحفظ بـ«${h.name}»`, 'success'); } catch { /* سكّر النافذة */ }
      render(); return;
    }
    if (e.target.closest('[data-unpick]')) { await kv('dir', null); render(); }
  });
  el.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-plan]');
    if (!f) return;
    e.preventDefault();
    const old = getPlan();
    const phone = f.phone.value.trim();
    if (phone && !/^[\d+\s-]{7,20}$/.test(phone)) { toast('رقم الواتساب غير صحيح.', 'error'); return; }
    const mode = f.dataset.mode || old.mode, time = f.time.value || '23:30', day = Number(f.day.value);
    const changed = mode !== old.mode || time !== old.time || day !== Number(old.day);
    setPlan({ mode, time, day, phone, since: changed ? new Date().toISOString() : old.since });
    toast('انحفظت المواعيد على هالجهاز', 'success');
    startBackupScheduler();
    render();
  });
  render();
}
