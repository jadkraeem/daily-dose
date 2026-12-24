import{sb as b,html as l,setHTML as w,$ as p,toast as u,errMsg as h,withBusy as k,openModal as x,fmtDateTime as f,fmtNum as _}from"../common.js?v=220";import{isOffline as y}from"../offline.js?v=220";const g="استرجاع";const $={menu_items:"الأصناف",categories:"الأقسام",orders:"الطلبات",shifts:"الورديات",expenses:"المصاريف",employees:"الموظفون",salary_payments:"دفعات الرواتب",ingredients:"المواد",loyalty_cards:"بطاقات الولاء",credit_customers:"زبائن الديون",suppliers:"الموردون",preorders:"الطلبات المسبقة",table_reservations:"الحجوزات",offers:"العروض",events:"الفعاليات"};function v(n,o,d,c){const{body:t}=x(n,l`
    <form data-restore novalidate>
      <p>البيانات كما كانت في <b>${f(o)}</b>:</p>
      <div class="table-wrap" style="margin-block:10px"><table class="data"><tbody>
        ${Object.entries($).filter(([r])=>d[r]>0).map(([r,i])=>l`<tr><td>${i}</td><td class="num">${_(d[r])}</td></tr>`)}</tbody></table></div>
      <p class="badge-warn" style="padding:10px 12px;border-radius:var(--r-sm);margin-bottom:12px">سيُحذف كل ما سُجّل بعد هذا التاريخ من طلبات ومصاريف وتعديلات. لا تتغيّر الحسابات والصلاحيات.</p>
      <div class="field"><label for="rs-word">للتأكيد اكتب كلمة «${g}»</label><input class="input" id="rs-word" autocomplete="off"></div>
      <div class="row" style="gap:8px"><button class="btn btn-danger" type="submit" disabled>استرجاع البيانات</button>
        <button class="btn" data-close type="button">إلغاء</button></div>
    </form>`);const a=p("[data-restore]",t),s=p("#rs-word",t),e=p("[type=submit]",t);s.addEventListener("input",()=>{e.disabled=s.value.trim()!==g});a.addEventListener("submit",r=>{r.preventDefault();if(e.disabled)return;if(y()){u("الاسترجاع يحتاج إلى الإنترنت.","error");return}k(e,async()=>{const{error:i}=await c();if(i){u(h(i),"error",7e3);return}u("تم الاسترجاع. جارٍ إعادة فتح الصفحة…","success");setTimeout(()=>location.reload(),1200)})})}export async function mountRestore(n){let o=[];const d=()=>w(n,l`
    <section class="card" style="margin-top:14px">
      <h3 style="margin-bottom:6px">استرجاع نسخة</h3>
      <p class="muted" style="margin-bottom:10px">تعود البيانات كما كانت وقت النسخة، ويُحذف ما سُجّل بعدها. قبل كل استرجاع يُحفظ الوضع الحالي تلقائياً لتتمكن من التراجع.</p>
      <input type="file" accept=".json,application/json" data-rs-file hidden aria-label="ملف النسخة">
      <button class="btn" data-rs-pick type="button">اختيار ملف النسخة</button>
      ${o.length?l`<h4 style="margin-block:14px 6px">محفوظ قبل آخر استرجاع</h4>
        ${o.map(t=>l`<div class="row" style="gap:8px;justify-content:space-between;flex-wrap:wrap;padding-block:6px">
          <span>${f(t.at)} <small class="muted">${t.by_name}</small></span><button class="btn" data-rs-undo="${t.id}" type="button">تراجع إلى هذا الوضع</button></div>`)}`:""}
    </section>`);d();n.addEventListener("click",t=>{if(t.target.closest("[data-rs-pick]")){p("[data-rs-file]",n).click();return}const a=o.find(s=>String(s.id)===t.target.closest("[data-rs-undo]")?.dataset.rsUndo);if(a)v("التراجع إلى وضع سابق",a.at,a.counts,()=>b.rpc("backup_undo",{p_point:a.id}))});n.addEventListener("change",async t=>{const a=t.target.closest("[data-rs-file]"),s=a?.files[0];if(!s)return;a.value="";let e=null;try{e=JSON.parse(await s.text())}catch{}if(e?.format!=="dailydose-backup"||!e.tables||!e.created_at){u("هذا ليس ملف نسخة احتياطية من هذا النظام.","error");return}const r=Object.fromEntries(Object.entries(e.tables).map(([i,m])=>[i,Array.isArray(m)?m.length:0]));v("استرجاع نسخة من ملف",e.created_at,r,()=>b.rpc("backup_restore",{p_data:e}))});if(y())return;const{data:c}=await b.rpc("backup_points");if(c?.length){o=c;d()}}
