// =========================================================
// PrimeView — ساعة سوريا: الوقت والتاريخ في كل الصفحات بتوقيت دمشق ومن ساعة الخادم، لا من إعدادات الجهاز.
//   1) ساعة الجهاز خاطئة؟ نقيس الفرق من ترويسة Date لموقعنا نفسه، ونصحّح Date.now() و new Date().
//   2) منطقة الجهاز ليست UTC+3، أو جوال قديم ما زال يطبّق التوقيت الشتوي لسوريا؟ نثبّت المنطقة على UTC+3.
// يُحمَّل قبل كل الملفات الأخرى. الجهاز المضبوط صحيحاً لا يتغيّر فيه شيء.
// =========================================================
(function () {
  'use strict';
  if (window.pvClock) return;
  var D = Date, KEY = 'pv-clock', H3 = 180 * 60000, ZONE = 'Etc/GMT-3';
  var off = 0;
  try { off = Number(localStorage.getItem(KEY)) || 0; } catch (e) { /* بلا تخزين */ }

  function needZone() {
    try {
      if (new D().getTimezoneOffset() !== -180) return true;
      var h = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Damascus', hour: '2-digit', hourCycle: 'h23' }).format(new D(D.UTC(2026, 0, 15, 9)));
      return Number(h) !== 12;
    } catch (e) { return true; }
  }
  var zone = needZone();

  // ---------- المنطقة: UTC+3 ثابتة (سوريا بلا توقيت شتوي منذ 2022) ----------
  if (zone) {
    var p = D.prototype, sh = function (d) { return new D(d.getTime() + H3); };
    ['FullYear', 'Month', 'Date', 'Day', 'Hours', 'Minutes', 'Seconds', 'Milliseconds'].forEach(function (f) {
      var get = p['getUTC' + f], set = p['setUTC' + f];
      p['get' + f] = function () { return get.call(sh(this)); };
      if (set) p['set' + f] = function () { var t = sh(this); set.apply(t, arguments); return this.setTime(t.getTime() - H3); };
    });
    p.getTimezoneOffset = function () { return -180; };
    var F = Intl.DateTimeFormat;
    var fix = function (o) { o = Object.assign({}, o); if (!o.timeZone || o.timeZone === 'Asia/Damascus') o.timeZone = ZONE; return o; };
    Intl.DateTimeFormat = new Proxy(F, {
      construct: function (T, a) { return new T(a[0], fix(a[1])); },
      apply: function (T, _t, a) { return new T(a[0], fix(a[1])); },
    });
    ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'].forEach(function (f) {
      var old = p[f]; p[f] = function (l, o) { return old.call(this, l, fix(o)); };
    });
    var DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    p.toDateString = function () { return isNaN(this) ? 'Invalid Date' : DAY[this.getDay()] + ' ' + MON[this.getMonth()] + ' ' + two(this.getDate()) + ' ' + this.getFullYear(); };
    p.toTimeString = function () { return isNaN(this) ? 'Invalid Date' : two(this.getHours()) + ':' + two(this.getMinutes()) + ':' + two(this.getSeconds()) + ' GMT+0300'; };
    p.toString = function () { return isNaN(this) ? 'Invalid Date' : this.toDateString() + ' ' + this.toTimeString(); };
  }

  // نص بلا منطقة (مثل 2026-12-19T15:00) أو أجزاء منفصلة: يُفهم بتوقيت سوريا
  var LOCAL = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;
  function make(a) {
    if (!a.length) return new D(D.now() + off);
    if (zone && a.length > 1) return new D(D.UTC.apply(null, a) - H3);
    if (zone && typeof a[0] === 'string' && LOCAL.test(a[0])) return new D(a[0].replace(' ', 'T') + '+03:00');
    return new (Function.prototype.bind.apply(D, [null].concat([].slice.call(a))))();
  }
  var now = function () { return D.now() + off; };
  window.Date = new Proxy(D, {
    construct: function (_T, a, N) { var d = make(a); if (N && N !== window.Date && N.prototype) Object.setPrototypeOf(d, N.prototype); return d; },
    apply: function () { return make([]).toString(); },
    get: function (T, k) { return k === 'now' ? now : T[k]; },
  });

  // ---------- قياس الفرق ----------
  function sync() {
    var t0 = performance.now();
    return fetch(location.pathname + '?clock=' + Math.random().toString(36).slice(2), { method: 'HEAD', cache: 'no-store' }).then(function (r) {
      var h = r.headers.get('date'), rtt = performance.now() - t0;
      if (!h || rtt > 8000) return;
      var age = Number(r.headers.get('age')) || 0;   // نسخة محفوظة على شبكة التوزيع: الوقت أقدم بهذا المقدار
      if (age > 0) return;
      var diff = D.parse(h) + 500 + rtt / 2 - D.now();
      off = Math.abs(diff) < 30000 ? 0 : Math.round(diff);   // فرق أقل من نصف دقيقة لا يُصحَّح
      try { if (off) localStorage.setItem(KEY, String(off)); else localStorage.removeItem(KEY); } catch (e) { /* بلا تخزين */ }
    }).catch(function () { /* بلا إنترنت: نبقى على آخر فرق معروف */ });
  }
  window.pvClock = { sync: sync, offset: function () { return off; }, zone: zone };
  sync();
  document.addEventListener('visibilitychange', function () { if (!document.hidden) sync(); });
  setInterval(sync, 30 * 60000);
})();
