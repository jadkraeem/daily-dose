import{sb as G,html as o,setHTML as M,$ as S,money as b,fmtNum as c,addDays as T,dayStart as Q,downloadCSV as H,toast as P,fmtDateTime as O}from"../common.js?v=220";import{loadingTpl as j,errorTpl as x,emptyTpl as k}from"./util.js?v=220";import{bars as A,chartCard as F,attachTips as J}from"./charts.js?v=220";import{presetRange as R,rangeBarTpl as K}from"./reports.js?v=220";import{search as U}from"../search.js?v=220";const W=[["qty","الأكثر مبيعًا (كمية)"],["revenue","الأكثر إيرادًا"],["least","الأقل مبيعًا"],["zero","ما انباع أبدًا"],["trend","الأكثر صعودًا"],["menu","ترتيب المنيو"]];export function mount(p){let f="week";let[y,$]=R(f);let n=null;let h="qty";let v="all";let g="";async function z(){M(p,o`<div class="page-head"><h2>تقرير الأصناف</h2>
        <div class="row no-print"><button class="btn btn-sm" data-csv type="button">⬇ Excel (CSV)</button>
        <button class="btn btn-sm" data-print type="button">🖨 طباعة</button></div></div>
      ${K(f,y,$)}<div id="ir-body">${j("جارٍ إعداد التقرير…")}</div>`);const{data:e,error:r}=await G.rpc("report_items",{p_from:Q(y).toISOString(),p_to:Q($).toISOString()});const s=S("#ir-body",p);if(!s)return;if(r){M(s,r.code==="PGRST202"?k("قاعدة البيانات تحتاج إلى ملف التحديث dd_0028."):x(r));return}n=e;_()}const V=e=>e.qty_prev?Math.round((e.qty-e.qty_prev)/e.qty_prev*100):e.qty?null:0;function C(){let e=n.items.filter(s=>v==="all"||s.category_name===v);if(g)e=U(e,g,s=>[s.item_name]);if(h==="zero")e=e.filter(s=>!s.qty&&!s.manual&&s.price!=null&&!s.hidden);if(["qty","revenue","trend"].includes(h))e=e.filter(s=>s.qty||s.qty_prev);const r={qty:(s,l)=>l.qty-s.qty||l.revenue-s.revenue,revenue:(s,l)=>l.revenue-s.revenue||l.qty-s.qty,least:(s,l)=>s.qty-l.qty||s.revenue-l.revenue,trend:(s,l)=>l.qty-l.qty_prev-(s.qty-s.qty_prev),zero:()=>0,menu:()=>0}[h];return(h==="menu"||h==="zero")&&!g?e:[...e].sort(r)}function _(){const e=S("#ir-body",p);const r=n.items.filter(t=>t.qty>0);if(!r.length&&!n.items.some(t=>t.qty_prev>0)){M(e,k("لا توجد مبيعات في هذه الفترة",`${y} → ${T($,-1)}`));return}const s=[...r].sort((t,a)=>a.qty-t.qty);const l=n.items.filter(t=>!t.qty&&!t.manual&&t.price!=null&&!t.hidden);const q=[...new Set(n.items.map(t=>t.category_name))];const E=t=>n.total_revenue?Math.round(t.revenue/n.total_revenue*1e3)/10:0;const N=C();const w=N.reduce((t,a)=>({qty:t.qty+Number(a.qty),revenue:t.revenue+Number(a.revenue),orders:t.orders+Number(a.orders),prev:t.prev+Number(a.qty_prev)}),{qty:0,revenue:0,orders:0,prev:0});const L=q.map(t=>{const a=n.items.filter(u=>u.category_name===t);const d=a.reduce((u,i)=>u+Number(i.revenue),0);const m=a.filter(u=>Number(u.qty)>0).sort((u,i)=>i.qty-u.qty||i.revenue-u.revenue);return{name:t,list:m,qty:a.reduce((u,i)=>u+Number(i.qty),0),revenue:d,prevQty:a.reduce((u,i)=>u+Number(i.qty_prev),0),orders:a.reduce((u,i)=>u+Number(i.orders),0)}}).sort((t,a)=>a.revenue-t.revenue);const B=t=>n.total_revenue?Math.round(t.revenue/n.total_revenue*1e3)/10:0;M(e,o`
      <div class="kpis">
        <div class="kpi"><small>قطع مباعة</small><b class="num">${c(n.total_qty)}</b></div>
        <div class="kpi"><small>إيراد الأصناف</small><b class="num">${b(n.total_revenue)}</b></div>
        <div class="kpi"><small>الأكثر مبيعًا</small><b>${s[0]?.item_name??"—"}</b>${s[0]?o`<small class="num">${c(s[0].qty)} قطعة</small>`:""}</div>
        <div class="kpi"><small>أصناف ما انباعت</small><b class="num">${c(l.length)}</b><small>من ${c(n.items.filter(t=>t.price!=null&&!t.hidden).length)} صنف بالمنيو</small></div>
      </div>
      <div class="grid-2">
        ${[["الأكثر مبيعًا","أول 10 حسب الكمية",s.slice(0,10)],["الأقل مبيعًا","من الأصناف المبيعة",[...s].reverse().slice(0,10)]].map(([t,a,d])=>F(t,a,A(d.map(m=>({label:m.item_name,value:m.qty,text:c(m.qty),tip:`${m.item_name} · ${m.qty} · ${b(m.revenue)}`}))),["الصنف","الكمية","الإيراد"],d.map(m=>[m.item_name,c(m.qty),b(m.revenue)])))}
      </div>
      ${L.length?o`<section class="sec-sum" style="margin-top:14px">
        <h3 style="margin:0 0 10px">مجموع البيع لكل قسم</h3>
        <div class="sec-grid">${L.map(t=>{const a=t.prevQty?Math.round((t.qty-t.prevQty)/t.prevQty*100):t.qty?null:0;return o`<article class="card sec-card${t.revenue?"":" zero"}${v===t.name?" is-on":""}">
            <header class="sec-head"><button class="sec-name" type="button" data-sec="${t.name}"><b>${t.name}</b></button><b class="num sec-total">${b(t.revenue)}</b></header>
            <p class="sec-meta muted"><span class="num">${c(t.qty)} قطعة</span><span class="num">${B(t)}% من الإيراد</span>
              <span class="num ${a>0?"up":a<0?"down":""}">${a===null?"جديد":a===0&&!t.qty?"":`${a>0?"▲":a<0?"▼":"="} ${Math.abs(a)}%`}</span></p>
            ${t.list.length?o`<ul class="sec-items">${t.list.map(d=>o`<li><span class="sec-item">${d.item_name}</span><span class="num sec-qty">× ${c(d.qty)}</span><span class="num">${b(d.revenue)}</span></li>`)}</ul>`:o`<p class="muted" style="margin:0;font-size:13px">لم يُبع شيء في هذه الفترة.</p>`}
          </article>`})}</div>
        <p class="muted" style="font-size:12px;margin:6px 0 0">اضغط اسم القسم لعرض أصنافه فقط في الجدول، واضغطه مرة ثانية لإلغاء التصفية.</p>
      </section>`:""}
      <div class="filters no-print" style="margin-top:14px">
        <input class="input" type="search" data-q placeholder="ابحث عن صنف…" value="${g}" style="max-width:220px">
        <select class="input" data-cat style="width:auto"><option value="all">كل الأقسام</option>
          ${q.map(t=>o`<option value="${t}" ${v===t?o`selected`:""}>${t}</option>`)}</select>
        <select class="input" data-sort style="width:auto">${W.map(([t,a])=>o`<option value="${t}" ${h===t?o`selected`:""}>${a}</option>`)}</select>
      </div>
      ${N.length?o`<div class="table-wrap"><table class="data items-report">
        <thead><tr><th>#</th><th>الصنف</th><th>القسم</th><th>الكمية</th><th>الإيراد</th><th>من الإيراد</th><th>طلبات</th><th>عن الفترة قبل</th><th>آخر بيع</th></tr></thead>
        <tbody>${N.map((t,a)=>{const d=V(t);return o`<tr class="${t.qty?"":"zero"}">
            <td class="num muted">${a+1}</td>
            <td><b>${t.item_name}</b>${t.manual?o` <span class="badge">يدوي</span>`:t.hidden?o` <span class="badge">مخفي</span>`:""}</td>
            <td class="muted">${t.category_name}</td>
            <td class="num"><b>${c(t.qty)}</b></td>
            <td class="num">${b(t.revenue)}</td>
            <td><div class="share"><i style="inline-size:${Math.min(100,E(t)*3)}%"></i><span class="num">${E(t)}%</span></div></td>
            <td class="num">${c(t.orders)}</td>
            <td class="num ${d>0?"up":d<0?"down":""}">${d===null?"جديد":d===0&&!t.qty?"—":`${d>0?"▲":d<0?"▼":"="} ${Math.abs(d)}%`}<small class="muted"> (${c(t.qty_prev)})</small></td>
            <td class="muted">${t.last_sold?O(t.last_sold):"—"}</td></tr>`})}</tbody>
        <tfoot><tr class="sum-row"><td></td><td><b>المجموع</b> <small class="muted">(${c(N.length)} صنف${v!=="all"?` · ${v}`:""})</small></td><td></td>
          <td class="num"><b>${c(w.qty)}</b></td><td class="num"><b>${b(w.revenue)}</b></td>
          <td class="num"><b>${n.total_revenue?Math.round(w.revenue/n.total_revenue*1e3)/10:0}%</b></td>
          <td class="num">${c(w.orders)}</td><td class="num muted">(${c(w.prev)})</td><td></td></tr></tfoot>
        </table></div>`:k("لا توجد أصناف في هذا الاختيار")}
      <p class="muted" style="font-size:12px;margin-top:8px">«عن الفترة قبل» = مقارنة مع نفس عدد الأيام التي تسبق الفترة المختارة. الطلبات الملغاة لا تُحتسب.</p>`)}function D(){const e=[["تقرير الأصناف",`${y} → ${T($,-1)}`],[],["الصنف","القسم","الكمية","الإيراد","الخصم","عدد الطلبات","كمية الفترة السابقة","آخر بيع","السعر الحالي"],...C().map(r=>[r.item_name,r.category_name,r.qty,r.revenue,r.discount,r.orders,r.qty_prev,r.last_sold?O(r.last_sold):"",r.price??""])];H(`dailydose-items-${y}_${T($,-1)}.csv`,e)}p.addEventListener("click",e=>{const r=e.target.closest("[data-preset]");if(r){f=r.dataset.preset;[y,$]=R(f);z();return}if(e.target.closest("[data-apply]")){const l=S("[data-from]",p).value,q=S("[data-to]",p).value;if(!l||!q||q<l){P("اختر فترة صحيحة (تاريخ النهاية بعد البداية).","error");return}f="custom";y=l;$=T(q,1);z();return}if(e.target.closest("[data-retry]"))return z();const s=e.target.closest("[data-sec]");if(s&&n){v=v===s.dataset.sec?"all":s.dataset.sec;_();return}if(e.target.closest("[data-csv]")&&n)return D();if(e.target.closest("[data-print]"))window.print()});p.addEventListener("input",e=>{if(e.target.matches("[data-q]")&&n){g=e.target.value.trim();_();S("[data-q]",p).focus()}});p.addEventListener("change",e=>{if(!n)return;if(e.target.matches("[data-cat]")){v=e.target.value;_()}if(e.target.matches("[data-sort]")){h=e.target.value;_()}});const I=J(p);z();return I}
