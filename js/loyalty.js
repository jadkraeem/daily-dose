// بطاقة الولاء (الأختام)
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DB_SCHEMA, LOYALTY_STORE } from './config.js?v=155';
(function () {
  'use strict';
  var STORE = LOYALTY_STORE;
  var CODE_RE = /^[A-HJ-NP-Z2-9]{10}$/;
  var $ = function (id) { return document.getElementById(id); };
  var cup = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 8h11v5a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5V8z" stroke="#c9a45c" stroke-width="1.6"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16" stroke="#c9a45c" stroke-width="1.6"/><ellipse cx="10.5" cy="20.5" rx="6.5" ry="1" fill="#c9a45c"/></svg>';
  var gift = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13" stroke="#c9a45c" stroke-width="1.6"/><path d="M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0" stroke="#c9a45c" stroke-width="1.6"/></svg>';

  var client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    db: { schema: DB_SCHEMA }, auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'dd-card' }
  });
  function rpc(name, body) {
    return client.rpc(name, body).then(function (r) { if (r.error) throw new Error(r.error.message); return r.data; });
  }
  var COOKIE = 'ddpro-loyalty';   // نسخة تانية (بتضل إذا انمسح التخزين)
  function save(code) {
    try { localStorage.setItem(STORE, code); } catch (e) { /* تجاهل */ }
    try { document.cookie = COOKIE + '=' + code + '; max-age=63072000; path=/; SameSite=Lax; Secure'; } catch (e) { /* تجاهل */ }
  }
  function stored() {
    var v = null;
    try { v = localStorage.getItem(STORE); } catch (e) { /* تجاهل */ }
    if (!v) { var m = document.cookie.match(/(?:^|; )ddpro-loyalty=([A-HJ-NP-Z2-9]{10})/); if (m) { v = m[1]; save(v); } }
    return v;
  }
  function forget() {
    try { localStorage.removeItem(STORE); } catch (e) { /* تجاهل */ }
    try { document.cookie = COOKIE + '=; max-age=0; path=/; SameSite=Lax; Secure'; } catch (e) { /* تجاهل */ }
  }
  function show(id) { ['loading', 'join', 'view'].forEach(function (x) { $(x).classList.toggle('hidden', x !== id); }); }
  function toast(t) {
    var el = document.createElement('div'); el.className = 'toast'; el.textContent = t;
    document.body.appendChild(el); setTimeout(function () { el.remove(); }, 3200);
  }

  var current = null;
  function render(c, animateFrom) {
    current = c;
    $('c-name').textContent = c.name;
    var needed = c.needed, have = Math.min(c.stamps, needed);
    var html = '';
    for (var i = 0; i < needed; i++) {
      var on = i < have, last = i === needed - 1;
      var isNew = animateFrom != null && on && i >= animateFrom;
      html += '<div class="stamp' + (on ? ' on' : '') + (last ? ' gift' : '') + (isNew ? ' new' : '') + '">' + (last && !on ? gift : cup) + '</div>';
    }
    $('stamps').innerHTML = html;
    var left = needed - c.stamps;
    if (left > 0) {
      $('progress').innerHTML = 'باقيلك <b>' + left + '</b> ' + (left === 1 ? 'ختم' : 'أختام') + ' لـ<b>' + escapeHtml(c.reward) + '</b>';
      $('reward-ready').classList.add('hidden');
    } else {
      $('progress').innerHTML = 'كمّلت <b>' + needed + '</b> أختام 🎉';
      $('reward-ready').textContent = '🎁 عندك ' + c.reward + '! اعرض البطاقة للكاشير';
      $('reward-ready').classList.remove('hidden');
    }
    // رسالة المقهى (من إعدادات البطاقة بالكاشير)
    $('c-note').textContent = c.note ? 'ℹ️ ' + c.note : '';
    $('c-note').hidden = !c.note;
    $('c-redeemed').textContent = c.rewards_redeemed ? ('استلمت ' + c.rewards_redeemed + (c.rewards_redeemed === 1 ? ' هدية' : ' هدايا')) : '';
    $('c-code').textContent = c.code.slice(0, 4) + '-' + c.code.slice(4, 8) + '-' + c.code.slice(8);
    if (!$('qr').dataset.code || $('qr').dataset.code !== c.code) {
      var qr = window.qrcode(0, 'M');
      qr.addData(location.origin + location.pathname + '?c=' + c.code);
      qr.make();
      $('qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
      $('qr').dataset.code = c.code;
    }
    show('view');
    prepareImage(c);
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function (ch) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]; }); }

  function load(code, quiet) {
    return rpc('loyalty_card', { p_code: code }).then(function (c) {
      if (!c) { forget(); if (!quiet) show('join'); return; }
      var before = current ? current.stamps : null;
      var beforeRedeemed = current ? current.rewards_redeemed : null;
      if (quiet && current && c.stamps === current.stamps && c.rewards_redeemed === current.rewards_redeemed) return;
      render(c, before != null && c.stamps > before ? before : null);
      if (beforeRedeemed != null && c.rewards_redeemed > beforeRedeemed) toast('🎁 بالهنا! بلّشت جولة أختام جديدة');
      else if (before != null && c.stamps > before) { toast('☕ +' + (c.stamps - before) + ' ختم!'); if (navigator.vibrate) navigator.vibrate(120); }
    }).catch(function () { if (!quiet) { show('join'); $('join-err').textContent = 'تعذّر الاتصال بالإنترنت، حاول مرة أخرى.'; } });
  }

  // وضعين: «بطاقة جديدة» أو «عندي بطاقة» (نفس الاسم + الرقم بيرجّعوا البطاقة على أي جهاز)
  var mode = 'new';
  var MODES = {
    'new':  { title: '🎁 بطاقة الولاء', lead: 'اجمع الأختام مع كل طلب، وخود هديتك.', btn: 'افتح بطاقتي',
              note: 'رقمك ما بيشوفه إلا الكاشير، وبتستعمله مع اسمك لترجّع بطاقتك إذا غيّرت جوالك.' },
    'have': { title: '🔑 رجّع بطاقتك', lead: 'اكتب نفس الاسم والرقم اللي سجّلت فيهم أول مرة، وبترجعلك بطاقتك بأختامها.', btn: 'رجّعلي بطاقتي',
              note: 'إذا نسيت كيف كتبت اسمك، الكاشير بيقدر يرجّعلك بطاقتك برقم جوالك.' }
  };
  function setMode(m, keepErr) {
    mode = m;
    var t = MODES[m];
    $('join-title').textContent = t.title; $('join-lead').textContent = t.lead;
    $('join-btn').textContent = t.btn; $('join-note').textContent = t.note;
    $('perks').hidden = m === 'have';
    document.querySelectorAll('.tab').forEach(function (b) { var on = b.dataset.mode === m; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    if (!keepErr) $('join-err').textContent = '';
  }
  document.querySelectorAll('.tab').forEach(function (b) { b.addEventListener('click', function () { setMode(b.dataset.mode); }); });

  $('join').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, btn = $('join-btn');
    $('join-err').textContent = '';
    var name = f.name.value.trim(), phone = f.phone.value.trim();
    if (name.length < 2) { $('join-err').textContent = mode === 'have' ? 'اكتب اسمك متل ما سجّلته.' : 'اكتب اسمك (حرفين على الأقل).'; return; }
    if (phone.replace(/\D/g, '').length < 7) { $('join-err').textContent = 'اكتب رقم جوالك.'; return; }
    btn.disabled = true; btn.textContent = 'لحظة…';
    var req = mode === 'have'
      ? rpc('loyalty_recover', { p_name: name, p_phone: phone }).then(function (c) {
          if (!c || c.error) throw new Error((c && c.error) || 'تعذّر إرجاع البطاقة، حاول مرة أخرى.');
          save(c.code); render(c); toast('🎉 رجعت بطاقتك يا ' + c.name + '!');
        })
      : rpc('loyalty_join', { p_name: name, p_phone: phone }).then(function (c) {
          save(c.code); render(c); toast('🎉 أهلاً فيك! هاي بطاقتك');
        });
    req.catch(function (err) {
      // الرقم مسجّل من قبل: نحوّله لـ«عندي بطاقة» والخانات بتضل معبّاية
      if (mode === 'new' && /عندي بطاقة/.test(err.message)) {
        setMode('have', true);
        $('join-err').textContent = 'هالرقم عنده بطاقة. تأكد إنو الاسم متل أول مرة واكبس «رجّعلي بطاقتي».';
      } else {
        $('join-err').textContent = err.message;
      }
    }).finally(function () { btn.disabled = false; btn.textContent = MODES[mode].btn; });
  });

  // إذا البطاقة مفتوحة كتطبيق من الشاشة الرئيسية، ما في داعي لشرح الإضافة
  if ((window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true) $('howto').hidden = true;

  // ===== حفظ البطاقة كصورة (للمعرض) =====
  function cardImage(c) {
    var W = 1080, H = 1560, cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var x = cv.getContext('2d');
    x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'middle';
    var bg = x.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0b6b51'); bg.addColorStop(.45, '#064e3b'); bg.addColorStop(1, '#032e24');
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    function rr(px, py, w, h, r) { x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); }
    // الشعار
    x.fillStyle = '#c9a45c'; x.font = '700 104px "Playfair Display", serif'; x.direction = 'ltr';
    x.fillText('Daily Dose', W / 2, 150);
    x.fillStyle = '#f7f1e7'; x.font = '700 30px Cairo, sans-serif';
    x.fillText('C A F E   &   M O R E', W / 2, 220);
    x.direction = 'rtl';
    x.fillStyle = '#e9ddca'; x.font = '600 40px Cairo, sans-serif'; x.fillText('بطاقة الولاء', W / 2, 310);
    x.fillStyle = '#e3c88a'; x.font = '800 64px Cairo, sans-serif'; x.fillText(c.name, W / 2, 385);
    // الأختام: 4 بكل سطر
    var have = Math.min(c.stamps, c.needed), per = 4, rad = 62, gap = 40;
    var rows = Math.ceil(c.needed / per);
    for (var i = 0; i < c.needed; i++) {
      var row = Math.floor(i / per), col = i % per, inRow = Math.min(per, c.needed - row * per);
      var rowW = inRow * rad * 2 + (inRow - 1) * gap;
      var cx = W / 2 + rowW / 2 - rad - col * (rad * 2 + gap); // من اليمين لليسار
      var cy = 510 + row * (rad * 2 + 30);
      x.beginPath(); x.arc(cx, cy, rad, 0, Math.PI * 2);
      if (i < have) { x.fillStyle = '#c9a45c'; x.fill(); }
      else { x.setLineDash([10, 8]); x.strokeStyle = '#c9a45c99'; x.lineWidth = 4; x.stroke(); x.setLineDash([]); }
      x.font = '52px sans-serif'; x.fillStyle = '#032e24';
      x.globalAlpha = i < have ? 1 : .35;
      x.fillText(i === c.needed - 1 ? '🎁' : '☕', cx, cy + 4);
      x.globalAlpha = 1;
    }
    var yAfter = 510 + (rows - 1) * (rad * 2 + 30) + rad + 60;
    x.fillStyle = '#f7f1e7'; x.font = '700 40px Cairo, sans-serif';
    x.fillText(c.stamps >= c.needed ? '🎁 عندك ' + c.reward + '!' : 'معك ' + have + ' من ' + c.needed + ' أختام', W / 2, yAfter);
    // لوحة الـ QR
    var py = yAfter + 60, ph = H - py - 110;
    x.fillStyle = '#fffdf8'; rr(90, py, W - 180, ph, 48); x.fill();
    x.fillStyle = '#064e3b'; x.font = '800 40px Cairo, sans-serif'; x.fillText('اعرض الرمز للكاشير', W / 2, py + 70);
    var q = window.qrcode(0, 'M'); q.addData(location.origin + location.pathname + '?c=' + c.code); q.make();
    var n = q.getModuleCount(), size = Math.min(560, ph - 250), cell = Math.floor(size / n), qs = cell * n, qx = (W - qs) / 2, qy = py + 120;
    x.fillStyle = '#000';
    for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect(qx + k * cell, qy + r * cell, cell, cell);
    x.direction = 'ltr'; x.fillStyle = '#032e24'; x.font = '800 54px Cairo, sans-serif';
    x.fillText(c.code.slice(0, 4) + '-' + c.code.slice(4, 8) + '-' + c.code.slice(8), W / 2, qy + qs + 60);
    x.direction = 'rtl';
    x.fillStyle = '#e9ddca'; x.font = '600 30px Cairo, sans-serif';
    x.fillText('عدد الأختام المحدّث دايماً بصفحة البطاقة · ' + new Date().toLocaleDateString('en-GB'), W / 2, H - 55);
    return cv;
  }

  // الصورة بتنجهّز مسبقاً (الآيفون بيرفض نافذة المشاركة إذا تأخرت بعد الكبسة)
  var imgBlob = null, imgKey = '';
  function prepareImage(c) {
    var key = c.code + ':' + c.stamps + ':' + c.rewards_redeemed + ':' + c.name;
    if (key === imgKey) return;
    imgKey = key; imgBlob = null;
    var fontsReady = (document.fonts && document.fonts.load)
      ? Promise.all([document.fonts.load('800 64px Cairo'), document.fonts.load('600 40px Cairo'), document.fonts.load('700 104px "Playfair Display"')]).catch(function () {})
      : Promise.resolve();
    fontsReady.then(function () {
      if (key !== imgKey) return;
      cardImage(c).toBlob(function (b) { if (key === imgKey) imgBlob = b; }, 'image/png');
    });
  }

  // بديل مضمون: الصورة بنافذة، والزبون بيضغط عليها مطولاً ← «حفظ في الصور»
  function showImage(blob) {
    var url = URL.createObjectURL(blob);
    var m = document.createElement('div'); m.className = 'img-modal';
    m.innerHTML = '<div><p>اضغط مطوّلاً على الصورة ← <b>«حفظ في الصور»</b></p><img alt="بطاقة Daily Dose"><button type="button" class="btn">تم</button></div>';
    m.querySelector('img').src = url;
    m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('button')) { m.remove(); URL.revokeObjectURL(url); } });
    document.body.appendChild(m);
  }

  $('save-img').addEventListener('click', function () {
    if (!current) return;
    if (!imgBlob) { toast('لحظة، عم نجهّز الصورة…'); prepareImage(current); return; }
    var name = 'daily-dose-card.png';
    var file = null;
    try { file = new File([imgBlob], name, { type: 'image/png' }); } catch (e) { /* متصفح قديم */ }
    var mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    // الجوال: نافذة المشاركة فيها «حفظ الصورة»
    if (mobile && file && navigator.canShare && navigator.canShare({ files: [file] })) {
      var blob = imgBlob;
      navigator.share({ files: [file], title: 'بطاقة Daily Dose' }).catch(function (e) {
        if (!e || e.name !== 'AbortError') showImage(blob); // إذا رفض المتصفح، نعرض الصورة للحفظ اليدوي
      });
      return;
    }
    if (mobile) { showImage(imgBlob); return; }
    // الكمبيوتر: تنزيل مباشر
    var a = document.createElement('a');
    a.href = URL.createObjectURL(imgBlob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    toast('🖼️ انحفظت الصورة');
  });

  // جهاز مشترك (مثلاً جوال العيلة): شخص تاني يفتح بطاقته. البطاقة القديمة ما بتنحذف،
  // وصاحبها بيرجّعها بأي وقت من الكاشير (📲 رابط البطاقة)
  $('other').addEventListener('click', function () {
    if (!confirm('بدك تفتح بطاقة لشخص تاني على هالجوال؟\nالبطاقة الحالية ما بتضيع: صاحبها بيقدر يرجّعها من الكاشير برقم جواله.')) return;
    forget(); current = null; $('qr').dataset.code = '';
    $('join').reset(); setMode('new');
    show('join'); scrollTo(0, 0);
  });

  // رابط من الكاشير (?c=) يرجّع البطاقة لجهاز جديد
  var fromUrl = (new URLSearchParams(location.search).get('c') || '').toUpperCase();
  if (CODE_RE.test(fromUrl)) { save(fromUrl); history.replaceState(null, '', location.pathname); }
  var code = stored();
  if (code && CODE_RE.test(code)) load(code); else show('join');

  // تحديث تلقائي: الختم يظهر عند الزبون لحظة ما يضيفه الكاشير
  setInterval(function () { var c = stored(); if (c && !document.hidden && current) load(c, true); }, 6000);
  document.addEventListener('visibilitychange', function () { var c = stored(); if (c && !document.hidden && current) load(c, true); });
})();
