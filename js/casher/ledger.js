import{sb as $,html as n,setHTML as _,$ as b,toast as w,errMsg as A,withBusy as L,openModal as D,fmtNum as F,money as h,fmtDateTime as E,formData as M}from"../common.js?v=220";import{errorTpl as T,emptyTpl as N,loadingTpl as U,intOr as j}from"./util.js?v=220";import{askReason as G}from"./reason.js?v=220";const H={credit:{title:"العملاء والديون",sub:"البيع بالدَّين، ورصيد كل عميل، وما يسدّده.",one:"عميل",add:"عميل جديد",list:"credit_list",key:"customers",moves:"credit_moves_of",movesArg:"p_customer",save:"credit_save_customer",saveArg:"p_c",move:"credit_move",partyArg:"p_customer",void:"credit_void",kinds:{debt:"دَين عليه",payment:"تسديد منه"},plus:"debt",balLabel:"مجموع الديون",balOne:"عليه"},suppliers:{title:"الموردون والمشتريات",sub:"فواتير الشراء، وما دفعته لكل مورد، وما بقي له. الدفعة تُسجَّل مصروفاً «مستلزمات».",one:"مورد",add:"مورد جديد",list:"suppliers_list",key:"suppliers",moves:"supplier_moves_of",movesArg:"p_supplier",save:"supplier_save",saveArg:"p_s",move:"supplier_move",partyArg:"p_supplier",void:"supplier_void",kinds:{purchase:"فاتورة شراء",payment:"دفعة له"},plus:"purchase",balLabel:"المستحق للموردين",balOne:"له"}};function x(u){const s=H[u];return function I(g){let c=null;let y="";_(g,n`
      <div class="page-head"><div><h2>${s.title}</h2><p class="muted">${s.sub}</p></div>
        <button class="btn btn-gold" data-new type="button">+ ${s.add}</button></div>
      <div class="led-tools"><input class="input" type="search" data-q placeholder="ابحث بالاسم أو الرقم" aria-label="بحث"></div>
      <div data-list>${U()}</div>`);const q=b("[data-list]",g);async function k(){const{data:t,error:l}=await $.rpc(s.list);if(l){_(q,T(l));return}c=t;O()}function O(){const t=c[s.key]||[];const l=t.filter(e=>!y||e.name.includes(y)||(e.phone||"").includes(y));const v=t.reduce((e,r)=>e+Math.max(0,r.balance),0);const d=t.filter(e=>e.balance>0).length;_(q,n`
        <div class="led-kpis">
          <div class="card led-kpi"><small class="muted">${s.balLabel}</small><b class="num">${h(v)}</b></div>
          <div class="card led-kpi"><small class="muted">حسابات مفتوحة</small><b class="num">${F(d)}</b></div>
        </div>
        ${l.length?n`<div class="cards">${l.map(e=>n`
          <button class="tile led-item ${e.active?"":"is-off"}" type="button" data-open="${e.id}">
            <header><b>${e.name}</b>${e.active?"":n`<span class="badge badge-danger">موقوف</span>`}</header>
            <p class="led-bal ${e.balance>0?"is-due":""}"><span class="muted">${s.balOne}</span> <b class="num">${h(e.balance)}</b></p>
            <p class="muted">${e.phone?n`<span class="num" dir="ltr">${e.phone}</span> · `:""}${e.last_at?n`آخر حركة ${E(e.last_at)}`:"لا حركات بعد"}</p>
          </button>`)}</div>`:N(t.length?"لا نتائج":`لا يوجد ${s.one} بعد`,t.length?"":`أضف أول ${s.one} من الزر في الأعلى.`)}`)}function S(t){const l=u==="suppliers"||c.can_void;const v=D(t?`تعديل ${s.one}`:s.add,n`<form data-f novalidate>
        <div class="field"><label for="lf-name">الاسم</label><input class="input" id="lf-name" name="name" maxlength="80" required value="${t?.name||""}"></div>
        <div class="field"><label for="lf-phone">رقم الهاتف (اختياري)</label><input class="input num" id="lf-phone" name="phone" type="tel" dir="ltr" maxlength="30" value="${t?.phone||""}"></div>
        <div class="field"><label for="lf-note">ملاحظة (اختياري)</label><input class="input" id="lf-note" name="note" maxlength="200" value="${t?.note||""}"></div>
        ${u==="credit"&&l?n`<div class="field"><label for="lf-lim">سقف الدَّين (اتركه فارغاً بلا سقف)</label><input class="input num" id="lf-lim" name="credit_limit" inputmode="numeric" value="${t?.credit_limit??""}"></div>`:""}
        ${t&&l?n`<label class="perm-row"><input type="checkbox" name="active" ${t.active?n`checked`:""}><span><b>${u==="credit"?"مسموح له بالدَّين":"مورد فعّال"}</b></span></label>`:""}
        <p class="form-error" role="alert" data-err></p>
        <button class="btn btn-gold" type="submit">حفظ</button></form>`);const d=b("[data-f]",v.body);d.addEventListener("submit",e=>{e.preventDefault();const r=M(d);const i={name:r.name.trim(),phone:(r.phone||"").trim(),note:(r.note||"").trim()};if(u==="credit"&&"credit_limit"in r)i.credit_limit=r.credit_limit.trim()===""?"":String(j(r.credit_limit.replace(/[^\d]/g,""),""));if(t&&l)i.active=d.active.checked;L(d.querySelector("[type=submit]"),async()=>{const{error:o}=await $.rpc(s.save,{p_id:t?.id??null,[s.saveArg]:i});if(o){b("[data-err]",d).textContent=A(o);return}v.close();w("تم الحفظ","ok");k()})})}async function B(t){const l=(c[s.key]||[]).find(i=>i.id===t);if(!l)return;const v=D(l.name,n`<div data-sheet>${U()}</div>`,{wide:true});const d=b("[data-sheet]",v.body);let e=s.plus;async function r(){const i=(c[s.key]||[]).find(a=>a.id===t)||l;const{data:o,error:p}=await $.rpc(s.moves,{[s.movesArg]:t});if(p){_(d,T(p));return}const m=u==="suppliers"||c.can_void;_(d,n`
          <p class="led-bal big ${i.balance>0?"is-due":""}"><span class="muted">${s.balOne}</span> <b class="num">${h(i.balance)}</b>
            ${i.credit_limit!=null?n`<small class="muted">· السقف <span class="num">${h(i.credit_limit)}</span></small>`:""}</p>
          <form class="card led-move" data-mv novalidate>
            <div class="seg" role="group" aria-label="نوع الحركة">${Object.entries(s.kinds).map(([a,f])=>n`
              <button type="button" class="chip ${a===e?"on":""}" data-kind="${a}" aria-pressed="${a===e?"true":"false"}">${f}</button>`)}</div>
            <div class="if-grid">
              <div class="field"><label for="mv-amt">المبلغ</label><input class="input num" id="mv-amt" name="amount" inputmode="numeric" required></div>
              ${u==="suppliers"&&e==="purchase"?n`<div class="field"><label for="mv-inv">رقم الفاتورة (اختياري)</label><input class="input num" id="mv-inv" name="invoice" maxlength="40"></div>`:""}
              <div class="field"><label for="mv-note">ملاحظة (اختياري)</label><input class="input" id="mv-note" name="note" maxlength="200"></div>
            </div>
            ${u==="suppliers"&&e==="payment"?n`<label class="perm-row"><input type="checkbox" name="drawer" ${c.shift_open?"":n`disabled`}><span><b>الدفع من درج الصندوق</b><small class="muted">${c.shift_open?"يُخصم من الوردية المفتوحة.":"لا توجد وردية مفتوحة الآن."}</small></span></label>`:""}
            <p class="form-error" role="alert" data-err></p>
            <div class="row"><button class="btn btn-gold" type="submit">تسجيل</button><button class="btn btn-soft" type="button" data-edit>تعديل البيانات</button></div>
          </form>
          <h4 class="led-h">الحركات</h4>
          ${o.length?n`<ul class="led-moves">${o.map(a=>n`
            <li class="${a.voided_at?"is-off":""}">
              <div><b>${s.kinds[a.kind]}</b> <span class="num">${h(a.amount)}</span>${a.invoice_no?n` · فاتورة <span class="num">${a.invoice_no}</span>`:""}
                <small class="muted">${E(a.at)}${a.by_name?` · ${a.by_name}`:""}${a.note?` · ${a.note}`:""}</small>
                ${a.voided_at?n`<small class="led-void">ملغاة: ${a.void_reason||""}</small>`:""}</div>
              ${!a.voided_at&&m?n`<button class="btn btn-sm btn-red" type="button" data-void="${a.id}">إلغاء</button>`:""}
            </li>`)}</ul>`:N("لا حركات بعد")}`)}d.addEventListener("click",async i=>{const o=i.target.closest("[data-kind]");if(o){e=o.dataset.kind;r();return}if(i.target.closest("[data-edit]")){v.close();S((c[s.key]||[]).find(m=>m.id===t));return}const p=i.target.closest("[data-void]");if(p){const m=await G("إلغاء الحركة","سبب الإلغاء");if(m==null)return;await L(p,async()=>{const{error:a}=await $.rpc(s.void,{p_id:Number(p.dataset.void),p_reason:String(m).trim()});if(a){w(A(a),"error");return}w("أُلغيت الحركة","ok");await k();r()})}});d.addEventListener("submit",i=>{i.preventDefault();const o=i.target;const p=M(o);const m=j(String(p.amount||"").replace(/[^\d]/g,""),0);const a=b("[data-err]",o);if(!m){a.textContent="اكتب المبلغ.";return}const f={p_ref:crypto.randomUUID(),[s.partyArg]:t,p_kind:e,p_amount:m,p_note:(p.note||"").trim()};if(u==="suppliers"){f.p_invoice=(p.invoice||"").trim();f.p_from_drawer=!!o.drawer?.checked}L(o.querySelector("[type=submit]"),async()=>{const{error:C}=await $.rpc(s.move,f);if(C){a.textContent=A(C);return}w("سُجّلت الحركة","ok");await k();r()})});r()}g.addEventListener("click",t=>{if(t.target.closest("[data-new]")){if(c)S(null);return}const l=t.target.closest("[data-open]");if(l)B(Number(l.dataset.open))});b("[data-q]",g).addEventListener("input",t=>{y=t.target.value.trim();if(c)O()});k();return()=>{}}}export const credit={mount:x("credit")};export const suppliers={mount:x("suppliers")};
