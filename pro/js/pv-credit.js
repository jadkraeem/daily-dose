// توقيع الشركة المصمّمة: «Powered by jad_kraeem · PrimeView برايم فيو» مع لوغو برايم فيو.
// ملف واحد مشترك لكل الصفحات: بيلاقي مكانه لحاله (تذييل المنيو، أسفل القائمة الجانبية، شاشة الدخول، أو آخر الصفحة).
// ألوان اللوغو هي هوية برايم فيو الثابتة، والنص بياخد لون الصفحة.
(function () {
  var SITE = 'https://jadkraeem.github.io/primeview/';
  var MARK = '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><defs><linearGradient id="pvg" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#0e9f6e"/><stop offset="1" stop-color="#5bbfe9"/></linearGradient></defs>' +
    '<rect width="64" height="64" rx="18" fill="url(#pvg)"/><circle cx="32" cy="32" r="11" fill="#f6efe3"/><circle cx="32" cy="32" r="5" fill="#0e9f6e"/></svg>';
  var CSS = '.pv-credit{display:flex;align-items:center;justify-content:center;gap:7px;padding:10px 12px;font:500 11.5px/1.4 Cairo,system-ui,sans-serif;' +
    'color:inherit;opacity:.78;text-decoration:none;transition:opacity .2s;flex-wrap:wrap;text-align:center}' +
    '.pv-credit:hover,.pv-credit:focus-visible{opacity:1}' +
    '.pv-credit svg{width:18px;height:18px;flex-shrink:0;border-radius:5px}' +
    '.pv-credit .pv-en{direction:ltr;unicode-bidi:isolate;letter-spacing:.2px}' +
    '.pv-credit .pv-en b{font-weight:800}' +
    '.pv-credit .pv-view{background:linear-gradient(120deg,#0e9f6e,#2bb3a3,#5bbfe9);-webkit-background-clip:text;background-clip:text;color:transparent;font-weight:800}' +
    '.pv-credit .pv-ar{unicode-bidi:isolate;opacity:.85}' +
    '.pv-credit.pv-page{margin:18px auto 8px;max-width:100%;width:100%;grid-column:1/-1}' +
    '.sidebar .pv-credit{margin-top:auto;padding-top:14px}' +
    '@media print{.pv-credit{display:none!important}}';

  var uid = 0;   // كل نسخة إلها تدرّج باسم خاص: إذا أول نسخة مخفية ما بيختفي لون الباقي
  function make(extra) {
    var gid = 'pvg' + (++uid);
    var a = document.createElement('a');
    a.className = 'pv-credit' + (extra ? ' ' + extra : '');
    a.href = SITE; a.target = '_blank'; a.rel = 'noopener';
    a.setAttribute('aria-label', 'تصميم وتطوير برايم فيو PrimeView');
    a.innerHTML = MARK.replace('id="pvg"', 'id="' + gid + '"').replace('url(#pvg)', 'url(#' + gid + ')') + '<span class="pv-en">Powered by <b>jad_kraeem</b> · Prime<span class="pv-view">View</span></span><span class="pv-ar">برايم فيو</span>';
    return a;
  }

  function place() {
    // مكان محجوز بالصفحة (متل تذييل المنيو)
    document.querySelectorAll('[data-pv-credit]').forEach(function (slot) { if (!slot.querySelector('.pv-credit')) slot.appendChild(make()); });
    if (document.querySelector('[data-pv-credit]')) return;
    var side = document.getElementById('sidebar');
    if (side) { if (!side.querySelector('.pv-credit')) side.appendChild(make()); return; }
    var login = document.querySelector('.login-screen');
    if (login) { if (!login.querySelector('.pv-credit')) login.appendChild(make('pv-page')); return; }
    var root = document.querySelector('main') || document.body;
    if (!document.querySelector('.pv-credit')) root.appendChild(make('pv-page'));
  }

  function start() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    place();
    // الصفحات اللي بتبني حالها (الكاشير، المطبخ…) بتتغيّر: منرجع منحط التوقيع إذا انمحى
    var t = null;
    new MutationObserver(function () { clearTimeout(t); t = setTimeout(place, 150); }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
