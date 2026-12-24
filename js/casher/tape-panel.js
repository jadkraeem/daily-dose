import{sb as v,html as u,setHTML as f,$ as n,errMsg as y,toast as g,withBusy as $}from"../common.js?v=220";export function mountTapePanel(a){const r=window.DDTape;let e=r.DEFAULT;const p=(t,s,c,d)=>u`<div class="field"><label for="tp-${t}">${s} <b class="num" data-v="${t}"></b></label>
    <input id="tp-${t}" type="range" min="${c}" max="${d}" step="1" data-k="${t}" style="width:100%"></div>`;f(a,u`
    <div class="card section tape-panel">
      <h3 style="font-size:17px;margin-bottom:4px">🎗️ شريط الإعلانات بالمنيو</h3>
      <p class="muted" style="font-size:13px;margin-bottom:10px">تظهر العروض والفعاليات داخل هذا الشريط. غيّر شكله واضغط «حفظ ونشر».</p>
      <div class="tp-prev" aria-hidden="true"><div class="tp-tape"><div class="tp-track"></div></div></div>
      <div class="tp-grid">
        ${p("tape_speed","السرعة",1,10)}${p("tape_bright","الإضاءة",-30,30)}${p("tape_glow","التوهّج",0,100)}
      </div>
      <div class="tp-colors" role="group" aria-label="لون الشريط">
        ${r.PRESETS.map(([t,s])=>u`<button type="button" class="tp-sw" data-c="${s}" title="${t}" aria-label="${t}"></button>`)}
        <label class="tp-custom">لون خاص <input type="color" data-custom></label>
      </div>
      <div class="row" style="margin-top:12px"><button type="button" class="btn btn-gold" data-save>حفظ ونشر</button>
        <button type="button" class="btn btn-ghost" data-reset>الافتراضي</button></div>
    </div>`);const m=n(".tp-tape",a),b=n(".tp-track",a);const o=["Daily Dose","عرض اليوم","CAFE & MORE","فعالية الخميس"];b.append(...[...o,...o,...o,...o].map(t=>Object.assign(document.createElement("span"),{textContent:t})));a.querySelectorAll(".tp-sw").forEach(t=>{t.style.background=t.dataset.c});function l(){e=r.clean(e);a.querySelectorAll("[data-k]").forEach(t=>{t.value=e[t.dataset.k]});n('[data-v="tape_speed"]',a).textContent=`${e.tape_speed} / 10`;n('[data-v="tape_bright"]',a).textContent=`${e.tape_bright>0?"+":""}${e.tape_bright}`;n('[data-v="tape_glow"]',a).textContent=`${e.tape_glow}%`;a.querySelectorAll(".tp-sw").forEach(t=>{const s=t.dataset.c===e.tape_color;t.classList.toggle("on",s);t.setAttribute("aria-pressed",s)});n("[data-custom]",a).value=e.tape_color;r.apply(m,b,e)}a.addEventListener("input",t=>{if(t.target.dataset.k)e={...e,[t.target.dataset.k]:Number(t.target.value)};else if(t.target.matches("[data-custom]"))e={...e,tape_color:t.target.value};else return;l()});a.addEventListener("click",async t=>{const s=t.target.closest(".tp-sw");if(s){e={...e,tape_color:s.dataset.c};l();return}if(t.target.closest("[data-reset]")){e=r.DEFAULT;l();g("عاد الشكل الافتراضي في المعاينة. اضغط «حفظ ونشر».");return}const c=t.target.closest("[data-save]");if(!c)return;await $(c,async()=>{const{data:d,error:i}=await v.from("menu_style").update(r.clean(e)).eq("id",1).select("id");if(i||!d?.length){g(i?y(i):"لم يُحفظ. يرجى المحاولة مرة أخرى.","error");return}g("حُفظ وظهر في المنيو","success")})});l();document.fonts?.ready.then(l);v.from("menu_style").select("*").maybeSingle().then(({data:t})=>{if(t){e=t;l()}})}
