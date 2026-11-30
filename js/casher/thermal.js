// طباعة الطابعة الحرارية (TYSSO PRP-300): ورق 80mm، محتوى 72mm، بلا هوامش.
// الفاتورة بتنطبع من إطار مخفي معزول عن تنسيقات اللوحة، حتى ما تطلع خلفية أو صفحة فاضية.
import { setHTML } from '../common.js';

const CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: #fff; color: #000; }
  body { width: 72mm; margin: 0 auto; padding: 2mm 0 4mm; display: flow-root; font-family: Tahoma, Arial, sans-serif; font-size: 14px; line-height: 1.55; overflow-wrap: anywhere; }
  h1 { font-size: 24px; text-align: center; }
  .center { text-align: center; }
  .small { font-size: 12px; }
  .big { text-align: center; font-size: 22px; font-weight: bold; margin-top: 2mm; }
  hr { border: 0; border-top: 1px dashed #000; margin: 2.5mm 0; }
  .line { display: flex; justify-content: space-between; gap: 3mm; padding: .6mm 0; }
  .line span:last-child { white-space: nowrap; }
  .item b { font-size: 15px; }
  .note { font-size: 13px; padding-inline-start: 4mm; }
  .total { font-size: 19px; font-weight: bold; }
  .ticket .item { font-size: 18px; font-weight: bold; padding: 1mm 0; }
  .ticket .note { font-size: 15px; }
  .end { text-align: center; margin-top: 3mm; padding-top: 2mm; border-top: 1px dashed #000; }
`;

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
  document.getElementById('print-frame')?.remove();
  const frame = document.createElement('iframe');
  frame.id = 'print-frame';
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:80mm;height:10px;border:0;visibility:hidden';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write('<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>Daily Dose</title></head><body></body></html>');
  doc.close();
  const style = doc.createElement('style');
  style.textContent = CSS;
  doc.head.appendChild(style);
  setHTML(doc.body, tpl);
  // المتصفح بيتجاهل «80mm auto»، فمنقيس طول الفاتورة ومنحدد قياس الصفحة بالضبط
  const height = Math.max(81, Math.ceil(doc.body.getBoundingClientRect().height * 25.4 / 96) + 4);
  const page = doc.createElement('style');
  page.textContent = `@page { size: 80mm ${height}mm; margin: 0; }`;
  doc.head.appendChild(page);
  setTimeout(() => {
    try { frame.contentWindow.focus(); frame.contentWindow.print(); }   // نافذة الطباعة بتوقّف التنفيذ لحتى تتسكّر
    finally { setTimeout(next, 700); }
  }, 150);
}
