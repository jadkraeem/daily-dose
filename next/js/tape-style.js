// =========================================================
// مظهر شريط الإعلانات (مشترك بين المنيو والكاشير، حتى المعاينة تطابق المنيو بالضبط)
// الإعدادات: tape_speed 1..10 · tape_color #rrggbb · tape_bright -30..30 · tape_glow 0..100
// =========================================================
(function () {
  'use strict';
  const DEFAULT = { tape_speed: 4, tape_color: '#064e3b', tape_bright: 0, tape_glow: 0 };
  const PX_PER_SEC = [22, 32, 44, 55, 68, 82, 98, 118, 142, 170];   // لكل درجة سرعة
  // ألوان من عائلة ديلي دوز: نفس العمق والدفء
  const PRESETS = [
    ['زمرد ديلي دوز', '#064e3b'], ['زمرد غامق', '#032e24'], ['زمرد فاتح', '#0b6b51'], ['ذهبي', '#c9a45c'], ['بترولي', '#0a5560'],
    ['كحلي', '#12335c'], ['بنفسجي', '#3d2163'], ['عنّابي', '#5c1a2c'], ['بني قهوة', '#4b2a16'], ['زيتي', '#43500f']
  ];

  const num = (v, min, max, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
  function clean(s) {
    s = s || {};
    return {
      tape_speed: num(s.tape_speed, 1, 10, DEFAULT.tape_speed),
      tape_color: /^#[0-9a-f]{6}$/i.test(s.tape_color || '') ? s.tape_color.toLowerCase() : DEFAULT.tape_color,
      tape_bright: num(s.tape_bright, -30, 30, 0),
      tape_glow: num(s.tape_glow, 0, 100, 0)
    };
  }
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const lum = (c) => { const f = c.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };

  function colors(s) {
    s = clean(s);
    const base = rgb(s.tape_color), b = s.tape_bright / 100;
    const bg = b >= 0 ? mix(base, [255, 255, 255], b) : mix(base, [0, 0, 0], -b);
    const l = lum(bg);
    // نص غامق على الألوان الفاتحة، وكريمي على الغامقة (الأعلى تباينًا)
    const dark = (l + .05) / (lum(rgb('#032e24')) + .05) > (lum(rgb('#f7f1e7')) + .05) / (l + .05);
    const g = s.tape_glow / 100, light = mix(bg, [255, 255, 255], .28);
    return {
      bg: 'rgb(' + bg.join(',') + ')',
      text: dark ? '#032e24' : '#f7f1e7',
      star: dark ? '#032e24' : '#e0bd7c',
      shadow: g ? '0 0 ' + Math.round(10 + g * 26) + 'px ' + Math.round(g * 6) + 'px rgba(' + light.join(',') + ',' + (.25 + g * .6).toFixed(2) + ')' : 'none'
    };
  }
  // سرعة ثابتة بالبكسل/ثانية مهما كان طول النص (الحركة بتقطع نصف عرض المسار)
  function speed(track, level) {
    const half = track.scrollWidth / 2; if (!half) return;
    track.style.setProperty('--dur', (half / PX_PER_SEC[num(level, 1, 10, 4) - 1]).toFixed(1) + 's');
  }
  function apply(tape, track, s) {
    s = clean(s); const c = colors(s);
    tape.style.background = c.bg; tape.style.boxShadow = c.shadow;
    tape.style.setProperty('--tape-text', c.text); tape.style.setProperty('--tape-star', c.star);
    speed(track, s.tape_speed);
  }
  window.DDTape = { DEFAULT, PRESETS, clean, colors, speed, apply };
})();
