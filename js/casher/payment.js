import{sb as M,html as h,setHTML as A,$ as l,$$ as D,money as r,fmtNum as R,errMsg as P,toast as F,withBusy as G,openModal as J}from"../common.js?v=220";import{orderPlace as K}from"../orders-feed.js?v=220";import{roundUp as Q,loadRoundStep as V}from"../price-round.js?v=220";import{printInvoice as W,printInvoiceOffline as X}from"./receipt.js?v=220";import{isOffline as E,isNetworkError as T,markDown as Y,enqueuePay as Z,isPaidLocally as tt}from"../offline.js?v=220";function et(t){const n=[100,500,1e3,5e3];const o=new Set([t]);n.forEach(a=>o.add(Math.ceil(t/a)*a));return[...o].filter(a=>a>=t).sort((a,u)=>a-u).slice(0,5)}const H=t=>et(t).map(n=>h`<button class="btn btn-sm" type="button" data-amt="${n}">${R(n)}</button>`);export function openPayment(t,n){return new Promise(o=>{let a="cash";let u=false;const d=Number(t.pay_discount_pct)>0;const e={on:d,pct:d?Number(t.pay_discount_pct):0,reason:d?t.pay_discount_reason||"":""};const m=Number(t.total)+(d?Number(t.pay_discount||0):0);const N=()=>e.on&&e.pct>0?m-Math.min(m,Q(m-Math.round(m*e.pct/100))):0;V(M);const x=()=>m-N();const c=J(`تحصيل — طلب #${t.id}`,h`
      <p class="muted" style="text-align:center">${K(t)}</p>
      <div class="pay-total num" data-total>${r(t.total)}</div>
      <p class="pay-was muted num hidden" data-was></p>
      <div class="pay-disc">
        <button class="link-btn" type="button" data-disc-open>+ إضافة خصم على الفاتورة</button>
        <div class="pay-disc-box hidden" data-disc-box>
          <div class="pay-quick">${[5,10,15,20,25,50].map(s=>h`<button class="btn btn-sm" type="button" data-pct="${s}">${s}%</button>`)}</div>
          <div class="row">
            <div class="field" style="flex:0 0 110px"><label for="pay-pct">النسبة %</label><input class="input num" id="pay-pct" type="number" min="1" max="90" step="1" inputmode="numeric" value="${d?e.pct:""}"></div>
            <div class="field" style="flex:1"><label for="pay-reason">سبب الخصم</label><input class="input" id="pay-reason" maxlength="120" placeholder="مثلاً: زبون دائم، جائزة عجلة الحظ" value="${e.reason}"></div>
          </div>
          <button class="link-btn" type="button" data-disc-close>إلغاء الخصم</button>
        </div>
      </div>
      ${!n.shift?h`<p class="form-error" style="text-align:center">لا توجد وردية مفتوحة. افتح وردية أولاً من "الوردية والصندوق".</p>`:""}
      <div style="text-align:center;margin-bottom:14px">
        <div class="seg" role="radiogroup" aria-label="طريقة الدفع">
          <button type="button" class="on" data-method="cash">💵 كاش</button>
          <button type="button" data-method="card">💳 بطاقة</button>
        </div>
      </div>
      <div data-cash>
        <div class="field"><label for="pay-recv">المبلغ المستلم من الزبون</label>
          <input class="input num" id="pay-recv" type="number" min="0" step="1" inputmode="numeric" value="${t.total}"></div>
        <div class="pay-quick" data-quick>${H(m)}</div>
        <div class="pay-change num" data-change>الباقي للزبون: ${r(0)}</div>
      </div>
      <p class="form-error" data-err></p>
      <div class="row">
        <button class="btn btn-gold" data-confirm type="button" style="flex:1;min-height:50px;font-size:16px" ${n.shift?"":h`disabled`}>تأكيد الدفع ✓</button>
        <button class="btn" data-close type="button">إلغاء</button>
      </div>`);const g=l("#pay-recv",c.body);const S=l("[data-change]",c.body);const B=l("[data-disc-box]",c.body),U=l("[data-disc-open]",c.body);const $=l("#pay-pct",c.body),k=l("#pay-reason",c.body);const w=()=>{B.classList.toggle("hidden",!e.on);U.classList.toggle("hidden",e.on);D("[data-pct]",c.body).forEach(b=>b.classList.toggle("on",Number(b.dataset.pct)===e.pct));l("[data-total]",c.body).textContent=r(x());const s=l("[data-was]",c.body);s.classList.toggle("hidden",!N());s.textContent=N()?`قبل الخصم ${r(m)} · خصم ${e.pct}%: − ${r(N())}`:"";A(l("[data-quick]",c.body),H(x()));g.value=x();C()};$.addEventListener("input",()=>{e.pct=Math.min(90,Math.max(0,Math.trunc(Number($.value)||0)));w()});k.addEventListener("input",()=>{e.reason=k.value});const C=()=>{const s=Number(g.value||0)-x();S.textContent=s>=0?`الباقي للزبون: ${r(s)}`:`ناقص: ${r(-s)}`;S.classList.toggle("bad",s<0)};if(d)w();else C();g.addEventListener("input",C);g.select();c.body.addEventListener("click",async s=>{const b=s.target.closest("[data-method]");if(b){a=b.dataset.method;D("[data-method]",c.body).forEach(y=>y.classList.toggle("on",y===b));l("[data-cash]",c.body).classList.toggle("hidden",a!=="cash");return}if(s.target.closest("[data-disc-open]")){e.on=true;w();$.focus();return}if(s.target.closest("[data-disc-close]")){e.on=false;e.pct=0;$.value="";w();return}const I=s.target.closest("[data-pct]");if(I){e.pct=Number(I.dataset.pct);$.value=e.pct;w();return}const O=s.target.closest("[data-amt]");if(O){g.value=O.dataset.amt;C();return}const q=s.target.closest("[data-confirm]");if(!q)return;const p=l("[data-err]",c.body);p.textContent="";const _=a==="cash"?Number(g.value||0):null;const v=e.on&&e.pct>0;if(v&&e.reason.trim().length<3){p.textContent="اكتب سبب الخصم.";k.focus();return}const z=d&&v&&e.pct===Number(t.pay_discount_pct);if(v&&!z||d&&!v){if(typeof t.id!=="number"||E()){p.textContent="تغيير الخصم على الفاتورة يحتاج إلى الإنترنت.";return}}if(a==="cash"&&(!Number.isInteger(_)||_<x())){p.textContent="المبلغ المستلم أقل من الإجمالي.";return}await G(q,async()=>{const y=typeof t.id!=="number";if(tt(y?t.ref:t.id)){p.textContent="حُصّل هذا الطلب على هذا الجهاز، وهو بانتظار الرفع.";return}let i=null,f=null;if(!y&&!E()&&d&&!v){const L=await M.rpc("set_order_discount",{p_order_id:t.id,p_pct:0});if(L.error){p.textContent=P(L.error);return}Object.assign(t,{total:m,pay_discount:0,pay_discount_pct:null,pay_discount_reason:null})}if(!y&&!E()){({data:i,error:f}=await M.rpc("pay_order",v?{p_order_id:t.id,p_method:a,p_received:_,p_pct:e.pct,p_reason:e.reason.trim()}:{p_order_id:t.id,p_method:a,p_received:_}));if(f&&v&&T(f)){p.textContent="انقطع الإنترنت: الخصم يحتاج إلى الإنترنت. يرجى المحاولة مرة أخرى.";return}if(f&&T(f)){Y(true);f=null;i=null}else if(f){p.textContent=P(f);return}}if(!i){const L=a==="cash"?_:Number(t.total);try{Z({ref:crypto.randomUUID(),order_id:y?null:t.id,order_ref:y?t.ref:null,no:String(t.id),method:a,received:a==="cash"?_:null,total:Number(t.total),at:new Date().toISOString()})}catch{p.textContent="تعذّر حفظ الدفعة على هذا الجهاز. يرجى تسجيلها على ورقة.";return}i={order_id:t.id,total:Number(t.total),received:L,change:L-Number(t.total),method:a,offline:true}}u=true;if(i.discount)Object.assign(t,{total:i.total,pay_discount:i.discount,pay_discount_pct:i.pct,pay_discount_reason:e.reason.trim()});if(typeof t.id==="number")n.feed?.patch(t.id,{paid_at:new Date().toISOString(),payment_method:a,amount_received:i.received,change_due:i.change,...i.discount?{total:i.total,pay_discount:i.discount,pay_discount_pct:i.pct,pay_discount_reason:e.reason.trim()}:{}});n.refreshShift?.();nt(c,t,i,n);j(t,i,n);o(i)})});new MutationObserver((s,b)=>{if(!c.root.isConnected){b.disconnect();if(!u)o(null)}}).observe(document.body,{childList:true})})}const j=(t,n,o)=>{const a=typeof t.id==="number"&&o.feed?.get(t.id)||t;const u={...a,...n.discount?{total:n.total,pay_discount:n.discount,pay_discount_pct:n.pct}:{},payment_method:n.method,amount_received:n.received,change_due:n.change};if(n.offline)return X(u,o);return W(u,o)};function nt(t,n,o,a){const u=t.body;u.innerHTML="";const d=document.createElement("div");d.style.textAlign="center";d.innerHTML=h`
    <div style="font-size:46px">✅</div>
    <h3 style="margin:6px 0">تم الدفع</h3>
    ${o.offline?h`<p class="badge badge-warn" style="margin-bottom:6px">💾 محفوظ على الجهاز، ويُرفع عند عودة الإنترنت</p>`:""}
    <p class="muted">${o.method==="cash"?"كاش":"بطاقة"} · ${r(o.total)}</p>
    ${o.method==="cash"&&o.change>0?h`<div class="pay-change num">أعطِ الزبون الباقي: ${r(o.change)}</div>`:""}
    <div class="row" style="justify-content:center;margin-top:12px">
      <button class="btn" data-print type="button">🖨 إعادة طباعة الفاتورة</button>
      <button class="btn btn-gold" data-close type="button">تم</button>
    </div>`.toString();u.appendChild(d);l("[data-print]",d).onclick=()=>j(n,o,a);F(`تم تحصيل الطلب #${n.id}`,"success")}
