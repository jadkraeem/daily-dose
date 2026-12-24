import{sb as w,html as i,setHTML as m,$ as h,money as _,fmtDateTime as f,openModal as q,toast as D,todayYMD as p,dayStart as S,addDays as E,downloadCSV as I,ROLE_LABELS as O}from"../common.js?v=220";import{loadingTpl as P,errorTpl as M,emptyTpl as T}from"./util.js?v=220";import{orderPlace as N}from"../orders-feed.js?v=220";import{receiptTpl as C,kitchenTpl as j,shiftTpl as z}from"./receipt.js?v=220";import{printThermal as R,previewThermal as A,getPaper as B}from"./thermal.js?v=220";import{logPrint as V,flushPrintLog as G}from"./printlog.js?v=220";const u={invoice:"🧾 فاتورة",kitchen:"🎫 ورقة مطبخ",shift:"💵 تقرير وردية"};const g={new:["الأحدث أولاً",(o,a)=>Date.parse(a.at)-Date.parse(o.at)||a.id-o.id],old:["الأقدم أولاً",(o,a)=>Date.parse(o.at)-Date.parse(a.at)||o.id-a.id],high:["الأغلى أولاً",(o,a)=>(a.total??-1)-(o.total??-1)||a.id-o.id],low:["الأرخص أولاً",(o,a)=>(o.total??Infinity)-(a.total??Infinity)||a.id-o.id],copies:["الأكثر إعادة طباعة",(o,a)=>a.copy-o.copy||a.id-o.id],number:["حسب رقم الفاتورة",(o,a)=>String(a.doc_no).localeCompare(String(o.doc_no),"en",{numeric:true})||a.id-o.id]};const $=1e3;const b=o=>o.kind==="shift"?`وردية #${o.doc_no}`:`#${o.doc_no}`;const y=o=>o.kind==="shift"?"—":N(o.snapshot);const v=o=>o.copy>1?`إعادة (نسخة ${o.copy})`:"أول طبعة";export function mount(o){const a={from:p(),to:p(),kind:"",who:"",again:false,sort:"new",q:""};let l=[];async function r(){m(o,P());await G();const{data:e,error:s}=await w.from("print_log").select("*").gte("at",S(a.from).toISOString()).lt("at",S(E(a.to,1)).toISOString()).order("at",{ascending:false}).limit($);if(s){m(o,s.code==="PGRST205"||s.code==="42P01"?T("سجل الطباعة يحتاج إلى ملف التحديث dd_0036"):M(s));return}l=e;const n=[...new Set(l.map(t=>t.printed_by_name).filter(Boolean))].sort((t,d)=>t.localeCompare(d,"ar"));if(a.who&&!n.includes(a.who))a.who="";m(o,i`
      <div class="page-head"><h2>سجل الطباعة</h2>
        <div class="row">
          <button class="btn btn-sm" data-reload type="button">↻ تحديث</button>
          <button class="btn btn-sm" data-csv type="button">⬇ CSV</button>
        </div></div>
      <p class="muted" style="margin-bottom:12px">تُسجَّل تلقائياً كل ورقة تُرسل إلى الطابعة، ولا يستطيع أي حساب تعديلها أو مسحها.</p>
      <div class="plog-filters">
        <label>من يوم<input class="input" type="date" data-f="from" value="${a.from}" max="${p()}"></label>
        <label>لـ يوم<input class="input" type="date" data-f="to" value="${a.to}" max="${p()}"></label>
        <label>من طبع<select class="input" data-f="who"><option value="">الكل</option>${n.map(t=>i`<option value="${t}" ${t===a.who?i`selected`:""}>${t}</option>`)}</select></label>
        <label>الترتيب<select class="input" data-f="sort">${Object.entries(g).map(([t,[d]])=>i`<option value="${t}" ${t===a.sort?i`selected`:""}>${d}</option>`)}</select></label>
        <label class="plog-search">بحث<input class="input" type="search" data-q value="${a.q}" placeholder="رقم، طاولة، صنف، هاتف"></label>
      </div>
      <div class="row plog-kinds">
        <div class="seg" role="group" aria-label="نوع الورقة">${[["","الكل"],...Object.entries(u)].map(([t,d])=>i`<button type="button" data-kind="${t}" class="${t===a.kind?"on":""}">${d}</button>`)}</div>
        <label class="plog-check"><input type="checkbox" data-again ${a.again?i`checked`:""}> إعادة الطباعة فقط</label>
      </div>
      ${l.length===$?i`<p class="badge badge-warn" style="margin-bottom:10px">تظهر آخر ${$} ورقة فقط. اختر مدة أقصر لعرض الباقي.</p>`:""}
      <div data-list></div>`);c()}function k(){const e=a.q.trim();const s=n=>`${b(n)} ${y(n)} ${n.printed_by_name||""} ${n.snapshot.customer_phone||""} ${(n.snapshot.order_items||[]).map(t=>t.item_name).join(" ")}`;return l.filter(n=>(!a.kind||n.kind===a.kind)&&(!a.who||n.printed_by_name===a.who)&&(!a.again||n.copy>1)&&(!e||s(n).includes(e))).sort(g[a.sort][1])}function c(){const e=k();const s=e.filter(t=>t.kind==="invoice");const n=new Map;[...s].sort(g.old[1]).forEach(t=>n.set(`${t.doc_no}|${t.order_at}`,Number(t.total||0)));m(h("[data-list]",o),i`
      <div class="kpis">
        <div class="kpi"><small>أوراق مطبوعة</small><b>${e.length}</b></div>
        <div class="kpi"><small>فواتير مختلفة</small><b>${n.size}</b></div>
        <div class="kpi"><small>إعادة طباعة فواتير</small><b>${s.filter(t=>t.copy>1).length}</b></div>
        <div class="kpi gold"><small>قيمة الفواتير (بلا تكرار)</small><b>${_([...n.values()].reduce((t,d)=>t+d,0))}</b></div>
      </div>
      ${e.length?i`<div class="table-wrap"><table class="data">
        <thead><tr><th>الوقت</th><th>النوع</th><th>الرقم</th><th>المكان</th><th>المبلغ</th><th>الطبعة</th><th>من طبع</th><th></th></tr></thead>
        <tbody>${e.map(t=>i`<tr data-row="${t.id}">
          <td class="num" style="font-size:12px">${f(t.at)}</td>
          <td>${u[t.kind]}</td>
          <td class="num"><b>${b(t)}</b></td>
          <td>${y(t)}</td>
          <td class="num">${t.total!=null?_(t.total):"—"}</td>
          <td><span class="badge ${t.copy>1?"badge-warn":"badge-ok"}">${v(t)}</span>${t.offline?i` <span class="badge">دون إنترنت</span>`:""}</td>
          <td><b>${t.printed_by_name||"—"}</b>${t.printed_by_role?i`<div class="muted" style="font-size:11px">${O[t.printed_by_role]||""}</div>`:""}</td>
          <td><button class="btn btn-sm" data-view type="button">👁 عرض</button></td></tr>`)}</tbody></table></div>`:T("لا توجد أوراق مطبوعة بهذه التصفية")}`)}const x=(e,s)=>e.kind==="kitchen"?j(e.snapshot):e.kind==="shift"?z(e.snapshot):C(e.snapshot,s);async function L(e){const{data:s}=await w.from("settings").select("*").maybeSingle();const n=x(e,s);const t=q(`${u[e.kind]} ${b(e)}`,i`
      <p class="muted" style="margin-bottom:8px">${v(e)} · ${f(e.at)} · ${e.printed_by_name||"—"}</p>
      <div data-paper></div>
      <button class="btn btn-gold" data-copy type="button" style="margin-top:12px">🖨 طباعة نسخة</button>`);A(n,B(),h("[data-paper]",t.body));h("[data-copy]",t.body).onclick=async()=>{t.close();R(n);await V(e.kind,e.snapshot,{copyOf:e.id});D("انبعتت النسخة للطابعة","success");r()}}o.addEventListener("change",e=>{const s=e.target.dataset?.f;if(e.target.matches("[data-again]")){a.again=e.target.checked;return c()}if(!s)return void 0;a[s]=e.target.value;if(s!=="from"&&s!=="to")return c();a[s]=a[s]||p();if(a.from>a.to)a[s==="from"?"to":"from"]=a[s];return r()});o.addEventListener("input",e=>{if(e.target.matches("[data-q]")){a.q=e.target.value;c()}});o.addEventListener("click",e=>{if(e.target.closest("[data-retry]")||e.target.closest("[data-reload]"))return r();const s=e.target.closest("[data-kind]");if(s){a.kind=s.dataset.kind;o.querySelectorAll("[data-kind]").forEach(t=>t.classList.toggle("on",t===s));return c()}if(e.target.closest("[data-csv]")){return I(`dailydose-prints-${a.from}_${a.to}.csv`,[["الوقت","النوع","الرقم","المكان","المبلغ","الطبعة","من طبع","دون إنترنت"],...k().map(t=>[f(t.at),u[t.kind].replace(/^\S+\s/,""),b(t),y(t),t.total!=null?Number(t.total):"",v(t),t.printed_by_name||"",t.offline?"نعم":""])])}const n=e.target.closest("[data-view]");if(n)return L(l.find(t=>t.id===Number(n.closest("[data-row]").dataset.row)));return void 0});r()}
