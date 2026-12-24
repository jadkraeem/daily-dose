import{sb as _,html as s,money as i,fmtNum as r,fmtDateTime as l,fmtTime as x,toast as u,errMsg as f}from"../common.js?v=220";import{orderPlace as y}from"../orders-feed.js?v=220";import{printThermal as m}from"./thermal.js?v=220";import{logPrint as $}from"./printlog.js?v=220";const N={cash:"كاش",card:"بطاقة"};export function groupLines(t){const n=new Map;(t||[]).forEach(e=>{const p=`${e.item_id??e.item_name}|${e.unit_price??""}|${e.unit_discount??0}`;const c=n.get(p);if(!c){n.set(p,{...e,qty:Number(e.qty),line_total:Number(e.line_total||0),notes:e.note?[e.note]:[]});return}c.qty+=Number(e.qty);c.line_total+=Number(e.line_total||0);if(e.note&&!c.notes.includes(e.note))c.notes.push(e.note)});return[...n.values()].map(e=>({...e,note:e.notes.join(" · ")||null}))}const T=t=>t.unit_price!=null?Number(t.unit_price):Math.round(Number(t.line_total||0)/Math.max(1,Number(t.qty)));export function pricedLines(t){const n=Number(t.pay_discount)||0,e=n>0?Number(t.total)/(Number(t.total)+n):1;let p=0,c=0;return groupLines(t.order_items).map(a=>{const d=T(a),h=Number(a.qty);p+=(d-Number(a.unit_discount||0))*h*e;const o=Math.round(p)-c;c+=o;return{...a,was:d,unit:Math.round(o/Math.max(1,h)),sum:o}})}const g=(t,n)=>`${Math.round(Number(t)/Math.max(1,Number(n))*1e3)/10}%`;const b=(t,n)=>t>n?s`<del>${r(t)}</del>`:"";export const RECEIPT_STYLES={classic:"الكلاسيكي",lines:"خطوط عريضة",boxed:"إطارات",simple:"بسيط"};export const RECEIPT_DISC={same:"في العمود نفسه (الأصلي مشطوب)",col:"في عمود ثالث «بعد الخصم»"};export const RECEIPT_DEFAULT={style:"classic",title:"",titleSize:"normal",header:"",footer:"شكراً لزيارتكم ديلي دوز!",footer2:"",cup:true,address:true,phone:true,price:true,count:true,totalDark:false,disc:"same"};export function receiptDesign(t){const n={...RECEIPT_DEFAULT};Object.keys(n).forEach(e=>{if(typeof t?.[e]===typeof n[e])n[e]=t[e]});if(!RECEIPT_STYLES[n.style])n.style="classic";if(!RECEIPT_DISC[n.disc])n.disc="same";if(n.titleSize!=="big")n.titleSize="normal";return n}const v=(t,n)=>String(t||"").split("\n").map(e=>e.trim()).filter(Boolean).map(e=>s`<div class="${n}">${e}</div>`);export function receiptTpl(t,n){const e=receiptDesign(n?.receipt);const p=pricedLines(t);const c=e.price&&e.disc==="col"&&p.some(a=>a.was>a.unit);return s`<div class="receipt st-${e.style} ${e.totalDark?"total-dark":""}">
    <h1 class="${e.titleSize==="big"?"huge":""}">${e.title||n?.cafe_name||"Daily Dose"}${e.cup?" ☕":""}</h1>
    ${e.address&&n?.address?s`<div class="center small">${n.address}</div>`:""}
    ${e.phone&&n?.phone?s`<div class="center small">${n.phone}</div>`:""}
    ${v(e.header,"center head-note")}
    <div class="big place">${y(t)}</div>
    <div class="center small">فاتورة #${t.id} · ${l(t.created_at)}</div>
    ${t.customer_phone?s`<div class="center small">${t.customer_phone}</div>`:""}
    ${t.customer_place?s`<div class="center small">العنوان: ${t.customer_place}</div>`:""}
    <hr>
    <table class="items">
      <thead><tr><th>الصنف</th>${e.price?s`<th>السعر</th>`:""}${c?s`<th>بعد الخصم</th>`:""}<th>العدد</th><th>الإجمالي</th></tr></thead>
      <tbody>${p.map(a=>s`<tr>
        <td>${a.item_name}${a.note?s`<div class="note">✎ ${a.note}</div>`:""}</td>
        ${e.price?s`<td class="n">${c?r(a.was):s`${b(a.was,a.unit)}${r(a.unit)}`}</td>`:""}${c?s`<td class="n">${r(a.unit)}</td>`:""}<td class="n">${a.qty}</td><td class="n">${e.price?"":b(a.was*Number(a.qty),a.sum)}${r(a.sum)}</td></tr>`)}</tbody>
    </table>
    <hr>
    ${e.count?s`<div class="line"><span>عدد القطع</span><span>${(t.order_items||[]).reduce((a,d)=>a+Number(d.qty),0)}</span></div>`:""}
    ${t.discount||t.service||t.tax?s`<div class="line"><span>${t.discount?"المجموع قبل الخصم":"المجموع"}</span><span>${i(t.subtotal)}</span></div>`:""}
    ${t.discount?s`<div class="line"><span>الخصم</span><span>(${g(t.discount,t.subtotal)}) − ${i(t.discount)}</span></div>`:""}
    ${t.service?s`<div class="line"><span>الخدمة</span><span>${i(t.service)}</span></div>`:""}
    ${t.tax?s`<div class="line"><span>الضريبة</span><span>${i(t.tax)}</span></div>`:""}
    ${Number(t.pay_discount)>0?s`<div class="line"><span>قبل خصم الفاتورة</span><span>${i(Number(t.total)+Number(t.pay_discount))}</span></div>
      <div class="line"><span>خصم الفاتورة</span><span>(${t.pay_discount_pct}%) − ${i(t.pay_discount)}</span></div>`:""}
    <div class="line total"><span>إجمالي الفاتورة</span><span>${i(t.total)}</span></div>
    ${t.payment_method?s`
      <div class="line"><span>الدفع</span><span>${N[t.payment_method]}</span></div>
      ${t.payment_method==="cash"?s`
        <div class="line"><span>المستلم</span><span>${i(t.amount_received)}</span></div>
        <div class="line"><span>الباقي</span><span>${i(t.change_due)}</span></div>`:""}`:s`<div class="line"><span>الحالة</span><span>غير مدفوع</span></div>`}
    ${e.footer.trim()||e.footer2.trim()?s`<div class="end">${v(e.footer,"thanks")}${v(e.footer2,"small")}</div>`:""}
  </div>`}export function kitchenTpl(t){return s`<div class="ticket">
    <div class="big">${y(t)}</div>
    <div class="center small">ورقة المطبخ · طلب #${t.id} · ${x(t.created_at)}</div>
    <hr>
    ${(t.order_items||[]).map(n=>s`<div class="item">${n.qty}× ${n.item_name}
      ${n.note?s`<div class="note">✎ ${n.note}</div>`:""}</div>`)}
  </div>`}export const shiftTpl=t=>s`<div class="receipt">
    <h1>تقرير وردية #${t.id}</h1>
    <div class="line"><span>الفتح</span><span>${l(t.opened_at)}</span></div>
    <div class="line"><span>الإغلاق</span><span>${t.closed_at?l(t.closed_at):"—"}</span></div>
    <hr>
    <div class="line"><span>بداية الصندوق</span><span>${i(t.opening_cash)}</span></div>
    <div class="line"><span>مبيعات كاش</span><span>${i(t.cash_sales)}</span></div>
    <div class="line"><span>مبيعات بطاقة</span><span>${i(t.card_sales)}</span></div>
    <div class="line"><span>مصاريف من الصندوق</span><span>${i(t.cash_expenses)}</span></div>
    ${t.other_in?s`<div class="line"><span>عربون الطلبات المسبقة</span><span>${i(t.other_in)}</span></div>`:""}
    <hr>
    <div class="line"><span>المتوقع</span><span>${i(t.expected_cash)}</span></div>
    <div class="line"><span>المعدود</span><span>${t.counted_cash!=null?i(t.counted_cash):"—"}</span></div>
    <div class="line total"><span>الفرق</span><span>${t.difference!=null?i(t.difference):"—"}</span></div>
    ${t.note?s`<p>ملاحظة: ${t.note}</p>`:""}
  </div>`;export function printTicket(t){m(kitchenTpl(t));$("kitchen",t)}export async function printKitchen(t,n,{print:e=true}={}){if(e)printTicket(t);if(typeof t.id!=="number")return null;const{data:p,error:c}=await _.rpc("mark_ticket",{p_order_id:t.id});if(c){if(c.code!=="PGRST202")u(f(c),"error");return null}n.feed?.patch(t.id,{ticket_at:new Date().toISOString()});if(p.merged){u(`أُضيف إلى طلب الطاولة #${p.order_id}: فاتورة واحدة`,"success",6e3);await n.feed?.reload()}return p}export async function printInvoice(t,n){const{error:e}=await _.rpc("mark_printed",{p_order_id:t.id});if(e){u(f(e),"error");return}n.feed?.patch(t.id,{printed_at:new Date().toISOString()});m(receiptTpl(t,n.settings));$("invoice",t)}export function printInvoiceOffline(t,n){m(receiptTpl(t,n.settings));$("invoice",t,{offline:true})}
