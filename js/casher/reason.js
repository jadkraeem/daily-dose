// نافذة «اكتب السبب»: مشتركة لكل إلغاء
import { html, $, openModal, formData } from '../common.js?v=134';

/** يعيد نص السبب، أو null إذا انسكرت النافذة */
export function askReason(title, label, okLabel = 'تأكيد الإلغاء') {
  return new Promise((resolve) => {
    let done = false;
    const m = openModal(title, html`
      <form novalidate>
        <div class="field"><label for="rs-text">${label}</label>
          <input class="input" id="rs-text" name="reason" maxlength="200" required placeholder="مثال: الزبون غيّر رأيه"></div>
        <p class="form-error" role="alert"></p>
        <div class="row"><button class="btn btn-danger" type="submit">${okLabel}</button>
          <button class="btn" data-close type="button">رجوع</button></div>
      </form>`);
    const finish = (v) => { if (!done) { done = true; m.close(); resolve(v); } };
    const f = $('form', m.body);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = String(formData(f).reason || '').trim();
      if (v.length < 3) { $('.form-error', f).textContent = 'اكتب السبب (3 أحرف على الأقل).'; return; }
      finish(v);
    });
    new MutationObserver((_, obs) => { if (!m.root.isConnected) { obs.disconnect(); finish(null); } })
      .observe(document.body, { childList: true });
  });
}
