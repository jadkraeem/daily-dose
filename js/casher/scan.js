// مسح رمز بطاقة الولاء بالكاميرا (قارئ المتصفح إذا موجود، وإلا مكتبة jsQR المرفقة)
import { html, $, openModal } from '../common.js?v=130';

const CODE = /^[A-HJ-NP-Z2-9]{10}$/;
/** يستخرج رمز البطاقة من نص الرمز (رابط ?c=… أو الرمز نفسه) */
export function codeFrom(text) {
  let v = String(text || '').trim();
  try { v = new URL(v).searchParams.get('c') || v; } catch { /* مو رابط */ }
  v = v.toUpperCase().replace(/-/g, '');
  return CODE.test(v) ? v : null;
}

/** يفتح نافذة الكاميرا ويعيد رمز البطاقة، أو null إذا انسكرت */
export function scanCard() {
  return new Promise((resolve) => {
    let stream = null; let timer = 0; let done = false;
    const m = openModal('📷 مسح بطاقة الولاء', html`
      <div class="scan-box"><video playsinline muted></video><span class="scan-frame" aria-hidden="true"></span></div>
      <p class="muted" data-msg role="status" style="text-align:center">وجّه الكاميرا على رمز البطاقة…</p>`);
    const video = $('video', m.body);
    const msg = $('[data-msg]', m.body);
    const finish = (v) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());   // نطفي الكاميرا دايمًا
      watch.disconnect();
      m.close();
      resolve(v);
    };
    const watch = new MutationObserver(() => { if (!m.root.isConnected) finish(null); });
    watch.observe(document.body, { childList: true });

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { msg.textContent = 'هذا الجهاز أو المتصفح ما بيسمح بالكاميرا. ابحث برقم الجوال.'; return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      } catch (e) {
        msg.textContent = e.name === 'NotAllowedError' ? 'الكاميرا ممنوعة. اسمح بها من إعدادات المتصفح (جنب عنوان الصفحة).' : 'ما لقينا كاميرا شغّالة. ابحث برقم الجوال.';
        return;
      }
      if (done) { stream.getTracks().forEach((t) => t.stop()); return; }
      video.srcObject = stream;
      await video.play().catch(() => {});
      let native = null;
      try { if ('BarcodeDetector' in window && (await window.BarcodeDetector.getSupportedFormats()).includes('qr_code')) native = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch { native = null; }
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const tick = async () => {
        if (done) return;
        let text = null;
        try {
          if (video.readyState >= 2 && video.videoWidth) {
            if (native) text = (await native.detect(video))[0]?.rawValue;
            else if (window.jsQR) {
              const w = Math.min(640, video.videoWidth), h = Math.round(video.videoHeight * (w / video.videoWidth));
              canvas.width = w; canvas.height = h;
              ctx.drawImage(video, 0, 0, w, h);
              text = window.jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data;
            }
          }
        } catch { native = null; }
        const code = text && codeFrom(text);
        if (code) { finish(code); return; }
        if (text) msg.textContent = 'هالرمز مو بطاقة ولاء.';
        timer = setTimeout(tick, 220);
      };
      tick();
    })();
  });
}
