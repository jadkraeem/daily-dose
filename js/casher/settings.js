import{sb as b,html as p,setHTML as u,$ as m,toast as x,errMsg as g,withBusy as h,formData as _}from"../common.js?v=220";import{loadingTpl as y,errorTpl as w}from"./util.js?v=220";import{mountReport as $}from"./report-push.js?v=220";export function mount(r,l){async function c(){u(r,y());try{await l.loadSettings()}catch(e){u(r,w(e));return}f()}function f(){const e=l.settings;u(r,p`
      <div class="page-head"><h2>الإعدادات</h2></div>
      <form class="card" style="max-width:560px" novalidate>
        <div class="field"><label for="st-name">اسم الكافيه</label>
          <input class="input" id="st-name" name="cafe_name" maxlength="60" required value="${e.cafe_name}"></div>
        <div class="field"><label for="st-tag">العبارة في غلاف المنيو</label>
          <input class="input" id="st-tag" name="tagline" maxlength="120" value="${e.tagline??""}"></div>
        <div class="field"><label for="st-addr">العنوان (يظهر أسفل المنيو)</label>
          <input class="input" id="st-addr" name="address" maxlength="150" value="${e.address??""}"></div>
        <div class="grid-2">
          <div class="field"><label for="st-phone">رقم الهاتف</label>
            <input class="input" id="st-phone" name="phone" maxlength="40" dir="ltr" value="${e.phone??""}"></div>
          <div class="field"><label for="st-hours">أوقات الدوام</label>
            <input class="input" id="st-hours" name="opening_hours" maxlength="80" placeholder="يومياً 8 صباحاً – 12 ليلاً" value="${e.opening_hours??""}"></div>
        </div>
        <div class="field"><label for="st-cur">رمز العملة</label>
          <input class="input" id="st-cur" name="currency" maxlength="10" required value="${e.currency}"></div>
        <div class="grid-2">
          <div class="field"><label for="st-srv">رسوم الخدمة %</label>
            <input class="input" id="st-srv" name="service_percent" type="number" min="0" max="100" step="0.01" value="${Number(e.service_percent)}"></div>
          <div class="field"><label for="st-tax">الضريبة %</label>
            <input class="input" id="st-tax" name="tax_percent" type="number" min="0" max="100" step="0.01" value="${Number(e.tax_percent)}"></div>
        </div>
        <div class="field"><label for="st-late">يُعتبر الطلب متأخراً بعد (دقيقة)</label>
          <input class="input" id="st-late" name="late_minutes" type="number" min="1" max="240" step="1" value="${e.late_minutes}"></div>
        <label class="check" style="margin-bottom:8px"><input type="checkbox" name="wa_summary" ${e.wa_summary?p`checked`:""}> 📤 أظهر زر «ملخّص اليوم عبر واتساب» في النظرة العامة (اختياري)</label>
        <div class="field"><label for="st-wa">رقم واتساب صاحب المحل (مع رمز الدولة)</label>
          <input class="input" id="st-wa" name="owner_whatsapp" maxlength="20" inputmode="tel" dir="ltr" placeholder="09xxxxxxxx" value="${e.owner_whatsapp??""}"></div>
        <p class="muted" style="font-size:13px;margin-bottom:12px">الخدمة والضريبة تُحسبان على المبلغ بعد الخصم، وتُطبَّقان على الطلبات الجديدة فقط.</p>
        <p class="form-error" role="alert"></p>
        <button class="btn btn-gold" type="submit">حفظ الإعدادات</button>
      </form>
      <div id="report-box"></div>`);if(l.isManager)$(m("#report-box",r));const o=m("form",r);const n=m(".form-error",o);o.addEventListener("submit",async v=>{v.preventDefault();const t=_(o);const a={cafe_name:t.cafe_name.trim(),currency:t.currency.trim(),service_percent:Number(t.service_percent||0),tax_percent:Number(t.tax_percent||0),late_minutes:Number(t.late_minutes),tagline:(t.tagline||"").trim()||"أكثر من مجرد قهوة..",address:(t.address||"").trim()||null,phone:(t.phone||"").trim()||null,opening_hours:(t.opening_hours||"").trim()||null};a.wa_summary=!!t.wa_summary;const s=String(t.owner_whatsapp||"").trim().replace(/\s+/g," ");a.owner_whatsapp=s||null;const d=s.replace(/\D/g,"").length;if(s&&(!/^[0-9+ ()-]{7,25}$/.test(s)||d<7||d>15)){n.textContent="رقم الواتساب غير صحيح.";return}if(a.wa_summary&&!s){n.textContent="اكتب رقم الواتساب ليعمل زر الملخّص.";return}if(!a.cafe_name||!a.currency){n.textContent="اسم الكافيه والعملة مطلوبان.";return}if([a.service_percent,a.tax_percent].some(i=>!(i>=0&&i<=100))){n.textContent="النسب بين 0 و 100.";return}if(!Number.isInteger(a.late_minutes)||a.late_minutes<1||a.late_minutes>240){n.textContent="مدة التأخير بين 1 و 240 دقيقة.";return}await h(o.querySelector("[type=submit]"),async()=>{const{error:i}=await b.from("settings").update(a).eq("id",1);if(i){n.textContent=g(i);return}await l.loadSettings();n.textContent="";x("تم حفظ الإعدادات","success")})})}r.addEventListener("click",e=>{if(e.target.closest("[data-retry]"))c()});c()}
