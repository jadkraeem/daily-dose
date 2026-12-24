import{sb as w,html as d,setHTML as h,$ as x,fmtDateTime as g,ROLE_LABELS as S,todayYMD as m,dayStart as f,addDays as _,downloadCSV as L}from"../common.js?v=220";import{loadingTpl as E,errorTpl as T,emptyTpl as C}from"./util.js?v=220";export function mount(s){let l=m();let p=[];let u="";let n="";let o="";let i=false;async function b(){h(s,E());const{data:a,error:e}=await w.from("audit_log").select("*").gte("at",f(l).toISOString()).lt("at",f(_(l,1)).toISOString()).order("id",{ascending:false}).limit(1e3);if(e){h(s,T(e));return}p=a;h(s,d`
      <div class="page-head"><h2>سجل التتبع</h2>
        <div class="row">
          <input class="input" type="date" data-day value="${l}" max="${m()}" aria-label="اليوم" style="width:180px">
          <select class="input" data-who aria-label="مين" style="width:170px">${y("كل الأشخاص",p.map(t=>t.by_name),n)}</select>
          <select class="input" data-what aria-label="العملية" style="width:190px">${y("كل العمليات",p.map(t=>t.action),o)}</select>
          <button class="btn btn-sm" data-order type="button">${i?"⬆ الأقدم أولاً":"⬇ الأحدث أولاً"}</button>
          <input class="input" type="search" data-search value="${u}" placeholder="ابحث بالاسم أو العملية" aria-label="بحث" style="width:220px">
          <button class="btn btn-sm" data-csv type="button">⬇ CSV</button>
        </div></div>
      <p class="muted" style="margin-bottom:12px">يُكتب هذا السجل تلقائياً، ولا يستطيع أي حساب تعديله أو مسحه.</p>
      <div data-list></div>`);c()}const y=(a,e,t)=>d`<option value="">${a}</option>${[...new Set(e.filter(Boolean))].sort((r,v)=>r.localeCompare(v,"ar")).map(r=>d`<option value="${r}" ${r===t?d`selected`:""}>${r}</option>`)}`;function $(a=u.trim()){const e=p.filter(t=>(!n||t.by_name===n)&&(!o||t.action===o)&&(!a||`${t.by_name} ${t.action} ${t.subject} ${t.details}`.includes(a)));return i?e.reverse():e}function c(){const a=u.trim();const e=$(a);h(x("[data-list]",s),e.length?d`<div class="table-wrap"><table class="data">
      <thead><tr><th>الوقت</th><th>مين</th><th>العملية</th><th>على</th><th>التفاصيل</th></tr></thead>
      <tbody>${e.map(t=>d`<tr>
        <td class="num" style="font-size:12px">${g(t.at)}</td>
        <td><b>${t.by_name}</b>${t.by_role?d`<div class="muted" style="font-size:11px">${S[t.by_role]}</div>`:""}</td>
        <td><span class="badge ${/إلغاء|حذف|رفض/.test(t.action)?"badge-danger":""}">${t.action}</span></td>
        <td class="wrap">${t.subject}</td><td class="wrap">${t.details}</td></tr>`)}</tbody></table></div>`:C("لا توجد عمليات"))}s.addEventListener("change",a=>{if(a.target.matches("[data-day]")){l=a.target.value||m();n="";o="";b()}if(a.target.matches("[data-who]")){n=a.target.value;c()}if(a.target.matches("[data-what]")){o=a.target.value;c()}});s.addEventListener("input",a=>{if(a.target.matches("[data-search]")){u=a.target.value;c()}});s.addEventListener("click",a=>{if(a.target.closest("[data-retry]"))return b();const e=a.target.closest("[data-order]");if(e){i=!i;e.textContent=i?"⬆ الأقدم أولاً":"⬇ الأحدث أولاً";return c()}if(a.target.closest("[data-csv]")){return L(`dailydose-log-${l}.csv`,[["الوقت","مين","العملية","على","التفاصيل"],...$().map(t=>[g(t.at),t.by_name,t.action,t.subject,t.details])])}});b()}
