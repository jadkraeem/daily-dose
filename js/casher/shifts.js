import{sb as p,html as a,setHTML as h,$ as c,money as s,fmtDateTime as v,errMsg as g,toast as _,withBusy as L,confirmDialog as D,formData as T}from"../common.js?v=220";import{queue as z}from"../offline.js?v=220";import{loadingTpl as E,errorTpl as S,emptyTpl as B,intOr as $}from"./util.js?v=220";import{printThermal as M}from"./thermal.js?v=220";import{shiftTpl as F}from"./receipt.js?v=220";import{logPrint as N}from"./printlog.js?v=220";export function mount(r,y){let b=[];async function m(){h(r,E());await y.refreshShift();const{data:t,error:n}=await p.from("shifts").select("*").order("opened_at",{ascending:false}).limit(30);if(n){h(r,S(n));return}const o=new Map(((await p.from("profiles").select("id, full_name")).data||[]).map(e=>[e.id,e.full_name]));b=t.map(e=>({...e,opener:o.get(e.opened_by),closer:o.get(e.closed_by)}));q()}const C=t=>t==null?"—":t===0?a`<span class="badge badge-ok">مطابق ✓</span>`:t>0?a`<span class="badge badge-warn num">زيادة ${s(t)}</span>`:a`<span class="badge badge-danger num">نقص ${s(-t)}</span>`;function q(){const t=y.shift;h(r,a`
      ${t?a`
        ${t.blind?a`<div class="kpis">
          <div class="kpi"><small>بداية الصندوق</small><b>${s(t.opening_cash)}</b></div>
          <div class="kpi"><small>طلبات محصّلة</small><b class="num">${t.paid_orders}</b></div>
        </div>`:a`<div class="kpis">
          <div class="kpi"><small>بداية الصندوق</small><b>${s(t.opening_cash)}</b></div>
          <div class="kpi ok"><small>💵 مبيعات كاش</small><b>${s(t.cash_sales)}</b></div>
          <div class="kpi"><small>💳 مبيعات بطاقة</small><b>${s(t.card_sales)}</b></div>
          <div class="kpi danger"><small>مصاريف من الصندوق</small><b>${s(t.cash_expenses)}</b></div>
          ${t.other_in?a`<div class="kpi"><small>عربون الطلبات المسبقة</small><b>${s(t.other_in)}</b></div>`:""}
          <div class="kpi gold"><small>المتوقع في الصندوق الآن</small><b>${s(t.expected_cash)}</b></div>
          <div class="kpi"><small>طلبات محصّلة</small><b class="num">${t.paid_orders}</b></div>
        </div>`}
        <div class="card section" style="max-width:560px">
          <h3 style="font-size:17px;margin-bottom:4px">🔒 إغلاق الوردية</h3>
          <p class="muted" style="font-size:13px;margin-bottom:12px">فُتحت ${v(t.opened_at)} بواسطة ${t.opened_by??"—"}.
            عدّ الكاش الموجود فعلياً في الصندوق واكتبه هنا؛ النظام يحسب الزيادة أو النقص.</p>
          ${t.unpaid_open?a`<p class="badge badge-unpaid" style="margin-bottom:10px">تنبيه: يوجد ${t.unpaid_open} طلب غير محصّل.</p>`:""}
          <form data-close-form novalidate>
            <div class="field"><label for="sh-count">الكاش المعدود في الصندوق</label>
              <input class="input num" id="sh-count" name="counted" type="number" min="0" step="1" inputmode="numeric" required></div>
            <div class="pay-change num hidden" data-diff></div>
            <div class="field"><label for="sh-note">ملاحظة (اختياري)</label><input class="input" id="sh-note" name="note" maxlength="300"></div>
            <p class="form-error" role="alert"></p>
            <button class="btn btn-gold" type="submit">إغلاق الوردية</button>
          </form>
        </div>`:a`
        <div class="card section" style="max-width:520px">
          <h3 style="font-size:17px;margin-bottom:4px">🔓 فتح وردية جديدة</h3>
          <p class="muted" style="font-size:13px;margin-bottom:12px">اكتب مبلغ الكاش الموجود في الصندوق عند بداية الوردية (الفكّة). لا يمكن التحصيل بدون وردية مفتوحة.</p>
          <form data-open-form novalidate>
            <div class="field"><label for="sh-open">كاش بداية الوردية</label>
              <input class="input num" id="sh-open" name="opening" type="number" min="0" step="1" inputmode="numeric" value="0" required></div>
            <p class="form-error" role="alert"></p>
            <button class="btn btn-gold" type="submit">فتح الوردية</button>
          </form>
        </div>`}

      <div class="section"><h3>سجل الورديات</h3>
        ${b.length?a`<div class="table-wrap"><table class="data">
          <thead><tr><th>#</th><th>الفتح</th><th>الإغلاق</th><th>البداية</th><th>المتوقع</th><th>المعدود</th><th>الفرق</th><th></th></tr></thead>
          <tbody>${b.map(e=>a`<tr data-id="${e.id}">
            <td class="num">${e.id}</td>
            <td class="num" style="font-size:12px">${v(e.opened_at)}<br><span class="muted">${e.opener??""}</span></td>
            <td class="num" style="font-size:12px">${e.closed_at?v(e.closed_at):a`<span class="badge badge-ok">مفتوحة</span>`}<br><span class="muted">${e.closer??""}</span></td>
            <td class="num">${s(e.opening_cash)}</td>
            <td class="num">${e.expected_cash!=null?s(e.expected_cash):"—"}</td>
            <td class="num">${e.counted_cash!=null?s(e.counted_cash):"—"}</td>
            <td>${C(e.difference)}</td>
            <td>${e.status==="closed"?a`<button class="btn btn-sm btn-ghost" data-print type="button">🖨 تقرير</button>`:""}</td>
          </tr>`)}</tbody></table></div>`:B("لا توجد ورديات بعد")}
      </div>`);const n=c("[data-close-form]",r);if(n){const e=c("#sh-count",n);const d=c("[data-diff]",n);e.addEventListener("input",()=>{if(t.blind)return;const l=$(e.value);if(l===null){d.classList.add("hidden");return}const i=l-Number(t.expected_cash);d.classList.remove("hidden");d.classList.toggle("bad",i<0);d.textContent=i===0?"الصندوق مطابق ✓":i>0?`زيادة: ${s(i)}`:`نقص: ${s(-i)}`});n.addEventListener("submit",async l=>{l.preventDefault();const i=c(".form-error",n);const k=T(n);const u=$(k.counted);if(u===null||u<0){i.textContent="اكتب المبلغ المعدود.";return}if(z().length){i.textContent=`لديك ${z().length} عملية محفوظة على هذا الجهاز ولم تُرفع بعد. يرجى انتظار عودة الإنترنت واكتمال الرفع (الشريط في الأعلى)، ثم إغلاق الوردية.`;return}if(!await D(`إغلاق الوردية بمبلغ معدود ${s(u)}؟`,{okLabel:"إغلاق الوردية"}))return;await L(n.querySelector("[type=submit]"),async()=>{const{data:f,error:w}=await p.rpc("close_shift",{p_counted_cash:u,p_note:(k.note||"").trim()||null});if(w){i.textContent=g(w);return}_(f.difference===0?"تم إغلاق الوردية — الصندوق مطابق ✓":`تم إغلاق الوردية — الفرق ${s(f.difference)}`,f.difference===0?"success":"error",6e3);x(f);m()})})}const o=c("[data-open-form]",r);if(o){o.addEventListener("submit",async e=>{e.preventDefault();const d=c(".form-error",o);const l=$(T(o).opening);if(l===null||l<0){d.textContent="اكتب مبلغاً صحيحاً (0 أو أكثر).";return}await L(o.querySelector("[type=submit]"),async()=>{const{error:i}=await p.rpc("open_shift",{p_opening_cash:l});if(i){d.textContent=g(i);return}_("تم فتح الوردية ✓","success");m()})})}}function x(t){M(F(t));N("shift",t)}r.addEventListener("click",async t=>{if(t.target.closest("[data-retry]"))return m();const n=t.target.closest("[data-print]");if(n){const{data:o,error:e}=await p.rpc("shift_summary",{p_shift_id:Number(n.closest("[data-id]").dataset.id)});if(e){_(g(e),"error");return}x(o)}});m()}
