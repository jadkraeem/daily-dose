// =========================================================
// إرسال أخطاء الواجهة إلى لوحة إدارة برايم فيو (pv_log_error): يصل المطوّر تنبيه بكل خطأ جديد قبل أن يشتكي أحد.
// لا نرسل الضجيج المعتاد (انقطاع الإنترنت، إضافات المتصفح)، ولا أكثر من 10 أخطاء في الجلسة، ولا أي بيانات للمستخدم.
// المفتاح عام (publishable)، والدالة لا تقبل إلا نص الخطأ.
// =========================================================
(function () {
  'use strict';
  var URL_ = 'https://wsgpvqwapdpmpqsdjbks.supabase.co/rest/v1/rpc/pv_log_error';
  var KEY = 'sb_publishable_NRLTHP1jIdH_DYL7-jtOCw_XXe8s4Tf';
  var NOISE = /ResizeObserver loop|^Script error|Non-Error promise rejection|AbortError|aborted|Failed to fetch|NetworkError|Load failed|fetch failed|TimeoutError|dynamically imported module|importing a module script|JWT expired|Refresh Token/i;
  var sent = {}; var count = 0;
  var page = location.pathname;
  var app = /\/(casher|kitchen|waiter|app)\.html/.test(page) ? 'staff' : 'menu';
  function report(e, source) {
    try {
      if (!navigator.onLine || count >= 10) return;
      var err = e || {};
      var msg = String(err.message ? ((err.name && err.name !== 'Error' ? err.name + ': ' : '') + err.message) : (e || '')).trim().slice(0, 500);
      if (!msg || msg === '[object Object]' || NOISE.test(msg)) return;
      var stack = String(err.stack || '').split('\n').slice(0, 8).join('\n').slice(0, 2000);
      var src = source || (stack.match(/https?:\/\/[^\s)]+:\d+:\d+/) || [''])[0];
      if (src && src.indexOf(location.origin) !== 0) return;
      var k = msg + '|' + src;
      if (sent[k]) return;
      sent[k] = 1; count++;
      fetch(URL_, { method: 'POST', keepalive: true, headers: { apikey: KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_app: app, p_message: '[ديلي دوز] ' + msg, p_source: src || null, p_stack: stack || null, p_page: page }) }).catch(function () {});
    } catch (x) { /* الإبلاغ لا يكسر الصفحة أبداً */ }
  }
  addEventListener('error', function (e) { if (e.error || e.message) report(e.error || e.message, e.filename ? e.filename + ':' + e.lineno + ':' + e.colno : ''); });
  addEventListener('unhandledrejection', function (e) { report(e.reason); });
})();
