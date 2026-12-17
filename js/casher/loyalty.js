// بطاقات الولاء: بحث، ختم، تسليم هدية، بطاقة جديدة، والإعدادات (صاحب المحل)
import { sb, html, setHTML, $, errMsg, toast, withBusy, confirmDialog, openModal, formData, fmtDateTime } from '../common.js?v=171';
import { loadingTpl, errorTpl, emptyTpl, intOr } from './util.js?v=171';
import { scanCard } from './scan.js?v=171';
import { wheelGet, openWheel, wheelSettings } from './wheel.js?v=171';

export function mount(el, ctx) {
  let cards = [];
  let query = '';
  let wheel = null;   // إعدادات عجلة الحظ

  setHTML(el, html`
    <div class="page-head"><h2>بطاقات الولاء</h2>
      <div class="row"><button class="btn btn-gold" data-add type="button">+ بطاقة لزبون</button>
        ${ctx.can('loyalty') ? html`<button class="btn" data-settings type="button">⚙️ إعدادات البطاقة</button>
          <button class="btn" data-wheel-set type="button">عجلة الحظ</button>` : ''}</div></div>
    <form class="row" data-search novalidate style="margin-bottom:14px">
      <input class="input" name="q" placeholder="رقم الجوال، الاسم، أو رمز البطاقة" aria-label="بحث عن بطاقة" style="max-width:360px">
      <button class="btn" type="submit">🔍 بحث</button>
      <button class="btn btn-gold" type="button" data-scan>📷 مسح البطاقة</button>
    </form>
    <div data-list>${loadingTpl()}</div>`);
  const box = $('[data-list]', el);

  async function load() {
    if (!wheel) wheel = await wheelGet();
    const { data, error } = await sb.rpc('loyalty_find', { p_query: query });
    if (error) { setHTML(box, errorTpl(error)); return; }
    cards = data;
    render();
  }

  function render() {
    setHTML(box, cards.length ? html`<div class="orders-grid">${cards.map((c) => {
      const ready = c.stamps >= c.needed;
      const canSpin = wheel?.on && (ready || c.free_spins > 0);
      return html`<article class="order" data-code="${c.code}">
        <div class="order-head"><b>${c.name}</b><span class="badge ${ready ? 'badge-ok' : ''}">${ready ? '🎁 الهدية جاهزة' : `${c.stamps} / ${c.needed}`}</span></div>
        <div class="order-body">
          <div class="stamp-dots" aria-label="${c.stamps} من ${c.needed} أختام">${Array.from({ length: c.needed }, (_, i) => html`<i class="${i < c.stamps ? 'on' : ''}"></i>`)}</div>
          <div class="muted" style="font-size:12px"><span class="num" dir="ltr">${c.phone}</span> · هدايا: ${c.rewards_redeemed}<br>
            ${c.last_stamp_at ? `آخر ختم ${fmtDateTime(c.last_stamp_at)}` : 'بدون أختام بعد'}</div>
        </div>
        <div class="order-foot">
          <button class="btn btn-sm btn-gold" data-act="loyalty_stamp" type="button">+ ختم</button>
          ${canSpin ? html`<button class="btn btn-sm btn-ok" data-spin type="button">لفّ عجلة الحظ${c.free_spins > 0 ? html` <span class="num">(${c.free_spins} مجانية)</span>` : ''}</button>`
            : ready ? html`<button class="btn btn-sm btn-ok" data-act="loyalty_redeem" type="button">🎁 تسليم الهدية</button>` : ''}
          <button class="btn btn-sm btn-ghost" data-act="loyalty_unstamp" type="button">↩ تراجع</button>
          <button class="btn btn-sm btn-ghost" data-link type="button">📲 رابط البطاقة</button>
          ${ctx.can('loyalty') ? html`<button class="btn btn-sm btn-ghost" data-edit type="button">تعديل</button>
            <button class="btn btn-sm btn-danger" data-delete type="button">🗑 حذف</button>` : ''}
        </div></article>`;
    })}</div>` : emptyTpl(query ? 'ما لقينا بطاقة' : 'لا توجد بطاقات بعد', 'الزبون بيسجّل من صفحة «بطاقتي» بالمنيو، أو اعملله بطاقة من هون.'));
  }

  function newCard() {
    const m = openModal('بطاقة جديدة', html`
      <form novalidate>
        <div class="field"><label for="l-name">اسم الزبون</label><input class="input" id="l-name" name="name" maxlength="60" required></div>
        <div class="field"><label for="l-phone">رقم الجوال</label><input class="input" id="l-phone" name="phone" inputmode="tel" dir="ltr" placeholder="09xx xxx xxx" required></div>
        <p class="form-error" role="alert"></p><button class="btn btn-gold" type="submit">إنشاء</button>
      </form>`);
    const f = $('form', m.body);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(f);
      await withBusy(f.querySelector('[type=submit]'), async () => {
        const { data, error } = await sb.rpc('loyalty_staff_create', { p_name: d.name, p_phone: d.phone });
        if (error) { $('.form-error', f).textContent = errMsg(error); return; }
        m.close(); toast('انعملت البطاقة', 'success'); query = data.code; load();
      });
    });
  }

  async function settings() {
    const { data: s, error } = await sb.from('loyalty_settings').select('*').maybeSingle();
    if (error) return toast(errMsg(error), 'error');
    const num = (name, label, value, min, max) => html`<div class="field"><label for="ls-${name}">${label}</label>
      <input class="input num" id="ls-${name}" name="${name}" type="number" min="${min}" max="${max}" value="${value}"></div>`;
    const m = openModal('إعدادات بطاقة الأختام', html`
      <form novalidate>
        ${num('needed', 'عدد الأختام حتى الهدية', s.stamps_needed, 2, 30)}
        <div class="field"><label for="ls-reward">الهدية</label><input class="input" id="ls-reward" name="reward" maxlength="60" value="${s.reward}"></div>
        ${num('welcome', 'أختام ترحيبية للبطاقة الجديدة', s.welcome_stamps, 0, 5)}
        ${num('limit', 'أقصى أختام باليوم للبطاقة (0 = بلا حد)', s.daily_limit, 0, 20)}
        <div class="field"><label for="ls-note">رسالة تظهر على البطاقة</label><input class="input" id="ls-note" name="note" maxlength="200" value="${s.card_note}"></div>
        <label class="check" style="margin-bottom:8px"><input type="checkbox" name="active" ${s.active ? html`checked` : ''}> البطاقة شغّالة</label>
        <label class="check" style="margin-bottom:12px"><input type="checkbox" name="signup" ${s.allow_signup ? html`checked` : ''}> الزبون بيقدر يسجّل من جواله</label>
        <p class="form-error" role="alert"></p><button class="btn btn-gold" type="submit">حفظ</button>
      </form>`);
    const f = $('form', m.body);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(f);
      const { error: err } = await sb.rpc('loyalty_save_settings', { p_needed: intOr(d.needed), p_reward: d.reward, p_welcome: intOr(d.welcome, 0), p_limit: intOr(d.limit, 0), p_note: d.note, p_active: !!d.active, p_signup: !!d.signup });
      if (err) { $('.form-error', f).textContent = errMsg(err); return; }
      m.close(); toast('تم الحفظ', 'success'); load();
    });
  }

  function editCard(c) {
    const m = openModal(`تعديل بطاقة — ${c.name}`, html`
      <form novalidate>
        <div class="field"><label for="le-name">الاسم</label><input class="input" id="le-name" name="name" maxlength="60" value="${c.name}"></div>
        <div class="field"><label for="le-phone">رقم الجوال</label><input class="input" id="le-phone" name="phone" dir="ltr" value="${c.phone}"></div>
        <div class="field"><label for="le-st">الأختام</label><input class="input num" id="le-st" name="stamps" type="number" min="0" max="100" value="${c.stamps}"></div>
        <p class="form-error" role="alert"></p><button class="btn btn-gold" type="submit">حفظ</button>
      </form>`);
    const f = $('form', m.body);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(f);
      const { error } = await sb.rpc('loyalty_edit_card', { p_code: c.code, p_name: d.name, p_phone: d.phone, p_stamps: intOr(d.stamps) });
      if (error) { $('.form-error', f).textContent = errMsg(error); return; }
      m.close(); toast('تم الحفظ', 'success'); load();
    });
  }

  el.addEventListener('submit', (e) => {
    if (!e.target.matches('[data-search]')) return;
    e.preventDefault();
    query = String(formData(e.target).q || '').trim();
    load();
  });
  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-retry]')) return load();
    if (e.target.closest('[data-add]')) return newCard();
    if (e.target.closest('[data-scan]')) {
      const code = await scanCard();
      if (!code) return;
      query = code;
      el.querySelector('[data-search] input').value = code;
      return load();
    }
    if (e.target.closest('[data-settings]')) return settings();
    if (e.target.closest('[data-wheel-set]')) { const cfg = await wheelGet(); return wheelSettings(cfg, () => { wheel = null; load(); }); }
    const host = e.target.closest('[data-code]');
    if (!host) return;
    const c = cards.find((x) => x.code === host.dataset.code);
    if (e.target.closest('[data-edit]')) return editCard(c);
    if (e.target.closest('[data-spin]')) {
      openWheel(c, wheel, (card) => { if (!card) return; cards = cards.map((x) => (x.code === card.code ? { ...x, ...card } : x)); render(); });
      return;
    }
    if (e.target.closest('[data-delete]')) {
      // تأكيدين لأنو الحذف نهائي
      if (!(await confirmDialog(`حذف بطاقة «${c.name}»؟ بتروح أختامه (${c.stamps}) وما بترجع.`, { danger: true, okLabel: 'متابعة' }))) return;
      if (!(await confirmDialog(`تأكيد أخير: حذف بطاقة «${c.name}» نهائياً؟`, { danger: true, okLabel: 'حذف نهائي' }))) return;
      const { error } = await sb.rpc('loyalty_delete_card', { p_code: c.code });
      if (error) return toast(errMsg(error), 'error', 6000);
      toast('انحذفت البطاقة', 'success');
      return load();
    }
    if (e.target.closest('[data-link]')) {
      const url = new URL(`loyalty.html?c=${c.code}`, location.href).href;
      try { await navigator.clipboard.writeText(url); toast('انتسخ رابط البطاقة، ابعته للزبون', 'success'); }
      catch { openModal('رابط البطاقة', html`<input class="input" dir="ltr" readonly value="${url}">`); }
      return;
    }
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    if (btn.dataset.act === 'loyalty_redeem' && !(await confirmDialog(`تسليم «${c.reward}» لـ${c.name}؟`, { okLabel: 'تم التسليم' }))) return;
    await withBusy(btn, async () => {
      const { data, error } = await sb.rpc(btn.dataset.act, { p_code: c.code });
      if (error) { toast(errMsg(error), 'error'); return; }
      cards = cards.map((x) => (x.code === data.code ? data : x));
      render();
      toast(`${data.name}: ${data.stamps} / ${data.needed}`, 'success');
    });
  });
  load();
}
