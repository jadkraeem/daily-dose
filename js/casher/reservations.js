// حجوزات الطاولات (dd_0052): الزبون يحجز من المنيو، والكاشير يؤكد أو يسجّل الوصول أو يلغي.
// الإعدادات (تفعيل الحجز، المدة، الدوام، رقم الهاتف) لصاحب المحل أو من يملك صلاحية «الإعدادات».
import { sb, html, setHTML, $, toast, errMsg, withBusy, confirmDialog, beep } from '../common.js?v=182';
import { errorTpl, emptyTpl, loadingTpl } from './util.js?v=182';

const TZ = 'Asia/Damascus';
const ymd = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
const hm = (ts) => new Intl.DateTimeFormat('ar-SY-u-nu-latn', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(ts));
const dayLabel = (s) => new Intl.DateTimeFormat('ar-SY-u-nu-latn', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${s}T12:00:00`));
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00`); d.setDate(d.getDate() + n); return ymd(d); };
const STATUS = { new: ['جديد', 'badge-warn'], confirmed: ['مؤكد', 'badge-ok'], seated: ['وصل', 'badge-info'], cancelled: ['ملغى', 'badge-danger'] };

export function mount(el, ctx) {
  let day = ymd(new Date());
  let data = null;
  const canCfg = ctx.can('settings');

  setHTML(el, html`
    <div class="page-head"><div><h2>حجوزات الطاولات</h2><p class="muted">الحجوزات التي يرسلها الزبائن من المنيو.</p></div></div>
    <div class="res-days" data-days></div>
    <div data-list>${loadingTpl()}</div>
    ${canCfg ? html`<details class="card res-cfg" data-cfg-box><summary><b>إعدادات الحجز</b></summary><div data-cfg></div></details>` : ''}`);
  const list = $('[data-list]', el);

  function paintDays() {
    const today = ymd(new Date());
    setHTML($('[data-days]', el), html`
      <button class="chip ${day === today ? 'on' : ''}" data-day="${today}" type="button">اليوم</button>
      <button class="chip ${day === addDays(today, 1) ? 'on' : ''}" data-day="${addDays(today, 1)}" type="button">غداً</button>
      <input class="input input-sm" type="date" data-pick value="${day}" aria-label="اختر يوماً">`);
  }

  async function load() {
    const { data: d, error } = await sb.rpc('reservations_list', { p_from: day, p_to: day });
    if (error) { setHTML(list, errorTpl(error)); return; }
    data = d;
    paintDays();
    const items = d.items || [];
    const active = items.filter((r) => r.status !== 'cancelled');
    setHTML(list, html`
      ${!d.cfg?.enabled ? html`<p class="banner">الحجز من المنيو متوقف الآن.${canCfg ? ' فعّله من «إعدادات الحجز» في الأسفل.' : ''}</p>` : ''}
      <p class="muted">${dayLabel(day)} · <span class="num">${active.length}</span> حجز · <span class="num">${active.reduce((s, r) => s + r.party, 0)}</span> شخص · السعة <span class="num">${d.capacity}</span> طاولة</p>
      ${items.length ? html`<div class="cards">${items.map((r) => html`
        <article class="tile res-item ${r.status === 'cancelled' ? 'is-off' : ''}" data-id="${r.id}">
          <header><b class="num">${hm(r.starts_at)} – ${hm(r.ends_at)}</b><span class="badge ${STATUS[r.status][1]}">${STATUS[r.status][0]}</span></header>
          <p><b>${r.customer_name}</b> · <span class="num">${r.party}</span> أشخاص</p>
          <p><a class="num" href="tel:${r.phone}" dir="ltr">${r.phone}</a></p>
          ${r.status !== 'cancelled' ? html`<footer>
            ${r.status === 'new' ? html`<button class="btn btn-sm btn-ok" data-set="confirmed" type="button">تأكيد</button>` : ''}
            ${r.status !== 'seated' ? html`<button class="btn btn-sm btn-soft" data-set="seated" type="button">وصل</button>` : ''}
            <button class="btn btn-sm btn-red" data-set="cancelled" type="button">إلغاء</button>
          </footer>` : ''}
        </article>`)}</div>` : emptyTpl('لا توجد حجوزات في هذا اليوم')}`);
    if (canCfg) paintCfg();
  }

  function paintCfg() {
    const box = $('[data-cfg]', el);
    if (!box || box.dataset.done) return;
    box.dataset.done = '1';
    const c = data.cfg || {};
    setHTML(box, html`<form class="res-cfg-form" data-cfg-form novalidate>
      <label class="perm-row"><input type="checkbox" name="enabled" ${c.enabled ? html`checked` : ''}><span><b>استقبال الحجوزات من المنيو</b><small class="muted">يظهر للزبون زر «احجز طاولة».</small></span></label>
      <div class="if-grid">
        <div class="field"><label for="rc-min">مدة الحجز (دقيقة)</label><input class="input num" id="rc-min" name="minutes" type="number" min="30" max="300" step="15" value="${c.minutes ?? 90}"></div>
        <div class="field"><label for="rc-open">يبدأ الحجز من</label><input class="input num" id="rc-open" name="open" type="time" value="${String(c.open_at || '10:00').slice(0, 5)}"></div>
        <div class="field"><label for="rc-close">وينتهي عند</label><input class="input num" id="rc-close" name="close" type="time" value="${String(c.close_at || '23:59').slice(0, 5)}"></div>
        <div class="field"><label for="rc-phone">رقم تثبيت الحجز (يظهر للزبون)</label><input class="input num" id="rc-phone" name="phone" type="tel" dir="ltr" maxlength="16" value="${c.phone || ''}"></div>
      </div>
      <p class="muted">عدد الحجوزات في الوقت نفسه لا يتجاوز عدد الطاولات الفعّالة (${data.capacity}).</p>
      <button class="btn btn-gold" type="submit">حفظ الإعدادات</button></form>`);
  }

  el.addEventListener('click', async (e) => {
    const d = e.target.closest('[data-day]');
    if (d) { day = d.dataset.day; load(); return; }
    const b = e.target.closest('[data-set]');
    if (!b) return;
    const id = Number(b.closest('[data-id]').dataset.id);
    const st = b.dataset.set;
    if (st === 'cancelled' && !(await confirmDialog('إلغاء هذا الحجز؟ لا يصل الزبون أي إشعار، فاتصل به إن لزم.', { okLabel: 'إلغاء الحجز', danger: true }))) return;
    await withBusy(b, async () => {
      const { error } = await sb.rpc('reservation_set_status', { p_id: id, p_status: st });
      if (error) { toast(errMsg(error), 'error'); return; }
      await load();
    });
  });
  el.addEventListener('change', (e) => { if (e.target.closest('[data-pick]') && e.target.value) { day = e.target.value; load(); } });
  el.addEventListener('submit', async (e) => {
    const f = e.target.closest('[data-cfg-form]');
    if (!f) return;
    e.preventDefault();
    const btn = f.querySelector('[type="submit"]');
    await withBusy(btn, async () => {
      const { error } = await sb.rpc('reserve_cfg_save', {
        p_enabled: f.enabled.checked, p_minutes: Number(f.minutes.value), p_open: f.open.value, p_close: f.close.value, p_phone: f.phone.value.trim(),
      });
      if (error) { toast(errMsg(error), 'error'); return; }
      toast('حُفظت إعدادات الحجز', 'success');
      $('[data-cfg]', el).dataset.done = '';
      await load();
    });
  });

  // حجز جديد من المنيو: تنبيه صوتي وتحديث القائمة
  const ch = sb.channel('dd-reservations').on('broadcast', { event: 'new' }, () => { beep(2); toast('وصل حجز طاولة جديد', 'success'); load(); }).subscribe();
  load();
  return () => { sb.removeChannel(ch); };
}
