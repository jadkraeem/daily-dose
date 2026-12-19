// طباعة الطابعة الحرارية (TYSSO PRP-300) بلا هوامش. عرض الورق وحجم الخط وطول الورقة من «إعدادات الطباعة».
// الفاتورة بتنطبع من إطار مخفي معزول عن تنسيقات اللوحة، حتى ما تطلع خلفية أو صفحة فاضية.
import { setHTML } from '../common.js?v=192';

const PAPER_KEY = 'ddpro-paper';   // لكل جهاز إعداداته لأنو الطابعة موصولة فيه
export const PAPER_DEFAULT = { width: 80, kitchen: { font: 120, min: 81, extra: 2 }, invoice: { font: 100, min: 81, extra: 4 } };
export const LIMITS = { font: [70, 150], min: [59, 300], extra: [0, 40] };
const clamp = (v, [lo, hi], d) => (Number.isFinite(Number(v)) && v !== '' && v !== null ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : d);

export function cleanPaper(p) {
  const kind = (k) => Object.fromEntries(Object.entries(LIMITS).map(([f, range]) => [f, clamp(p?.[k]?.[f], range, PAPER_DEFAULT[k][f])]));
  return { width: Number(p?.width) === 58 ? 58 : 80, kitchen: kind('kitchen'), invoice: kind('invoice') };
}
export function getPaper() {
  try { return cleanPaper(JSON.parse(localStorage.getItem(PAPER_KEY) || 'null')); } catch { return cleanPaper(null); }
}
export const setPaper = (p) => localStorage.setItem(PAPER_KEY, JSON.stringify(cleanPaper(p)));

const css = (body, k) => {
  const px = (n) => `${Math.round(n * k * 10) / 1000}px`;   // k نسبة مئوية
  return `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: #fff; color: #000; }
  body { width: ${body}mm; margin: 0 auto; padding: 1mm 0; display: flow-root; font-family: Tahoma, Arial, sans-serif; font-size: ${px(14)}; line-height: 1.5; overflow-wrap: anywhere; }
  h1 { font-size: ${px(24)}; text-align: center; }
  .center { text-align: center; }
  .small { font-size: ${px(12)}; }
  .big { text-align: center; font-size: ${px(22)}; font-weight: bold; }
  hr { border: 0; border-top: 1px dashed #000; margin: 2mm 0; }
  .line { display: flex; justify-content: space-between; gap: 3mm; padding: .6mm 0; }
  .line span:last-child { white-space: nowrap; }
  .item b { font-size: ${px(15)}; }
  .note { font-size: ${px(13)}; padding-inline-start: 4mm; }
  .total { font-size: ${px(19)}; font-weight: bold; }
  .items { width: 100%; border-collapse: collapse; }
  .items th { font-size: ${px(12)}; font-weight: bold; border-bottom: 1px solid #000; padding: .4mm .8mm; text-align: center; }
  .items th:first-child, .items td:first-child { text-align: start; padding-inline-start: 0; }
  .items td { padding: .8mm .8mm; vertical-align: top; border-bottom: 1px dotted #000; }
  .items td.n { text-align: center; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .items td.n:last-child { font-weight: bold; padding-inline-end: 0; }
  .items tr:last-child td { border-bottom: 0; }
  .items del { display: block; font-size: ${px(12)}; font-weight: normal; text-decoration: line-through; text-decoration-thickness: 1.5px; }
  .items .note { padding-inline-start: 0; }
  .ticket { line-height: 1.35; }
  .ticket hr { margin: 1mm 0; }
  .ticket .item { font-size: ${px(17)}; font-weight: bold; padding: .4mm 0; }
  .ticket .note { font-size: ${px(14)}; }
  .end { text-align: center; margin-top: 3mm; padding-top: 2mm; border-top: 1px dashed #000; }
  .receipt h1.huge { font-size: ${px(31)}; line-height: 1.3; }
  .head-note { font-size: ${px(13)}; font-weight: bold; margin-top: 1mm; }
  .thanks { font-weight: bold; }
  .st-lines hr { border-top: 2px solid #000; }
  .st-lines .items th { border-bottom: 2px solid #000; }
  .st-lines .items td { border-bottom: 1px solid #000; }
  .st-lines .items tr:last-child td { border-bottom: 0; }
  .st-lines .end { border-top: 2px solid #000; }
  .st-boxed .place { border: 2px solid #000; border-radius: 2mm; padding: .8mm; margin: 1.5mm 0 1mm; }
  .st-boxed .total { border: 2px solid #000; border-radius: 2mm; padding: 1.2mm 1.5mm; margin: 1mm 0; }
  .st-boxed .end { border: 1px solid #000; border-radius: 2mm; padding: 1.5mm; }
  .st-simple hr { border-top: 0; margin: 1.5mm 0; }
  .st-simple .items th { border-bottom: 1px solid #000; }
  .st-simple .items td { border-bottom: 0; }
  .st-simple .end { border-top: 0; }
  .total-dark .total { background: #000; color: #fff; padding: 1.2mm 1.5mm; border-radius: 1.5mm; margin: 1mm 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
`;
};

/** يبني الورقة بإطار مخفي (أو ظاهر داخل host للمعاينة) ويرجّع طولها بالملم */
function build(tpl, paper, id, host = null) {
  document.getElementById(id)?.remove();
  const frame = document.createElement('iframe');
  frame.id = id;
  frame.tabIndex = -1;
  if (host) {
    frame.title = 'معاينة الفاتورة';
    frame.className = 'receipt-frame';
    frame.style.width = `${paper.width}mm`;
    host.replaceChildren(frame);
  } else {
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${paper.width}mm;height:10px;border:0;visibility:hidden`;
    document.body.appendChild(frame);
  }
  const doc = frame.contentDocument;
  doc.open();
  doc.write('<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>Daily Dose</title></head><body></body></html>');
  doc.close();
  setHTML(doc.body, tpl);
  const set = paper[doc.body.querySelector('.ticket') ? 'kitchen' : 'invoice'];
  const style = doc.createElement('style');
  style.textContent = css(paper.width === 58 ? 48 : 72, set.font);
  doc.head.appendChild(style);
  // المتصفح بيتجاهل «80mm auto»، فمنقيس طول الورقة ومنحدد قياس الصفحة بالضبط
  // الورقة لازم تضل أطول من عرضها، وإلا الطابعة بتقلبها بالعرض وبتصغّر الكتابة
  const height = Math.max(set.min, paper.width + 1, Math.ceil(doc.body.getBoundingClientRect().height * 25.4 / 96) + set.extra);
  const page = doc.createElement('style');
  page.textContent = `@page { size: ${paper.width}mm ${height}mm; margin: 0; }`;
  doc.head.appendChild(page);
  return { frame, height };
}

/** معاينة الورقة على الشاشة، بنفس تنسيق الطباعة */
export function previewThermal(tpl, paper, host) {
  const { frame } = build(tpl, paper, 'print-preview', host);
  frame.style.height = `${Math.ceil(frame.contentDocument.body.getBoundingClientRect().height) + 12}px`;
}

/** طول الورقة المتوقع بلا طباعة (لصفحة الإعدادات) */
export function measureThermal(tpl, paper) {
  const { frame, height } = build(tpl, paper, 'print-measure');
  frame.remove();
  return height;
}

const queue = [];
let busy = false;

/** كل طباعة بتنطر اللي قبلها، حتى ما تضيع ورقة المطبخ لما تجي معها فاتورة أو طلب تاني */
export function printThermal(tpl) {
  queue.push(tpl);
  if (!busy) next();
}

function next() {
  const tpl = queue.shift();
  if (!tpl) { busy = false; return; }
  busy = true;
  const { frame } = build(tpl, getPaper(), 'print-frame');
  setTimeout(() => {
    try { frame.contentWindow.focus(); frame.contentWindow.print(); }   // نافذة الطباعة بتوقّف التنفيذ لحتى تتسكّر
    finally { setTimeout(next, 700); }
  }, 150);
}
