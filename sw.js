// =========================================================
// Daily Dose — عامل الخدمة (Service Worker) للتطبيق
// الاستراتيجية (فتح فوري):
//   - الملفات اللي عليها رقم نسخة (?v=): من الجوال مباشرة (ما بتتغيّر؛ كل نشر بيغيّر الرقم).
//   - الصفحة: من السيرفر، وإذا تأخّر أو ما في نت بتنفتح آخر نسخة محفوظة.
//   - الصور والأيقونات: من الجوال فورًا وبتتحدّث بالخلفية.
// لا يلمس طلبات Supabase ولا الخطوط ولا المساعد (نطاقات أخرى) ولا أي طلب غير GET.
// عند تغيير منطق هذا الملف: غيّر رقم النسخة حتى تُحذف النسخ القديمة.
// =========================================================
const CACHE = 'dailydose-v196';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('dailydose-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// الصفحة بتبعت قائمة ملفاتها حتى تنحفظ من أول زيارة وتفتح بدون نت
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'keep' || !Array.isArray(event.data.urls)) return;
  const urls = event.data.urls.filter((u) => new URL(u).origin === self.location.origin);
  event.waitUntil(caches.open(CACHE).then((c) => Promise.all(urls.map((u) => c.add(u).catch(() => {})))));
});

const offlinePage = () => new Response(
  '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<title>لا يوجد اتصال</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0f0f10;color:#f3ead8;font-family:system-ui,sans-serif;text-align:center;padding:24px">'
  + '<div><div style="font-family:Playfair Display,Georgia,serif;font-weight:700;font-size:44px;color:#d4af37;line-height:1">Daily Dose</div><div style="font-family:Cairo,system-ui,sans-serif;font-weight:700;font-size:11px;letter-spacing:.32em;color:#f3ead8;margin-top:6px">COFFEE &amp; LOUNGE</div><h2 style="margin:12px 0 6px">لا يوجد اتصال بالإنترنت</h2><p style="color:#9a917f">تحقق من الشبكة ثم أعد فتح التطبيق.</p></div></body></html>',
  { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
);

function save(req, res) {
  if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 1) ملف عليه رقم نسخة (?v=…): محتواه ما بيتغيّر أبدًا، فبينفتح فورًا من الجوال بلا سؤال السيرفر.
  //    كل نشر جديد بيغيّر الرقم، فالملف الجديد بينجاب من السيرفر لحاله.
  if (url.searchParams.has('v')) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => save(req, res))));
    return;
  }

  // 2) الصفحة نفسها: من السيرفر (آخر نسخة)، وإذا تأخّر أكتر من ثانيتين ونص بتنفتح النسخة المحفوظة
  if (req.mode === 'navigate') {
    const net = fetch(req, { cache: 'no-cache' }).then((res) => save(req, res));
    event.respondWith(new Promise((resolve) => {
      let done = false;
      const fallback = async () => {
        const hit = await caches.match(req, { ignoreSearch: true });
        if (hit && !done) { done = true; resolve(hit); }
        return hit;
      };
      const timer = setTimeout(fallback, 2500);
      net.then((res) => { clearTimeout(timer); if (!done) { done = true; resolve(res); } })
        .catch(async () => { clearTimeout(timer); if (!done) { const hit = await fallback(); if (!hit && !done) { done = true; resolve(offlinePage()); } } });
    }));
    return;
  }

  // 3) باقي الملفات (أيقونات، صور): فورًا من الجوال إذا محفوظة، وبنفس الوقت بتتحدّث بالخلفية للمرة الجاية
  event.respondWith(caches.match(req).then((hit) => {
    const net = fetch(req, { cache: 'no-cache' }).then((res) => save(req, res));
    if (hit) { event.waitUntil(net.catch(() => {})); return hit; }
    return net.catch(() => Response.error());
  }));
});

// ---------- إشعارات تطبيق الكرسون (بتوصل حتى والتطبيق مسكّر) ----------
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data.json(); } catch (e) { /* رسالة بلا محتوى */ }
  event.waitUntil(self.registration.showNotification(d.title || 'نداء من طاولة', {
    body: d.body || '', tag: d.report || d.duty ? d.tag : 'call-' + (d.id || 'x'), renotify: true, requireInteraction: !d.report,
    vibrate: d.report ? [200] : [300, 120, 300, 120, 300], data: { report: !!d.report, page: d.page }, dir: 'rtl', lang: 'ar',
    icon: d.report ? 'icons/casher-icon-192.png' : 'icons/waiter-icon-192.png', badge: 'icons/waiter-icon-192.png',
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(/^(waiter|kitchen|casher)\.html$/.test(event.notification.data?.page || '') ? event.notification.data.page : event.notification.data?.report ? 'casher.html' : 'waiter.html', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => c.url.startsWith(url));
    return open ? open.focus() : self.clients.openWindow(url);
  }));
});
