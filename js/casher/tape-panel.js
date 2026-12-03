// مظهر الشريط اللاصق بالمنيو (العروض والفعاليات): سرعة ولون وإضاءة، مع معاينة مطابقة
import { sb, html, setHTML, $, errMsg, toast, withBusy } from '../common.js?v=145';

export function mountTapePanel(host) {
  const T = window.DDTape;
  let state = T.DEFAULT;
  const range = (key, label, min, max) => html`<div class="field"><label for="tp-${key}">${label} <b class="num" data-v="${key}"></b></label>
    <input id="tp-${key}" type="range" min="${min}" max="${max}" step="1" data-k="${key}" style="width:100%"></div>`;
  setHTML(host, html`
    <div class="card section tape-panel">
      <h3 style="font-size:17px;margin-bottom:4px">🎗️ شريط الإعلانات بالمنيو</h3>
      <p class="muted" style="font-size:13px;margin-bottom:10px">العروض والفعاليات بتظهر جوّا هالشريط. غيّر شكله واضغط «حفظ ونشر».</p>
      <div class="tp-prev" aria-hidden="true"><div class="tp-tape"><div class="tp-track"></div></div></div>
      <div class="tp-grid">
        ${range('tape_speed', 'السرعة', 1, 10)}${range('tape_bright', 'الإضاءة', -30, 30)}${range('tape_glow', 'التوهّج', 0, 100)}
      </div>
      <div class="tp-colors" role="group" aria-label="لون الشريط">
        ${T.PRESETS.map(([name, color]) => html`<button type="button" class="tp-sw" data-c="${color}" title="${name}" aria-label="${name}"></button>`)}
        <label class="tp-custom">لون خاص <input type="color" data-custom></label>
      </div>
      <div class="row" style="margin-top:12px"><button type="button" class="btn btn-gold" data-save>حفظ ونشر</button>
        <button type="button" class="btn btn-ghost" data-reset>الافتراضي</button></div>
    </div>`);
  const tape = $('.tp-tape', host), track = $('.tp-track', host);
  const words = ['Daily Dose', 'عرض اليوم', 'CAFE & MORE', 'فعالية الخميس'];
  track.append(...[...words, ...words, ...words, ...words].map((w) => Object.assign(document.createElement('span'), { textContent: w })));
  host.querySelectorAll('.tp-sw').forEach((b) => { b.style.background = b.dataset.c; });

  function draw() {
    state = T.clean(state);
    host.querySelectorAll('[data-k]').forEach((i) => { i.value = state[i.dataset.k]; });
    $('[data-v="tape_speed"]', host).textContent = `${state.tape_speed} / 10`;
    $('[data-v="tape_bright"]', host).textContent = `${state.tape_bright > 0 ? '+' : ''}${state.tape_bright}`;
    $('[data-v="tape_glow"]', host).textContent = `${state.tape_glow}%`;
    host.querySelectorAll('.tp-sw').forEach((b) => { const on = b.dataset.c === state.tape_color; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('[data-custom]', host).value = state.tape_color;
    T.apply(tape, track, state);
  }
  host.addEventListener('input', (e) => {
    if (e.target.dataset.k) state = { ...state, [e.target.dataset.k]: Number(e.target.value) };
    else if (e.target.matches('[data-custom]')) state = { ...state, tape_color: e.target.value };
    else return;
    draw();
  });
  host.addEventListener('click', async (e) => {
    const sw = e.target.closest('.tp-sw');
    if (sw) { state = { ...state, tape_color: sw.dataset.c }; draw(); return; }
    if (e.target.closest('[data-reset]')) { state = T.DEFAULT; draw(); toast('رجع الافتراضي بالمعاينة. اضغط «حفظ ونشر».'); return; }
    const save = e.target.closest('[data-save]');
    if (!save) return;
    await withBusy(save, async () => {
      const { data, error } = await sb.from('menu_style').update(T.clean(state)).eq('id', 1).select('id');
      if (error || !data?.length) { toast(error ? errMsg(error) : 'ما انحفظ. جرّب مرة تانية.', 'error'); return; }
      toast('انحفظ وظهر على المنيو', 'success');
    });
  });
  draw();
  document.fonts?.ready.then(draw);
  sb.from('menu_style').select('*').maybeSingle().then(({ data }) => { if (data) { state = data; draw(); } });
}
