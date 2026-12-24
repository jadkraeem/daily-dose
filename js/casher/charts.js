import{html as l,fmtNum as h}from"../common.js?v=220";function r(t){if(t<=0)return 4;const e=10**Math.floor(Math.log10(t));return[1,2,2.5,4,5,10].map(a=>a*e).find(a=>a>=t)}const o=t=>t>=1e6?`${+(t/1e6).toFixed(1)}م`:t>=1e3?`${+(t/1e3).toFixed(1)}ألف`:h(t);export function columns(t,{title:e}){const a=Math.max(...t.map(s=>s.value),0);const i=r(a);const d=Math.ceil(t.length/10);const c=t.findIndex(s=>s.value===a&&a>0);return l`<div class="ch-cols" role="img" aria-label="${e}">
    <div class="ch-axis" aria-hidden="true">${[1,.5,0].map(s=>l`<span style="bottom:${s*100}%">${o(i*s)}</span>`)}</div>
    <div class="ch-plot">
      ${[1,.5].map(s=>l`<i class="ch-grid" style="bottom:${s*100}%"></i>`)}
      ${t.map((s,n)=>l`<div class="ch-col" tabindex="0" data-tip="${s.tip}">
        <div class="ch-bar" style="height:${s.value/i*100}%">${n===c?l`<b>${o(s.value)}</b>`:""}</div>
        <small>${n%d===0?s.label:""}</small></div>`)}
    </div></div>`}export function bars(t){const e=Math.max(...t.map(a=>Math.abs(a.value)),0);return l`<ul class="ch-bars">${t.map(a=>l`<li tabindex="0" data-tip="${a.tip??`${a.label}: ${a.text}`}">
    <span class="ch-label">${a.label}</span>
    <span class="ch-track"><span class="ch-fill ${a.tone??""}" style="width:${e?Math.max(a.value?1.5:0,Math.abs(a.value)/e*100):0}%"></span></span>
    <span class="ch-value num">${a.text}</span></li>`)}</ul>`}export const chartCard=(t,e,a,i,d,c=false)=>l`
  <section class="card ch-card ${c?"wide":""}">
    <h3>${t}</h3>${e?l`<p class="muted">${e}</p>`:""}
    ${d.length?l`${a}
      <details><summary>عرض الأرقام</summary><div class="table-wrap"><table class="data">
        <thead><tr>${i.map(s=>l`<th>${s}</th>`)}</tr></thead>
        <tbody>${d.map(s=>l`<tr>${s.map(n=>l`<td class="num">${n}</td>`)}</tr>`)}</tbody></table></div></details>`:l`<p class="muted ch-empty">لا توجد بيانات في هذه الفترة</p>`}
  </section>`;export function attachTips(t){const e=document.createElement("div");e.className="ch-tip hidden";e.setAttribute("role","tooltip");document.body.appendChild(e);const a=d=>{const c=d.target.closest?.("[data-tip]");if(!c){e.classList.add("hidden");return}e.textContent=c.dataset.tip;e.classList.remove("hidden");const s=(c.querySelector(".ch-bar, .ch-fill")||c).getBoundingClientRect();const n=e.offsetWidth;e.style.left=`${Math.min(innerWidth-n-8,Math.max(8,s.left+s.width/2-n/2))}px`;e.style.top=`${Math.max(8,s.top-e.offsetHeight-8)}px`};const i=()=>e.classList.add("hidden");t.addEventListener("pointerover",a);t.addEventListener("focusin",a);t.addEventListener("pointerleave",i);t.addEventListener("focusout",i);addEventListener("scroll",i,{passive:true});return()=>{e.remove();removeEventListener("scroll",i)}}
