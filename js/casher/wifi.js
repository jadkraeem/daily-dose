import{sb as f,html as i,setHTML as h,$ as u,$$ as $,toast as w,errMsg as z,withBusy as T,confirmDialog as L}from"../common.js?v=220";import{loadingTpl as N,errorTpl as S,switchTpl as I}from"./util.js?v=220";export function mount(s,x){let a=false;let e=[];let n=null;let c="";async function b(){h(s,N());const[t,r]=await Promise.all([f.from("settings").select("*").maybeSingle(),f.rpc("my_network_ip")]);if(t.error){h(s,S(t.error));return}a=t.data.wifi_lock;c=t.data.wifi_message||"";e=[...t.data.allowed_networks||[]];n=r.error?null:r.data;o()}const g=()=>n?.ip&&e.some(t=>C(n.ip,t));function o(){h(s,i`
      <div class="page-head"><h2>شبكة الواي فاي</h2>
        ${a?i`<span class="badge badge-ok">🔒 القفل مفعّل</span>`:i`<span class="badge">🔓 القفل متوقف</span>`}</div>

      <div class="card section" style="max-width:640px">
        <p style="margin-bottom:10px">عند تفعيل القفل، <b>لا يستطيع أحد رؤية المنيو أو إرسال طلب إلا من شبكة الكافيه</b>.
          من يحفظ صورة QR ويحاول الطلب من خارج الكافيه سيُرفض طلبه من قاعدة البيانات مباشرة.</p>
        <p class="muted" style="font-size:13px">لوحة الكاشير والمطبخ لا تتأثر بالقفل.</p>
      </div>

      <div class="card section" style="max-width:640px">
        <h3 style="font-size:16px;margin-bottom:8px">عنوان شبكتك الآن</h3>
        ${n?.ip?i`<p><b class="num" dir="ltr">${n.ip}</b>
            ${g()?i` <span class="badge badge-ok">ضمن القائمة</span>`:i` <span class="badge badge-warn">ليس ضمن القائمة</span>`}</p>
          <p class="muted" style="font-size:13px;margin:6px 0 10px">تأكد أن هذا الجهاز متصل بواي فاي الكافيه (وليس بيانات الجوال) قبل استخدام هذا العنوان.</p>
          <button class="btn" data-use-mine type="button" ${g()?i`disabled`:""}>+ استخدم شبكتي الحالية</button>`:i`<p class="muted">تعذّر معرفة عنوان الشبكة الحالي.</p>`}
      </div>

      <div class="card section" style="max-width:640px">
        <h3 style="font-size:16px;margin-bottom:8px">الشبكات المسموحة</h3>
        <div data-list>${e.length?e.map((t,r)=>i`
          <div class="row" style="margin-bottom:8px" data-i="${r}">
            <input class="input num" dir="ltr" data-net value="${t}" style="flex:1" aria-label="عنوان الشبكة">
            <button class="btn btn-sm btn-danger" data-remove type="button">حذف</button>
          </div>`):i`<p class="muted" style="margin-bottom:8px">لا توجد عناوين بعد.</p>`}</div>
        <button class="btn btn-sm" data-add type="button" ${e.length>=10?i`disabled`:""}>+ إضافة عنوان يدوياً</button>

        <hr style="border:0;border-top:1px solid var(--line);margin:16px 0">
        <label class="row" style="justify-content:space-between;margin-bottom:14px">
          <span><b>تفعيل القفل</b><br><span class="muted" style="font-size:13px">الطلب فقط من الشبكات أعلاه</span></span>
          ${I(i`data-lock`,a,false,"تفعيل القفل")}
        </label>
        <p class="form-error" role="alert"></p>
        <button class="btn btn-gold" data-save type="button">حفظ</button>
      </div>

      <div class="card section" style="max-width:640px">
        <h3 style="font-size:16px;margin-bottom:8px">رسالة الزبون خارج الشبكة</h3>
        <textarea class="input" data-msg maxlength="300" rows="3" style="min-height:80px" placeholder="تعمل هذه الصفحة على شبكة الواي فاي الخاصة بديلي دوز. يرجى الاتصال بشبكة الكافيه، وإيقاف VPN إن كان يعمل.">${c}</textarea>
        <p class="muted" style="font-size:12px;margin:6px 0 10px">اتركها فارغة لتعود الرسالة الأصلية.</p>
        <button class="btn btn-sm btn-gold" data-save-msg type="button">حفظ الرسالة</button>
      </div>

      <div class="card" style="max-width:640px">
        <h3 style="font-size:16px;margin-bottom:8px">⚠️ مهم</h3>
        <ul class="muted" style="font-size:13px;padding-inline-start:18px;line-height:1.9">
          <li>عنوان إنترنت الكافيه قد يتغير عند إعادة تشغيل الراوتر أو من مزوّد الإنترنت. إذا اشتكى الزبائن أن المنيو لا يفتح وهم على الواي فاي، افتح هذه الصفحة من جهاز متصل بالواي فاي واضغط "استخدم شبكتي الحالية" ثم "حفظ".</li>
          <li>الزبون الذي يستخدم بيانات الجوال (4G) لن يستطيع الطلب؛ ستظهر له رسالة تطلب الاتصال بالواي فاي.</li>
          <li>إذا كان للكافيه أكثر من خط إنترنت، أضف عنوان كل خط.</li>
        </ul>
      </div>`)}function p(){return $("[data-net]",s).map(t=>t.value.trim()).filter(Boolean)}s.addEventListener("click",async t=>{if(t.target.closest("[data-retry]"))return b();if(t.target.closest("[data-use-mine]")&&n?.suggested){e=p();e.push(n.suggested);a=u("[data-lock]",s).checked;o();return}if(t.target.closest("[data-add]")){e=p();e.push("");a=u("[data-lock]",s).checked;o();$("[data-net]",s).pop()?.focus();return}const r=t.target.closest("[data-remove]");if(r){e=p();const l=Number(r.closest("[data-i]").dataset.i);e.splice(l,1);a=u("[data-lock]",s).checked;o();return}const v=t.target.closest("[data-save-msg]");if(v){return T(v,async()=>{const{data:l,error:d}=await f.rpc("set_wifi_message",{p_text:u("[data-msg]",s).value});if(d){w(d.code==="PGRST202"?"قاعدة البيانات تحتاج إلى ملف التحديث dd_0020.":z(d),"error");return}c=l||"";w("انحفظت الرسالة","success")})}const k=t.target.closest("[data-save]");if(k){const l=u(".form-error",s);l.textContent="";const d=p();const y=u("[data-lock]",s).checked;if(y&&!d.length){l.textContent="أضف عنوان شبكة واحد على الأقل قبل تفعيل القفل.";return}if(y&&n?.ip&&!d.some(m=>C(n.ip,m))){const m=await L("شبكتك الحالية ليست ضمن القائمة. إذا كنت داخل الكافيه الآن فالأرجح أن العنوان خاطئ وسيُمنع الزبائن من الطلب. هل تريد المتابعة؟",{okLabel:"متابعة على أي حال",danger:true});if(!m)return}await T(k,async()=>{const{data:m,error:_}=await f.rpc("set_wifi_lock",{p_enabled:y,p_networks:d});if(_){l.textContent=z(_);return}a=m.wifi_lock;e=[...m.allowed_networks];x.settings.wifi_lock=a;o();w(a?"تم تفعيل قفل الواي فاي":"تم الحفظ — القفل متوقف","success")})}});b()}function C(s,x){const[a,e]=String(x).split("/");if(!s.includes("."))return true;if(!a.includes("."))return false;const n=e===void 0?32:Number(e);const c=g=>g.split(".").reduce((o,p)=>(o<<8)+(Number(p)&255),0)>>>0;const b=n===0?0:~0<<32-n>>>0;return(c(s)&b)===(c(a)&b)}
