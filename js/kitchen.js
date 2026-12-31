import{sb as v,html as i,setHTML as b,$ as c,staffGate as k,elapsed as p,minutesSince as l,fmtTime as _,soundButton as E,soundOn as L,audioReady as S,beep as O,toast as u,toastError as h,withBusy as w,ROLE_LABELS as B,themeButtonTpl as C,sectionOff as T,renderSectionOff as A,opens as R,screensTpl as q}from"./common.js?v=224";import{startOrdersFeed as M,changeStatus as x,orderPlace as $}from"./orders-feed.js?v=224";import{mountAssistant as D}from"./assistant.js?v=224";import{pinPad as F}from"./pin-pad.js?v=224";import{dutyBar as N,leave as P}from"./door.js?v=224";const m=c("#app");let r=15;let y=[];let f;const d=new Set;const z=[{key:"new",title:"جديد",action:{to:"preparing",label:"بدء التحضير",cls:"btn-gold"}},{key:"preparing",title:"قيد التحضير",action:{to:"ready",label:"جاهز ✓",cls:"btn-ok"}},{key:"ready",title:"جاهز للتسليم",action:null}];function G(t,e){const s=l(t.created_at);const a=t.status==="ready";const n=a?"":s>=r?"late":s>=r*.7?"warn":"";return i`
    <article class="order ${n} ${d.has(t.id)?"is-new":""}" data-id="${t.id}">
      <div class="order-head">
        <b>${$(t)}</b>
        <span class="muted num" style="font-size:13px">#${t.id} · ${_(t.created_at)}</span>
        <span class="timer" data-since="${a?"":t.created_at}">${a?"✓":p(t.created_at)}</span>
      </div>
      <div class="order-body">
        ${(t.order_items||[]).map(o=>i`<div class="order-line">
          <span class="q num">${o.qty}×</span>${o.item_name}
          ${o.note?i`<span class="note">✎ ${o.note}</span>`:""}</div>`)}
      </div>
      ${e.action?i`<div class="order-foot">
        <button class="btn ${e.action.cls}" data-to="${e.action.to}" type="button">${e.action.label}</button>
      </div>`:""}
    </article>`}function H(){const t=c("#board");if(!t)return;b(t,i`${z.map(e=>{const s=y.filter(a=>a.status===e.key&&(e.key!=="ready"||l(a.ready_at||a.created_at)<20));return i`<section class="k-col" data-col="${e.key}">
      <div class="k-col-head"><h2>${e.title}</h2><span class="badge num">${s.length}</span></div>
      <div class="k-col-body">${s.length?s.map(a=>G(a,e)):i`<div class="state">لا توجد طلبات</div>`}</div>
    </section>`})}`)}function j(){document.querySelectorAll(".order [data-since]").forEach(t=>{const e=t.dataset.since;if(!e)return;t.textContent=p(e);const s=l(e);const a=t.closest(".order");a.classList.toggle("late",s>=r);a.classList.toggle("warn",s<r&&s>=r*.7)})}function J(t){b(m,i`
    <header class="topbar"><div class="topbar-in">
      <span class="brand"><i class="dose" role="img" aria-label="Daily Dose"></i><small>CAFE & MORE</small></span><b>المطبخ</b>
      <span class="conn" id="conn" title="الاتصال اللحظي"></span>
      <span class="spacer"></span>
      ${C()}
      <button class="btn btn-sm" id="sound-btn" type="button">🔔 الصوت مفعّل</button>
      ${t.access?q(t,"kitchen"):i`<a class="btn btn-sm" href="casher.html">لوحة الكاشير</a>`}
      <span class="user-chip">${t.full_name} · ${B[t.role]}</span>
      <button class="btn btn-sm btn-ghost" id="logout" type="button">خروج</button>
    </div></header>
    ${N(t)}
    <main class="k-board" id="board"><div class="state" style="grid-column:1/-1"><div class="spinner"></div>جارٍ تحميل الطلبات…</div></main>`);c("#logout").onclick=()=>P();const e=c("#sound-btn");E(e);c("#board").addEventListener("click",async s=>{const a=s.target.closest("[data-to]");if(!a)return;const n=Number(a.closest("[data-id]").dataset.id);const o=a.dataset.to;await w(a,async()=>{try{await x(n,o);d.delete(n);f.patch(n,{status:o});if(o==="ready")u(`الطلب #${n} جاهز`,"success")}catch(g){h(g)}})})}k({root:m,allowed:["kitchen","manager","cashier"],open:R.kitchen,title:"👨‍🍳 دخول المطبخ",login:t=>F(t,{title:"دخول المطبخ",emailLink:true}),onReady:async t=>{if(await T(t,"kitchen")){A(m,t,"kitchen");return}J(t);const{data:e}=await v.from("settings").select("late_minutes").maybeSingle();if(e?.late_minutes)r=e.late_minutes;f=M({mode:"kitchen",onChange:(s,{newIds:a})=>{y=s;a.forEach(n=>d.add(n));if(a.length){O(3);u(a.length>1?`${a.length} طلبات جديدة`:`طلب جديد — ${$(s.find(n=>n.id===a[0])||{})}`);if(L()&&!S())u("اضغط في أي مكان ليعمل صوت التنبيه.","error");setTimeout(()=>a.forEach(n=>d.delete(n)),6e3)}H()},onConn:s=>{const a=c("#conn");if(a)a.className=`conn ${s}`},onError:h});setInterval(j,1e3);if(["kitchen","manager","cashier"].includes(t.role))D(t)}});
