import{sb as N,html as h,setHTML as x,$ as C,money as r,fmtNum as k,todayYMD as S,addDays as d,dayStart as E,downloadCSV as z,toast as A}from"../common.js?v=220";import{loadingTpl as B,errorTpl as H,emptyTpl as Y}from"./util.js?v=220";import{columns as L,bars as _,chartCard as y,attachTips as j}from"./charts.js?v=220";export function presetRange(v){const i=S();const[p,l]=i.split("-").map(Number);const u=`${p}-${String(l).padStart(2,"0")}-01`;const s=l===1?`${p-1}-12-01`:`${p}-${String(l-1).padStart(2,"0")}-01`;switch(v){case"today":return[i,d(i,1)];case"yesterday":return[d(i,-1),i];case"week":return[d(i,-6),d(i,1)];case"month":return[u,d(i,1)];case"last_month":return[s,u];default:return[i,d(i,1)]}}export const PRESETS=[["today","اليوم"],["yesterday","أمس"],["week","آخر 7 أيام"],["month","هذا الشهر"],["last_month","الشهر الماضي"]];export function rangeBarTpl(v,i,p){return h`<div class="filters no-print">
    ${PRESETS.map(([l,u])=>h`<button class="btn btn-sm ${v===l?"on":""}" data-preset="${l}" type="button">${u}</button>`)}
    <span class="muted" style="margin-inline-start:8px">من</span>
    <input class="input" type="date" data-from value="${i}" max="${S()}">
    <span class="muted">إلى</span>
    <input class="input" type="date" data-to value="${d(p,-1)}" max="${S()}">
    <button class="btn btn-sm" data-apply type="button">عرض</button>
  </div>`}export function mount(v,i){let p="today";let[l,u]=presetRange(p);let s=null;let a=null;const w={supplies:"مواد خام ومشتريات",salaries:"رواتب وأجور",rent:"إيجار",utilities:"فواتير",maintenance:"صيانة",marketing:"تسويق",other:"أخرى"};async function g(){x(v,h`${rangeBarTpl(p,l,u)}<div id="r-body">${B("جارٍ إعداد التقرير…")}</div>`);const n={p_from:E(l).toISOString(),p_to:E(u).toISOString()};const[o,c]=await Promise.all([N.rpc("report_sales",n),N.rpc("report_pnl",n)]);const t=o.data;const b=o.error||c.error;a=c.data;const $=C("#r-body",v);if(!$)return;if(b){x($,H(b));return}s=t;P($)}function P(n){const o=s.summary;const c=`${l} → ${d(u,-1)}`;if(!o.orders&&!o.cancelled&&!a.expenses&&!a.revenue){x(n,Y("لا توجد مبيعات ولا مصاريف في هذه الفترة",c));return}const t=[];for(let e=l;e<u&&e<=S();e=d(e,1)){const m=s.by_day.find(M=>M.day===e);t.push({day:e,orders:m?.orders??0,revenue:m?.revenue??0})}const b=e=>`${String(e).padStart(2,"0")}:00`;const $=s.by_hour.map(e=>e.hour);const T=[];for(let e=Math.min(...$,9);e<=Math.max(...$,23);e+=1){const m=s.by_hour.find(M=>M.hour===e);T.push({hour:e,orders:m?.orders??0,revenue:m?.revenue??0})}const f=t.length<=1;const O=f?T.map(e=>({label:e.hour,value:e.revenue,tip:`الساعة ${b(e.hour)} · ${r(e.revenue)} · ${e.orders} طلب`})):t.map(e=>({label:`${Number(e.day.slice(8))}/${Number(e.day.slice(5,7))}`,value:e.revenue,tip:`${e.day} · ${r(e.revenue)} · ${e.orders} طلب`}));const q=[...s.by_hour].sort((e,m)=>m.orders-e.orders)[0];const R=s.top_items.slice(0,10);const D=s.by_category.reduce((e,m)=>e+m.revenue,0);x(n,h`
      <div class="page-head">
        <h2>تقرير المبيعات <span class="muted num" style="font-size:14px">${c}</span></h2>
        <div class="row no-print">
          <button class="btn btn-sm" data-csv type="button">⬇ تصدير CSV</button>
          <button class="btn btn-sm" data-print type="button">🖨 طباعة</button>
        </div>
      </div>
      <div class="kpis">
        <div class="kpi gold"><small>المحصّل</small><b>${r(a.revenue)}</b></div>
        <div class="kpi danger"><small>المصاريف</small><b>${r(a.expenses)}</b></div>
        <div class="kpi ${a.net_profit>=0?"ok":"danger"}"><small>صافي الربح</small><b>${r(a.net_profit)}</b></div>
        <div class="kpi"><small>عدد الطلبات</small><b>${k(o.orders)}</b></div>
        <div class="kpi"><small>متوسط الطلب</small><b>${r(o.avg_order)}</b></div>
        <div class="kpi ${a.unpaid_count?"warn":""}"><small>غير محصّل (${a.unpaid_count} طلب)</small><b>${r(a.unpaid_total)}</b></div>
      </div>

      <div class="ch-grid-2">
        ${y(f?"المبيعات حسب الساعة":"المبيعات حسب اليوم",`المجموع ${r(o.revenue)}`,L(O,{title:"المبيعات"}),[f?"الساعة":"اليوم","الطلبات","المبيعات"],f?s.by_hour.map(e=>[b(e.hour),e.orders,r(e.revenue)]):t.map(e=>[e.day,e.orders,r(e.revenue)]),true)}

        ${y("الربح والخسارة","حسب المبالغ المحصّلة فعلياً",_([{label:"المحصّل",value:a.revenue,text:r(a.revenue),tone:"ok"},{label:"المصاريف",value:a.expenses,text:r(a.expenses),tone:"bad"},{label:a.net_profit>=0?"صافي الربح":"صافي الخسارة",value:a.net_profit,text:r(a.net_profit),tone:a.net_profit>=0?"ok":"bad"}]),["البند","المبلغ"],[["كاش",r(a.cash)],["بطاقة",r(a.card)],["المصاريف",r(a.expenses)],["صافي الربح",r(a.net_profit)]])}

        ${y("المصاريف حسب النوع",null,_(a.expenses_by_category.map(e=>({label:w[e.category]??e.category,value:e.total,text:r(e.total)}))),["النوع","العدد","المبلغ"],a.expenses_by_category.map(e=>[w[e.category]??e.category,e.count,r(e.total)]))}

        ${y("الأصناف الأكثر مبيعاً","أول 10 حسب الكمية",_(R.map(e=>({label:e.item_name,value:e.qty,text:k(e.qty),tip:`${e.item_name} · ${e.qty} · ${r(e.revenue)}`}))),["الصنف","الكمية","المبيعات"],s.top_items.map(e=>[e.item_name,e.qty,r(e.revenue)]))}

        ${y("المبيعات حسب القسم",null,_(s.by_category.map(e=>({label:e.category,value:e.revenue,text:`${D?Math.round(e.revenue/D*100):0}%`,tip:`${e.category} · ${r(e.revenue)} · ${e.qty} قطعة`}))),["القسم","الكمية","المبيعات"],s.by_category.map(e=>[e.category,e.qty,r(e.revenue)]))}

        ${y("أوقات الذروة",q?`أزحم ساعة: ${b(q.hour)} (${q.orders} طلب)`:null,L(T.map(e=>({label:e.hour,value:e.orders,tip:`الساعة ${b(e.hour)} · ${e.orders} طلب`})),{title:"عدد الطلبات حسب الساعة"}),["الساعة","الطلبات","المبيعات"],s.by_hour.map(e=>[b(e.hour),e.orders,r(e.revenue)]),true)}

        ${y("المبيعات حسب الطاولة",null,_([...s.by_table].sort((e,m)=>m.revenue-e.revenue).slice(0,10).map(e=>({label:e.table_number==null?"سفري":`طاولة ${e.table_number}`,value:e.revenue,text:r(e.revenue),tip:`${e.orders} طلب · ${r(e.revenue)}`}))),["الطاولة","الطلبات","المبيعات"],s.by_table.map(e=>[e.table_number??"سفري",e.orders,r(e.revenue)]),true)}
      </div>

      <div class="kpis">
        <div class="kpi"><small>الأصناف المباعة</small><b>${k(o.items_sold)}</b></div>
        <div class="kpi"><small>الخصومات</small><b>${r(o.discount)}</b></div>
        <div class="kpi"><small>رسوم الخدمة</small><b>${r(o.service)}</b></div>
        <div class="kpi"><small>الضريبة</small><b>${r(o.tax)}</b></div>
        <div class="kpi"><small>طلبات محذوفة</small><b>${k(o.cancelled)}</b></div>
        <div class="kpi"><small>متوسط وقت التحضير</small><b>${o.avg_prep_min!=null?`${o.avg_prep_min} د`:"—"}</b></div>
      </div>`)}function V(){const n=s.summary;const o=i.settings.currency;const c=[["تقرير مبيعات Daily Dose",`${l} إلى ${d(u,-1)}`],[],["الملخص"],["صافي الإيرادات",n.revenue],["عدد الطلبات",n.orders],["متوسط الطلب",n.avg_order],["المجموع قبل الخصم",n.subtotal],["الخصومات",n.discount],["رسوم الخدمة",n.service],["الضريبة",n.tax],["الأصناف المباعة",n.items_sold],["طلبات ملغاة",n.cancelled],["متوسط وقت التحضير (دقيقة)",n.avg_prep_min??""],["العملة",o],[],["الأرباح والخسائر"],["الإيرادات المحصّلة",a.revenue],["كاش",a.cash],["بطاقة",a.card],["المصاريف",a.expenses],["صافي الربح",a.net_profit],["غير محصّل",a.unpaid_total],...a.expenses_by_category.map(t=>["مصروف: "+(w[t.category]??t.category),t.total]),[],["حسب اليوم"],["اليوم","الطلبات","الإيراد"],...s.by_day.map(t=>[t.day,t.orders,t.revenue]),[],["حسب الساعة"],["الساعة","الطلبات","الإيراد"],...s.by_hour.map(t=>[t.hour,t.orders,t.revenue]),[],["الأصناف الأكثر مبيعاً"],["الصنف","الكمية","الإيراد"],...s.top_items.map(t=>[t.item_name,t.qty,t.revenue]),[],["حسب القسم"],["القسم","الكمية","الإيراد"],...s.by_category.map(t=>[t.category,t.qty,t.revenue]),[],["حسب الطاولة"],["الطاولة","الطلبات","الإيراد"],...s.by_table.map(t=>[t.table_number,t.orders,t.revenue])];z(`dailydose-sales-${l}_${d(u,-1)}.csv`,c)}v.addEventListener("click",n=>{const o=n.target.closest("[data-preset]");if(o){p=o.dataset.preset;[l,u]=presetRange(p);g();return}if(n.target.closest("[data-apply]")){const c=C("[data-from]",v).value;const t=C("[data-to]",v).value;if(!c||!t||t<c){A("اختر فترة صحيحة (تاريخ النهاية بعد البداية).","error");return}p="custom";l=c;u=d(t,1);g();return}if(n.target.closest("[data-retry]"))return g();if(n.target.closest("[data-csv]")&&s)return V();if(n.target.closest("[data-print]"))window.print()});const I=j(v);g();return I}
