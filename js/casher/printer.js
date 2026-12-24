import{sb as P,html as s,setHTML as C,$ as r,toast as c,formData as k,errMsg as q,withBusy as A}from"../common.js?v=220";import{kitchenTpl as M,receiptTpl as w,receiptDesign as _,RECEIPT_DEFAULT as u,RECEIPT_DISC as R,RECEIPT_STYLES as F}from"./receipt.js?v=220";import{printThermal as E,measureThermal as U,previewThermal as B,getPaper as S,setPaper as D,cleanPaper as G,PAPER_DEFAULT as H,LIMITS as T}from"./thermal.js?v=220";const b=()=>({id:"تجربة",order_type:"table",table_number:5,created_at:new Date().toISOString(),subtotal:650,discount:0,service:0,tax:0,pay_discount:65,pay_discount_pct:10,total:585,payment_method:"cash",amount_received:1e3,change_due:415,order_items:[{item_name:"قهوة تركية",qty:2,note:"بلا سكر",unit_price:150,unit_discount:0,line_total:300},{item_name:"بان كيك",qty:1,note:null,unit_price:350,unit_discount:0,line_total:350}]});const f={kitchen:"🎫 ورقة المطبخ",invoice:"🧾 فاتورة الزبون"};const O={font:"حجم الخط %",min:"أقل طول للورقة (ملم)",extra:"فراغ في آخر الورقة (ملم)"};export function mount(i,o){const g=t=>t==="kitchen"?M(b()):w(b(),o.settings);function d(){const t=S();C(i,s`
      <div class="page-head"><h2>إعدادات الطباعة</h2></div>
      ${o.isManager?L():""}
      <h3 style="margin-bottom:6px">📏 قياس الورق</h3>
      <p class="muted" style="margin-bottom:12px">تُحفظ على <b>هذا الجهاز</b> فقط، فاضبطها على الحاسوب المتصل بالطابعة.</p>
      <form data-paper-form novalidate style="max-width:760px">
        <div class="card" style="margin-bottom:12px"><div class="field" style="margin:0"><label for="pr-width">عرض ورق الطابعة</label>
          <select class="input" id="pr-width" name="width">
            <option value="80" ${t.width===80?s`selected`:""}>80 ملم (العريض)</option>
            <option value="58" ${t.width===58?s`selected`:""}>58 ملم (الضيق)</option></select></div></div>
        <div class="grid-2">
          ${Object.entries(f).map(([e,a])=>s`<section class="card" data-kind="${e}">
            <h3 style="margin-bottom:10px">${a}</h3>
            ${Object.entries(O).map(([n,I])=>s`<div class="field"><label for="pr-${e}-${n}">${I}</label>
              <input class="input num" id="pr-${e}-${n}" name="${e}_${n}" type="number" inputmode="numeric" min="${T[n][0]}" max="${T[n][1]}" step="1" value="${t[e][n]}"></div>`)}
            <p class="muted" style="font-size:13px;margin-bottom:10px">طول ورقة التجربة: <b class="num" data-len></b> ملم</p>
            <button class="btn btn-sm" type="button" data-test="${e}">🖨️ اطبع تجربة</button>
          </section>`)}
        </div>
        <p class="muted" style="font-size:13px;margin:12px 0">أقصر ورقة هي عرض الورق + ١ (أي ٨١ ملم على ورق ٨٠)، لأن الأقصر تُطبع بالعرض. في نافذة الطباعة اختر الهوامش «بلا». وفي تعريف الطابعة على ويندوز اختر ورق اللفة المستمرة (S80 x 3276).</p>
        <div class="row"><button class="btn btn-gold" type="submit">حفظ</button>
          <button class="btn" type="button" data-reset>استعادة الأصلي</button></div>
      </form>
      <section class="card kiosk-card" style="max-width:760px;margin-top:14px">
        <h3 style="margin-bottom:6px">⚡ طباعة مباشرة بدون نافذة</h3>
        <p class="muted" style="margin-bottom:10px">تتيح طباعة الفواتير وأوراق المطبخ تلقائياً دون ظهور نافذة الطباعة. تُضبط مرة واحدة على حاسوب الكاشير، وتعمل مع التطبيق المثبّت.</p>
        <ol class="kiosk-steps">
          <li>نزّل الأداة: <a class="btn btn-sm btn-gold" href="downloads/daily-dose-print.bat" download>⬇ أداة الطباعة المباشرة</a></li>
          <li>افتح الملف الذي نزّلته بنقرتين. إذا ظهر تحذير أزرق من ويندوز فاختر: «More info» ← «Run anyway».</li>
          <li>أغلق كل نوافذ Chrome و Edge، واجعل طابعة الفواتير <b>الطابعة الافتراضية</b> في ويندوز.</li>
          <li>افتح الكاشير من أيقونته واطبع «تجربة» من الأعلى: يجب أن تُطبع دون نافذة.</li>
        </ol>
        <p class="muted" style="font-size:12px;margin-top:8px">هل تريد إعادة النافذة؟ <a href="downloads/daily-dose-print-undo.bat" download>نزّل أداة الرجوع</a> وشغّلها بالطريقة نفسها.</p>
      </section>`);y();h()}let l=_(o.settings?.receipt);const j={cup:"رمز الفنجان ☕ بجانب الاسم",address:"العنوان",phone:"رقم المحل",price:"عمود سعر الواحدة",count:"عدد القطع",totalDark:"الإجمالي بخلفية سوداء"};function L(){const t=l;return s`<section class="card receipt-design">
      <form data-design novalidate>
        <h3>🧾 شكل الفاتورة وعبارة النهاية</h3>
        <p class="muted" style="font-size:13px;margin-bottom:12px">تُحفظ للمحل كله، وتصل إلى كل أجهزة الكاشير.</p>
        <div class="field"><label>الشكل</label><div class="seg seg-wide" data-styles>
          ${Object.entries(F).map(([e,a])=>s`<button type="button" class="${t.style===e?"on":""}" data-style="${e}">${a}</button>`)}</div></div>
        <div class="field"><label for="rc-title">الاسم في الأعلى</label>
          <input class="input" id="rc-title" name="title" maxlength="40" value="${t.title}" placeholder="${o.settings?.cafe_name||"Daily Dose"}"></div>
        <div class="field"><label for="rc-size">حجم الاسم</label><select class="input" id="rc-size" name="titleSize">
          <option value="normal" ${t.titleSize==="normal"?s`selected`:""}>عادي</option><option value="big" ${t.titleSize==="big"?s`selected`:""}>كبير</option></select></div>
        <div class="field"><label for="rc-head">عبارة تحت الاسم (اختياري)</label>
          <textarea class="input" id="rc-head" name="header" rows="2" maxlength="120" placeholder="مثلًا: أهلًا وسهلًا">${t.header}</textarea></div>
        <div class="field"><label for="rc-foot">عبارة النهاية</label>
          <textarea class="input" id="rc-foot" name="footer" rows="2" maxlength="200">${t.footer}</textarea></div>
        <div class="field"><label for="rc-foot2">سطر صغير تحتها (اختياري)</label>
          <textarea class="input" id="rc-foot2" name="footer2" rows="2" maxlength="200" placeholder="مثلًا: تابعونا على إنستغرام daily_dose_cafesy">${t.footer2}</textarea></div>
        <div class="field"><label for="rc-disc">السعر بعد الخصم</label><select class="input" id="rc-disc" name="disc">
          ${Object.entries(R).map(([e,a])=>s`<option value="${e}" ${t.disc===e?s`selected`:""}>${a}</option>`)}</select></div>
        <div class="field"><label>ما يظهر في الفاتورة</label><div class="rc-flags">
          ${Object.entries(j).map(([e,a])=>s`<label class="check"><input type="checkbox" name="${e}" ${t[e]?s`checked`:""}> ${a}</label>`)}</div></div>
        <p class="form-error" role="alert"></p>
        <div class="row"><button class="btn btn-gold" type="submit">💾 حفظ شكل الفاتورة</button>
          <button class="btn" type="button" data-design-test>🖨️ اطبع تجربة</button>
          <button class="btn btn-ghost" type="button" data-design-reset>استعادة الأصلي</button></div>
      </form>
      <div class="rc-preview"><small class="muted">معاينة</small><div data-preview></div></div>
    </section>`}function p(){const t=r("[data-design]",i);const e={style:r("[data-style].on",t)?.dataset.style};Object.keys(u).filter(a=>a!=="style").forEach(a=>{e[a]=typeof u[a]==="boolean"?t.elements[a].checked:t.elements[a].value});return _(e)}const v=()=>w(b(),{...o.settings,receipt:l});function h(){const t=r("[data-preview]",i);if(t)B(v(),S(),t)}async function z(t){const e=r("[data-design] .form-error",i);e.textContent="";await A(t,async()=>{const{error:a}=await P.from("settings").update({receipt:l}).eq("id",1);if(a){e.textContent=q(a);return}o.settings.receipt=l;await o.loadSettings().catch(()=>{});c("حُفظ شكل الفاتورة","success")})}const m=()=>{const t=k(r("[data-paper-form]",i));return G({width:t.width,...Object.fromEntries(Object.keys(f).map(e=>[e,Object.fromEntries(Object.keys(O).map(a=>[a,t[`${e}_${a}`]]))]))})};function y(){const t=m();Object.keys(f).forEach(e=>{r(`[data-kind="${e}"] [data-len]`,i).textContent=U(g(e),t)})}function $(t,e){try{D(t);c(e,"success")}catch{c("تعذّر الحفظ على هذا الجهاز.","error")}d()}const x=()=>{l=p();h()};i.addEventListener("input",t=>t.target.closest("[data-design]")?x():y());i.addEventListener("submit",t=>{t.preventDefault();if(t.target.matches("[data-design]")){l=p();return z(t.target.querySelector("[type=submit]"))}return $(m(),"انحفظت إعدادات الطباعة")});i.addEventListener("click",t=>{const e=t.target.closest("[data-style]");if(e){i.querySelectorAll("[data-style]").forEach(n=>n.classList.toggle("on",n===e));return x()}if(t.target.closest("[data-design-test]")){l=p();return E(v())}if(t.target.closest("[data-design-reset]")){l={...u};d();return c("عاد الشكل الأصلي في المعاينة. اضغط «حفظ» لتثبيته.")}if(t.target.closest("[data-reset]"))return $(H,"رجعت الإعدادات الأصلية");const a=t.target.closest("[data-test]");if(!a)return void 0;try{D(m())}catch{}d();return E(g(a.dataset.test))});d()}
