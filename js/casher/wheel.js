// عجلة الحظ لبطاقة الأختام: تدور ثم تقف على الجائزة التي اختارها الخادم (wheel_spin).
// لا تُطبَّق أي جائزة وحدها: الكاشير يطبّق الخصم من نافذة التحصيل أو يقدّم الهدية بيده.
import { sb, html, setHTML, $, errMsg, toast, openModal, formData } from '../common.js?v=191';

const LABEL = { pct10: 'خصم 10%', pct20: 'خصم 20%', item: 'هدية', spin: 'لفّة مجانية' };
// الخصومات أكثر تكراراً على القرص، كما هي أرجح في السحب
const slicesOf = (spin) => (spin ? ['pct10', 'pct20', 'item', 'pct10', 'spin', 'pct20', 'pct10', 'item'] : ['pct10', 'pct20', 'item', 'pct10', 'pct20', 'item']);

/** إعدادات العجلة (يُستدعى مرة عند فتح صفحة الولاء) */
export async function wheelGet() {
  const { data, error } = await sb.rpc('wheel_get');
  return error ? null : data;
}

function discSvg(slices) {
  const R = 100, seg = 360 / slices.length;
  const p = (a) => [R + R * Math.sin((a * Math.PI) / 180), R - R * Math.cos((a * Math.PI) / 180)];
  const arc = (a0, a1) => { const [x0, y0] = p(a0), [x1, y1] = p(a1); return `M${R},${R} L${x0},${y0} A${R},${R} 0 0 1 ${x1},${y1} Z`; };
  return slices.map((s, i) => {
    const a0 = i * seg, mid = a0 + seg / 2;
    return `<g><path d="${arc(a0, a0 + seg)}" class="wheel-slice is-${s}"/><text class="wheel-txt is-${s}" transform="rotate(${mid} 100 100) translate(100 34)" text-anchor="middle">${LABEL[s]}</text></g>`;
  }).join('') + '<circle cx="100" cy="100" r="16" class="wheel-hub"/>';
}

/** نافذة اللفّ. onCard يُستدعى بالبطاقة بعد كل لفّة لتحديث القائمة */
export function openWheel(card, cfg, onCard) {
  const slices = slicesOf(!!cfg?.spin_on);
  const seg = 360 / slices.length;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let rot = 0, busy = false;
  const m = openModal(`عجلة الحظ — ${card.name}`, html`
    <div class="wheel">
      <p class="muted" style="text-align:center;margin:0">${card.free_spins > 0 ? `لديه ${card.free_spins} لفّة مجانية.` : 'اللفّة تستهلك أختام الهدية من البطاقة.'}</p>
      <div class="wheel-stage"><span class="wheel-pin" aria-hidden="true"></span><svg viewBox="0 0 200 200" class="wheel-disc" aria-hidden="true" data-disc></svg></div>
      <p class="sr-only" aria-live="polite" data-live></p>
      <div data-res></div>
      <button class="btn btn-gold" type="button" data-go style="min-height:48px">لفّ العجلة</button>
    </div>`);
  const disc = $('[data-disc]', m.body), go = $('[data-go]', m.body), resBox = $('[data-res]', m.body);
  disc.innerHTML = discSvg(slices);   // نص ثابت من هذا الملف، بلا مدخلات
  disc.style.transitionDuration = reduce ? '.4s' : '4.5s';

  go.onclick = async () => {
    if (busy) return;
    busy = true; go.disabled = true; go.textContent = 'العجلة تدور…'; setHTML(resBox, html``);
    const { data: r, error } = await sb.rpc('wheel_spin', { p_code: card.code });
    if (error) { busy = false; go.disabled = false; go.textContent = 'لفّ العجلة'; toast(errMsg(error), 'error'); return; }
    onCard?.(r.card);
    const idx = slices.map((s, i) => [s, i]).filter(([s]) => s === r.kind).map(([, i]) => i);
    const i = idx[Math.floor(Math.random() * idx.length)] ?? 0;
    const jitter = (Math.random() - 0.5) * seg * 0.6;
    rot = rot - (rot % 360) + (reduce ? 360 : 360 * 6) + (360 - (i * seg + seg / 2) + jitter);
    disc.style.transform = `rotate(${rot}deg)`;
    setTimeout(() => {
      busy = false;
      const text = r.kind === 'item' ? `هدية: ${r.item}` : r.kind === 'spin' ? 'لفّة مجانية أخرى' : `خصم ${r.pct}%`;
      $('[data-live]', m.body).textContent = text;
      setHTML(resBox, html`<div class="wheel-res is-${r.kind}">
        ${r.kind === 'item' ? html`<b>${text}</b> — قدّمها للزبون بيدك مجاناً.`
          : r.kind === 'spin' ? html`<b>${text}!</b> حُفظت في بطاقته. اضغط «لفّ العجلة» الآن، أو يستعملها في زيارته القادمة.`
          : html`<b>${text}</b> على طلبه. لا يُطبَّق وحده: طبّقه بنفسك من «إضافة خصم على الفاتورة» في نافذة التحصيل.`}</div>`);
      const again = r.kind === 'spin' || (r.card?.free_spins > 0);
      go.classList.toggle('hidden', !again);
      go.disabled = false; go.textContent = 'لفّ العجلة مرة ثانية';
    }, reduce ? 450 : 4600);
  };
  return m;
}

/** إعدادات العجلة (صاحب المحل) */
export function wheelSettings(cfg, onSaved) {
  const w = cfg || {};
  const range = (name, label, v) => html`<div class="field wheel-w"><label for="w-${name}">${label}: <b class="num" data-v="${name}">${v}</b></label>
    <input id="w-${name}" name="${name}" type="range" min="0" max="100" step="5" value="${v}"></div>`;
  const m = openModal('عجلة الحظ', html`
    <form novalidate>
      <p class="muted" style="margin-top:0">عند اكتمال بطاقة الزبون يلفّ الكاشير العجلة بدل الهدية الثابتة. الأرقام وزن كل جائزة (الأكبر أرجح). الجوائز لا تُطبَّق وحدها أبداً، ولا يراها الزبون مسبقاً.</p>
      <label class="check" style="margin-bottom:10px"><input type="checkbox" name="on" ${w.on ? html`checked` : ''}> العجلة مفعّلة</label>
      ${range('w10', 'خصم 10%', w.w10 ?? 45)}
      ${range('w20', 'خصم 20%', w.w20 ?? 25)}
      ${range('w_item', 'هدية من المنيو (الأرخص أرجح)', w.w_item ?? 20)}
      <label class="check" style="margin:4px 0 8px"><input type="checkbox" name="spin_on" ${w.spin_on !== false ? html`checked` : ''}> لفّة مجانية أخرى ضمن الجوائز</label>
      ${range('w_spin', 'لفّة مجانية', w.w_spin ?? 10)}
      <div class="field"><label for="w-max">أعلى سعر للهدية (فارغ = بلا حد)</label><input class="input num" id="w-max" name="item_max" type="number" min="0" step="1" inputmode="numeric" value="${w.item_max ?? ''}"></div>
      <p class="muted" data-share style="font-size:13px"></p>
      <p class="form-error" role="alert"></p><button class="btn btn-gold" type="submit">حفظ</button>
    </form>`);
  const f = $('form', m.body);
  const paint = () => {
    const d = formData(f);
    ['w10', 'w20', 'w_item', 'w_spin'].forEach((k) => { $(`[data-v="${k}"]`, f).textContent = d[k]; });
    const ws = d.spin_on ? Number(d.w_spin) : 0, tot = Number(d.w10) + Number(d.w20) + Number(d.w_item) + ws;
    const pc = (v) => (tot ? Math.round((v / tot) * 100) : 0);
    $('[data-share]', f).textContent = tot ? `الفرص الفعلية: خصم 10% ${pc(+d.w10)}٪ · خصم 20% ${pc(+d.w20)}٪ · هدية ${pc(+d.w_item)}٪${d.spin_on ? ` · لفّة مجانية ${pc(ws)}٪` : ''}` : 'ضع وزناً لجائزة واحدة على الأقل.';
  };
  f.addEventListener('input', paint); paint();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = formData(f);
    const { error } = await sb.rpc('wheel_save', { p_on: !!d.on, p_spin_on: !!d.spin_on, p_w10: +d.w10, p_w20: +d.w20, p_w_item: +d.w_item, p_w_spin: +d.w_spin, p_item_max: d.item_max ? Math.trunc(+d.item_max) : null });
    if (error) { $('.form-error', f).textContent = errMsg(error); return; }
    m.close(); toast('حُفظت إعدادات العجلة', 'success'); onSaved?.();
  });
}
