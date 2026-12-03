// شاشة الدخول برمز PIN (مشتركة بين تطبيق الصالة وشاشة المطبخ)
import { sb, html, setHTML, $, renderLogin } from './common.js?v=153';

/**
 * @param el        مكان العرض
 * @param title     العنوان
 * @param emailLink إظهار رابط «دخول الإدارة بالبريد» (لصاحب المحل والكاشير)
 */
export function pinPad(el, { title, emailLink = false }) {
  let pin = '';
  let busy = false;
  setHTML(el, html`
    <div class="login-screen"><div class="login-box card pin-box">
      <span class="brand">Daily Dose<small>CAFE & MORE</small></span>
      <h2>${title}</h2>
      <div class="pin-dots" data-dots role="status" aria-label="أرقام الرمز">${Array.from({ length: 6 }, () => html`<i></i>`)}</div>
      <p class="form-error" role="alert"></p>
      <div class="pin-pad" dir="ltr">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'مسح', 0, '⌫'].map((k) => html`<button type="button" class="btn" data-key="${k}">${k}</button>`)}</div>
      <p class="muted" style="font-size:12px">الرمز بتاخده من صاحب المحل أو الكاشير.</p>
      ${emailLink ? html`<button type="button" class="btn btn-sm btn-ghost" data-email>دخول الإدارة بالبريد</button>` : ''}
    </div></div>`);
  const err = $('.form-error', el);
  const paint = () => el.querySelectorAll('[data-dots] i').forEach((d, n) => d.classList.toggle('on', n < pin.length));
  async function send() {
    busy = true; err.textContent = '';
    const { data, error } = await sb.functions.invoke('pin-login', { body: { action: 'login', pin } });
    let msg = null;
    if (error) { try { msg = (await error.context.json()).error; } catch { msg = 'تعذّر الاتصال. تأكد من الإنترنت.'; } }
    if (!msg) {
      const r = await sb.auth.verifyOtp({ token_hash: data.token_hash, type: 'email' });
      if (r.error) msg = 'تعذّر فتح الجلسة. حاول مرة أخرى.';
    }
    busy = false;
    if (msg) { err.textContent = msg; pin = ''; paint(); }
  }
  function press(k) {
    if (busy) return;
    if (k === 'مسح') pin = ''; else if (k === '⌫') pin = pin.slice(0, -1); else if (pin.length < 6) pin += k;
    paint();
    if (pin.length === 6) send();
  }
  $('.pin-pad', el).addEventListener('click', (e) => { const b = e.target.closest('[data-key]'); if (b) press(b.dataset.key); });
  const onKey = (e) => {
    if (!el.querySelector('.pin-pad')) { removeEventListener('keydown', onKey); return; }
    if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('⌫');
  };
  addEventListener('keydown', onKey);
  $('[data-email]', el)?.addEventListener('click', () => { removeEventListener('keydown', onKey); renderLogin(el, title); });
}
