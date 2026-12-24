import{setHTML as g}from"../common.js?v=220";const h="ddpro-paper";export const PAPER_DEFAULT={width:80,kitchen:{font:120,min:81,extra:2},invoice:{font:100,min:81,extra:4}};export const LIMITS={font:[70,150],min:[59,300],extra:[0,40]};const f=(e,[i,t],n)=>Number.isFinite(Number(e))&&e!==""&&e!==null?Math.min(t,Math.max(i,Math.round(Number(e)))):n;export function cleanPaper(e){const i=t=>Object.fromEntries(Object.entries(LIMITS).map(([n,o])=>[n,f(e?.[t]?.[n],o,PAPER_DEFAULT[t][n])]));return{width:Number(e?.width)===58?58:80,kitchen:i("kitchen"),invoice:i("invoice")}}export function getPaper(){try{return cleanPaper(JSON.parse(localStorage.getItem(h)||"null"))}catch{return cleanPaper(null)}}export const setPaper=e=>localStorage.setItem(h,JSON.stringify(cleanPaper(e)));const u=(e,i)=>{const t=n=>`${Math.round(n*i*10)/1e3}px`;return`
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: #fff; color: #000; }
  body { width: ${e}mm; margin: 0 auto; padding: 1mm 0; display: flow-root; font-family: Tahoma, Arial, sans-serif; font-size: ${t(14)}; line-height: 1.5; overflow-wrap: anywhere; }
  h1 { font-size: ${t(24)}; text-align: center; }
  .center { text-align: center; }
  .small { font-size: ${t(12)}; }
  .big { text-align: center; font-size: ${t(22)}; font-weight: bold; }
  hr { border: 0; border-top: 1px dashed #000; margin: 2mm 0; }
  .line { display: flex; justify-content: space-between; gap: 3mm; padding: .6mm 0; }
  .line span:last-child { white-space: nowrap; }
  .item b { font-size: ${t(15)}; }
  .note { font-size: ${t(13)}; padding-inline-start: 4mm; }
  .total { font-size: ${t(19)}; font-weight: bold; }
  .items { width: 100%; border-collapse: collapse; }
  .items th { font-size: ${t(12)}; font-weight: bold; border-bottom: 1px solid #000; padding: .4mm .8mm; text-align: center; }
  .items th:first-child, .items td:first-child { text-align: start; padding-inline-start: 0; }
  .items td { padding: .8mm .8mm; vertical-align: top; border-bottom: 1px dotted #000; }
  .items td.n { text-align: center; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .items td.n:last-child { font-weight: bold; padding-inline-end: 0; }
  .items tr:last-child td { border-bottom: 0; }
  .items del { display: block; font-size: ${t(12)}; font-weight: normal; text-decoration: line-through; text-decoration-thickness: 1.5px; }
  .items .note { padding-inline-start: 0; }
  .ticket { line-height: 1.35; }
  .ticket hr { margin: 1mm 0; }
  .ticket .item { font-size: ${t(17)}; font-weight: bold; padding: .4mm 0; }
  .ticket .note { font-size: ${t(14)}; }
  .end { text-align: center; margin-top: 3mm; padding-top: 2mm; border-top: 1px dashed #000; }
  .receipt h1.huge { font-size: ${t(31)}; line-height: 1.3; }
  .head-note { font-size: ${t(13)}; font-weight: bold; margin-top: 1mm; }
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
`};function m(e,i,t,n=null){document.getElementById(t)?.remove();const o=document.createElement("iframe");o.id=t;o.tabIndex=-1;if(n){o.title="معاينة الفاتورة";o.className="receipt-frame";o.style.width=`${i.width}mm`;n.replaceChildren(o)}else{o.setAttribute("aria-hidden","true");o.style.cssText=`position:fixed;left:-10000px;top:0;width:${i.width}mm;height:10px;border:0;visibility:hidden`;document.body.appendChild(o)}const r=o.contentDocument;r.open();r.write('<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>Daily Dose</title></head><body></body></html>');r.close();g(r.body,e);const d=i[r.body.querySelector(".ticket")?"kitchen":"invoice"];const a=r.createElement("style");a.textContent=u(i.width===58?48:72,d.font);r.head.appendChild(a);const l=Math.max(d.min,i.width+1,Math.ceil(r.body.getBoundingClientRect().height*25.4/96)+d.extra);const c=r.createElement("style");c.textContent=`@page { size: ${i.width}mm ${l}mm; margin: 0; }`;r.head.appendChild(c);return{frame:o,height:l}}export function previewThermal(e,i,t){const{frame:n}=m(e,i,"print-preview",t);n.style.height=`${Math.ceil(n.contentDocument.body.getBoundingClientRect().height)+12}px`}export function measureThermal(e,i){const{frame:t,height:n}=m(e,i,"print-measure");t.remove();return n}const p=[];let s=false;export function printThermal(e){p.push(e);if(!s)b()}function b(){const e=p.shift();if(!e){s=false;return}s=true;const{frame:i}=m(e,getPaper(),"print-frame");setTimeout(()=>{try{i.contentWindow.focus();i.contentWindow.print()}finally{setTimeout(b,700)}},150)}
