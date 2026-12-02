// رسوم بيانية بسيطة للتقارير: أعمدة وأشرطة بلون واحد، تلميح عند المرور، وجدول أرقام تحت كل رسم
import { html, fmtNum } from '../common.js?v=141';

/** سقف مرتّب للمحور (1 / 2 / 2.5 / 5 × 10ⁿ) */
function niceMax(v) {
  if (v <= 0) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 4, 5, 10].map((m) => m * p).find((x) => x >= v);
}
const short = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}م` : n >= 1e3 ? `${+(n / 1e3).toFixed(1)}ألف` : fmtNum(n));

/** أعمدة عبر الزمن. points: [{label, value, tip}] */
export function columns(points, { title }) {
  const max = Math.max(...points.map((p) => p.value), 0);
  const top = niceMax(max);
  const every = Math.ceil(points.length / 10);
  const peak = points.findIndex((p) => p.value === max && max > 0);
  return html`<div class="ch-cols" role="img" aria-label="${title}">
    <div class="ch-axis" aria-hidden="true">${[1, 0.5, 0].map((f) => html`<span style="bottom:${f * 100}%">${short(top * f)}</span>`)}</div>
    <div class="ch-plot">
      ${[1, 0.5].map((f) => html`<i class="ch-grid" style="bottom:${f * 100}%"></i>`)}
      ${points.map((p, i) => html`<div class="ch-col" tabindex="0" data-tip="${p.tip}">
        <div class="ch-bar" style="height:${(p.value / top) * 100}%">${i === peak ? html`<b>${short(p.value)}</b>` : ''}</div>
        <small>${i % every === 0 ? p.label : ''}</small></div>`)}
    </div></div>`;
}

/** أشرطة أفقية للمقارنة. rows: [{label, value, text, tip, tone}] */
export function bars(rows) {
  const max = Math.max(...rows.map((r) => Math.abs(r.value)), 0);
  return html`<ul class="ch-bars">${rows.map((r) => html`<li tabindex="0" data-tip="${r.tip ?? `${r.label}: ${r.text}`}">
    <span class="ch-label">${r.label}</span>
    <span class="ch-track"><span class="ch-fill ${r.tone ?? ''}" style="width:${max ? Math.max(r.value ? 1.5 : 0, (Math.abs(r.value) / max) * 100) : 0}%"></span></span>
    <span class="ch-value num">${r.text}</span></li>`)}</ul>`;
}

/** بطاقة رسم: عنوان، الرسم، وجدول الأرقام مطوي */
export const chartCard = (title, sub, chart, head, rows, wide = false) => html`
  <section class="card ch-card ${wide ? 'wide' : ''}">
    <h3>${title}</h3>${sub ? html`<p class="muted">${sub}</p>` : ''}
    ${rows.length ? html`${chart}
      <details><summary>عرض الأرقام</summary><div class="table-wrap"><table class="data">
        <thead><tr>${head.map((h) => html`<th>${h}</th>`)}</tr></thead>
        <tbody>${rows.map((r) => html`<tr>${r.map((c) => html`<td class="num">${c}</td>`)}</tr>`)}</tbody></table></div></details>`
    : html`<p class="muted ch-empty">لا توجد بيانات بهالفترة</p>`}
  </section>`;

/** تلميح يتبع المؤشر أو التركيز داخل عنصر */
export function attachTips(root) {
  const tip = document.createElement('div');
  tip.className = 'ch-tip hidden';
  tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);
  const show = (e) => {
    const t = e.target.closest?.('[data-tip]');
    if (!t) { tip.classList.add('hidden'); return; }
    tip.textContent = t.dataset.tip;
    tip.classList.remove('hidden');
    const r = (t.querySelector('.ch-bar, .ch-fill') || t).getBoundingClientRect();
    const w = tip.offsetWidth;
    tip.style.left = `${Math.min(innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2))}px`;
    tip.style.top = `${Math.max(8, r.top - tip.offsetHeight - 8)}px`;
  };
  const hide = () => tip.classList.add('hidden');
  root.addEventListener('pointerover', show);
  root.addEventListener('focusin', show);
  root.addEventListener('pointerleave', hide);
  root.addEventListener('focusout', hide);
  addEventListener('scroll', hide, { passive: true });
  return () => { tip.remove(); removeEventListener('scroll', hide); };
}
