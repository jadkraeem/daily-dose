import{sb as g,html as r,setHTML as $,$ as l,$$ as D,fmtNum as j,addDays as v,dayStart as z,downloadCSV as B,toast as x,fmtDateTime as O,openModal as F,errMsg as H,withBusy as P,confirmDialog as R}from"../common.js?v=220";import{loadingTpl as G,errorTpl as J,emptyTpl as C}from"./util.js?v=220";import{presetRange as M,rangeBarTpl as K}from"./reports.js?v=220";export function mount(u,_){let h="today";let[m,p]=M(h);let b=[];let N=[];let k=[];const i=()=>Array.isArray(_.settings?.stock_counters)?_.settings.stock_counters:[];async function f(){$(u,r`${K(h,m,p)}<div id="s-body">${G("جارٍ إعداد الجرد…")}</div>`);const[a,e,d]=await Promise.all([g.rpc("report_inventory",{p_from:z(m).toISOString(),p_to:z(p).toISOString()}),g.from("categories").select("id, name").order("sort").order("id"),g.from("menu_items").select("id, name, category_id").order("sort").order("id")]);const{data:o,error:t}=a;N=e.data||[];k=d.data||[];const n=l("#s-body",u);if(!n)return;if(t){$(n,J(t));return}b=o;w(n)}function w(a){const e=b.filter(t=>t.track_stock);const d=b.filter(t=>!t.track_stock&&t.sold_qty>0);const o=`${m} → ${v(p,-1)}`;if(!b.length){$(a,C("لا توجد أصناف"));return}$(a,r`
      <div class="page-head">
        <h2>الجرد <span class="muted num" style="font-size:14px">${o}</span></h2>
        <div class="row no-print">
          <button class="btn btn-sm" data-csv type="button">⬇ تصدير CSV</button>
          <button class="btn btn-sm" data-print type="button">🖨 طباعة</button>
        </div>
      </div>
      <p class="print-only">Daily Dose — تقرير جرد ${o} — طُبع في ${O(new Date)}</p>

      <div class="section"><div class="row" style="justify-content:space-between;margin-bottom:8px"><h3>🧮 خانات الجرد</h3>
        <button class="btn btn-sm no-print" data-counter-new type="button">+ خانة جديدة</button></div>
        ${i().length?r`<div class="counter-grid">${i().map((t,n)=>{const s=I(t);return r`<article class="card counter-card" data-counter="${n}">
            <small class="muted">${t.name}</small><b class="num">${j(s.qty)}</b>
            <small class="muted">${s.items} صنف${s.top?` · الأكثر: ${s.top}`:""}</small>
            <div class="row no-print" style="gap:6px;margin-top:6px"><button class="btn btn-sm" data-counter-edit type="button">تعديل</button>
            <button class="btn btn-sm btn-ghost" data-counter-del type="button">حذف</button></div></article>`})}</div>`:r`<p class="muted">أنشئ خانة لكل ما تريد عدّه خلال الفترة، مثل «الأراكيل» (القسم كلّه) أو «القهوة التركية» (أصناف تختارها).</p>`}
      </div>

      <div class="section"><h3>الأصناف المتتبَّعة</h3>
        ${e.length?r`<div class="table-wrap"><table class="data">
          <thead><tr><th>الصنف</th><th>القسم</th><th>رصيد البداية</th><th>+ توريد</th><th>− مبيع</th><th>− تالف</th><th>± تصحيح</th><th>+ مرتجع</th><th>رصيد النهاية</th><th>الحالي</th></tr></thead>
          <tbody>${e.map(t=>r`<tr>
            <td><b>${t.name}</b></td><td>${t.category}</td>
            <td class="num">${t.opening_qty}</td><td class="num">${t.restocked||""}</td><td class="num">${t.sold_qty||""}</td>
            <td class="num">${t.wasted||""}</td><td class="num">${t.adjusted||""}</td><td class="num">${t.returned||""}</td>
            <td class="num"><b>${t.closing_qty}</b></td>
            <td class="num"><span class="badge ${t.current_qty<=0?"badge-danger":t.current_qty<=t.low_stock_threshold?"badge-warn":""}">${t.current_qty}</span></td>
          </tr>`)}</tbody></table></div>`:C("لا توجد أصناف متتبَّعة","فعّل تتبّع المخزون من تبويب المنيو.")}
      </div>

      <div class="section"><h3>مبيعات الأصناف غير المتتبَّعة</h3>
        ${d.length?r`<div class="table-wrap"><table class="data">
          <thead><tr><th>الصنف</th><th>القسم</th><th>الكمية المباعة</th></tr></thead>
          <tbody>${d.map(t=>r`<tr><td>${t.name}</td><td>${t.category}</td><td class="num">${j(t.sold_qty)}</td></tr>`)}</tbody>
          </table></div>`:C("لا توجد مبيعات لأصناف غير متتبَّعة")}
      </div>`)}function I(a){const e=new Set(a.cats||[]),d=new Set(a.items||[]);const o=new Set(k.filter(s=>e.has(s.category_id)||d.has(s.id)).map(s=>s.id));const t=b.filter(s=>o.has(s.id));const n=[...t].sort((s,c)=>c.sold_qty-s.sold_qty)[0];return{qty:t.reduce((s,c)=>s+Number(c.sold_qty||0),0),items:o.size,top:n?.sold_qty?n.name:""}}async function L(a){const{error:e}=await g.from("settings").update({stock_counters:a}).eq("id",1);if(e){x(/stock_counters/.test(e.message||"")?"قاعدة البيانات تحتاج إلى ملف التحديث dd_0031.":H(e),"error",6e3);return false}_.settings.stock_counters=a;return true}function T(a=null){const e=a===null?{name:"",cats:[],items:[]}:i()[a];const d=new Set(e.cats||[]),o=new Set(e.items||[]);const t=F(a===null?"خانة جرد جديدة":"تعديل خانة الجرد",r`<form novalidate>
      <div class="field"><label for="ct-name">اسم الخانة</label><input class="input" id="ct-name" name="name" maxlength="40" value="${e.name}" placeholder="مثال: الأراكيل"></div>
      <p class="muted" style="font-size:13px;margin-bottom:6px">حدّد قسماً كاملاً أو أصنافاً معيّنة:</p>
      <input class="input" type="search" data-ct-search placeholder="ابحث عن صنف…" style="margin-bottom:6px">
      <div class="items-pick">${N.map(s=>r`<div class="pick-group">
        <label class="check pick-head"><input type="checkbox" data-ct-cat="${s.id}" ${d.has(s.id)?r`checked`:""}> <b>${s.name}</b> <span class="muted">(القسم كلّه)</span></label>
        ${k.filter(c=>c.category_id===s.id).map(c=>r`<label class="check" data-ct-name="${c.name}"><input type="checkbox" data-ct-item="${c.id}" ${o.has(c.id)?r`checked`:""}> ${c.name}</label>`)}
      </div>`)}</div>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-gold" type="submit">حفظ</button></form>`);const n=l("form",t.body);l("[data-ct-search]",n).addEventListener("input",s=>{const c=s.target.value.trim();D("[data-ct-name]",n).forEach(y=>y.classList.toggle("hidden",!!c&&!y.dataset.ctName.includes(c)))});n.addEventListener("submit",async s=>{s.preventDefault();const c=n.elements.name.value.trim();const y=D("[data-ct-cat]:checked",n).map(S=>Number(S.dataset.ctCat));const E=D("[data-ct-item]:checked",n).map(S=>Number(S.dataset.ctItem));if(!c){l(".form-error",n).textContent="اكتب اسم الخانة.";return}if(!y.length&&!E.length){l(".form-error",n).textContent="حدّد قسماً أو صنفاً واحداً على الأقل.";return}const q=[...i()];const V={name:c,cats:y,items:E};if(a===null)q.push(V);else q[a]=V;await P(n.querySelector("[type=submit]"),async()=>{if(await L(q)){t.close();x("انحفظت الخانة","success");w(l("#s-body",u))}})})}function A(){const a=[["جرد Daily Dose",`${m} إلى ${v(p,-1)}`],[],...i().length?[["خانات الجرد"],["الخانة","الكمية المباعة"],...i().map(e=>[e.name,I(e).qty]),[]]:[],["الصنف","القسم","متتبَّع","رصيد البداية","توريد","مبيع","تالف","تصحيح","مرتجع","رصيد النهاية","الحالي"],...b.map(e=>[e.name,e.category,e.track_stock?"نعم":"لا",e.track_stock?e.opening_qty:"",e.restocked,e.sold_qty,e.wasted,e.adjusted,e.returned,e.track_stock?e.closing_qty:"",e.track_stock?e.current_qty:""])];B(`dailydose-stocktake-${m}_${v(p,-1)}.csv`,a)}u.addEventListener("click",a=>{const e=a.target.closest("[data-preset]");if(e){h=e.dataset.preset;[m,p]=M(h);f();return}if(a.target.closest("[data-apply]")){const o=l("[data-from]",u).value;const t=l("[data-to]",u).value;if(!o||!t||t<o){x("اختر فترة صحيحة (تاريخ النهاية بعد البداية).","error");return}h="custom";m=o;p=v(t,1);f();return}if(a.target.closest("[data-retry]"))return f();if(a.target.closest("[data-csv]")&&b.length)return A();if(a.target.closest("[data-print]"))window.print();if(a.target.closest("[data-counter-new]"))return T();const d=a.target.closest("[data-counter]");if(d&&a.target.closest("[data-counter-edit]"))return T(Number(d.dataset.counter));if(d&&a.target.closest("[data-counter-del]")){const o=Number(d.dataset.counter);R(`حذف خانة «${i()[o].name}»؟`,{danger:true,okLabel:"حذف"}).then(async t=>{if(t&&await L(i().filter((n,s)=>s!==o)))w(l("#s-body",u))})}});f()}
