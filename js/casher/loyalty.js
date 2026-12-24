import{sb as u,html as r,setHTML as w,$ as p,errMsg as m,toast as d,withBusy as q,confirmDialog as x,openModal as g,formData as h,fmtDateTime as z}from"../common.js?v=220";import{loadingTpl as A,errorTpl as B,emptyTpl as G,intOr as $}from"./util.js?v=220";import{scanCard as H}from"./scan.js?v=220";import{wheelGet as D,openWheel as O,wheelSettings as R}from"./wheel.js?v=220";export function mount(b,k){let c=[];let f="";let y=null;w(b,r`
    <div class="page-head"><h2>بطاقات الولاء</h2>
      <div class="row"><button class="btn btn-gold" data-add type="button">+ بطاقة لزبون</button>
        ${k.can("loyalty")?r`<button class="btn" data-settings type="button">⚙️ إعدادات البطاقة</button>
          <button class="btn" data-wheel-set type="button">عجلة الحظ</button>`:""}</div></div>
    <form class="row" data-search novalidate style="margin-bottom:14px">
      <input class="input" name="q" placeholder="رقم الجوال، الاسم، أو رمز البطاقة" aria-label="بحث عن بطاقة" style="max-width:360px">
      <button class="btn" type="submit">🔍 بحث</button>
      <button class="btn btn-gold" type="button" data-scan>📷 مسح البطاقة</button>
    </form>
    <div data-list>${A()}</div>`);const L=p("[data-list]",b);async function i(){if(!y)y=await D();const{data:t,error:n}=await u.rpc("loyalty_find",{p_query:f});if(n){w(L,B(n));return}c=t;_()}function _(){w(L,c.length?r`<div class="orders-grid">${c.map(t=>{const n=t.stamps>=t.needed;const a=y?.on&&(n||t.free_spins>0);return r`<article class="order" data-code="${t.code}">
        <div class="order-head"><b>${t.name}</b><span class="badge ${n?"badge-ok":""}">${n?"🎁 الهدية جاهزة":`${t.stamps} / ${t.needed}`}</span></div>
        <div class="order-body">
          <div class="stamp-dots" aria-label="${t.stamps} من ${t.needed} أختام">${Array.from({length:t.needed},(o,e)=>r`<i class="${e<t.stamps?"on":""}"></i>`)}</div>
          <div class="muted" style="font-size:12px"><span class="num" dir="ltr">${t.phone}</span> · هدايا: ${t.rewards_redeemed}<br>
            ${t.last_stamp_at?`آخر ختم ${z(t.last_stamp_at)}`:"بدون أختام بعد"}</div>
        </div>
        <div class="order-foot">
          <button class="btn btn-sm btn-gold" data-act="loyalty_stamp" type="button">+ ختم</button>
          ${a?r`<button class="btn btn-sm btn-ok" data-spin type="button">لفّ عجلة الحظ${t.free_spins>0?r` <span class="num">(${t.free_spins} مجانية)</span>`:""}</button>`:n?r`<button class="btn btn-sm btn-ok" data-act="loyalty_redeem" type="button">🎁 تسليم الهدية</button>`:""}
          <button class="btn btn-sm btn-ghost" data-act="loyalty_unstamp" type="button">↩ تراجع</button>
          <button class="btn btn-sm btn-ghost" data-link type="button">📲 رابط البطاقة</button>
          ${k.can("loyalty")?r`<button class="btn btn-sm btn-ghost" data-edit type="button">تعديل</button>
            <button class="btn btn-sm btn-danger" data-delete type="button">🗑 حذف</button>`:""}
        </div></article>`})}</div>`:G(f?"ما لقينا بطاقة":"لا توجد بطاقات بعد","يسجّل الزبون من صفحة «بطاقتي» في المنيو، أو أنشئ له بطاقة من هنا."))}function C(){const t=g("بطاقة جديدة",r`
      <form novalidate>
        <div class="field"><label for="l-name">اسم الزبون</label><input class="input" id="l-name" name="name" maxlength="60" required></div>
        <div class="field"><label for="l-phone">رقم الجوال</label><input class="input" id="l-phone" name="phone" inputmode="tel" dir="ltr" placeholder="09xx xxx xxx" required></div>
        <p class="form-error" role="alert"></p><button class="btn btn-gold" type="submit">إنشاء</button>
      </form>`);const n=p("form",t.body);n.addEventListener("submit",async a=>{a.preventDefault();const o=h(n);await q(n.querySelector("[type=submit]"),async()=>{const{data:e,error:s}=await u.rpc("loyalty_staff_create",{p_name:o.name,p_phone:o.phone});if(s){p(".form-error",n).textContent=m(s);return}t.close();d("انعملت البطاقة","success");f=e.code;i()})})}async function S(){const{data:t,error:n}=await u.from("loyalty_settings").select("*").maybeSingle();if(n)return d(m(n),"error");const a=(s,l,v,E,M)=>r`<div class="field"><label for="ls-${s}">${l}</label>
      <input class="input num" id="ls-${s}" name="${s}" type="number" min="${E}" max="${M}" value="${v}"></div>`;const o=g("إعدادات بطاقة الأختام",r`
      <form novalidate>
        ${a("needed","عدد الأختام حتى الهدية",t.stamps_needed,2,30)}
        <div class="field"><label for="ls-reward">الهدية</label><input class="input" id="ls-reward" name="reward" maxlength="60" value="${t.reward}"></div>
        ${a("welcome","أختام ترحيبية للبطاقة الجديدة",t.welcome_stamps,0,5)}
        ${a("limit","أقصى أختام في اليوم للبطاقة (0 = بلا حد)",t.daily_limit,0,20)}
        <div class="field"><label for="ls-note">رسالة تظهر على البطاقة</label><input class="input" id="ls-note" name="note" maxlength="200" value="${t.card_note}"></div>
        <label class="check" style="margin-bottom:8px"><input type="checkbox" name="active" ${t.active?r`checked`:""}> البطاقة مفعّلة</label>
        <label class="check" style="margin-bottom:12px"><input type="checkbox" name="signup" ${t.allow_signup?r`checked`:""}> يستطيع الزبون التسجيل من جواله</label>
        <p class="form-error" role="alert"></p><button class="btn btn-gold" type="submit">حفظ</button>
      </form>`);const e=p("form",o.body);e.addEventListener("submit",async s=>{s.preventDefault();const l=h(e);const{error:v}=await u.rpc("loyalty_save_settings",{p_needed:$(l.needed),p_reward:l.reward,p_welcome:$(l.welcome,0),p_limit:$(l.limit,0),p_note:l.note,p_active:!!l.active,p_signup:!!l.signup});if(v){p(".form-error",e).textContent=m(v);return}o.close();d("تم الحفظ","success");i()})}function T(t){const n=g(`تعديل بطاقة — ${t.name}`,r`
      <form novalidate>
        <div class="field"><label for="le-name">الاسم</label><input class="input" id="le-name" name="name" maxlength="60" value="${t.name}"></div>
        <div class="field"><label for="le-phone">رقم الجوال</label><input class="input" id="le-phone" name="phone" dir="ltr" value="${t.phone}"></div>
        <div class="field"><label for="le-st">الأختام</label><input class="input num" id="le-st" name="stamps" type="number" min="0" max="100" value="${t.stamps}"></div>
        <p class="form-error" role="alert"></p><button class="btn btn-gold" type="submit">حفظ</button>
      </form>`);const a=p("form",n.body);a.addEventListener("submit",async o=>{o.preventDefault();const e=h(a);const{error:s}=await u.rpc("loyalty_edit_card",{p_code:t.code,p_name:e.name,p_phone:e.phone,p_stamps:$(e.stamps)});if(s){p(".form-error",a).textContent=m(s);return}n.close();d("تم الحفظ","success");i()})}b.addEventListener("submit",t=>{if(!t.target.matches("[data-search]"))return;t.preventDefault();f=String(h(t.target).q||"").trim();i()});b.addEventListener("click",async t=>{if(t.target.closest("[data-retry]"))return i();if(t.target.closest("[data-add]"))return C();if(t.target.closest("[data-scan]")){const e=await H();if(!e)return;f=e;b.querySelector("[data-search] input").value=e;return i()}if(t.target.closest("[data-settings]"))return S();if(t.target.closest("[data-wheel-set]")){const e=await D();return R(e,()=>{y=null;i()})}const n=t.target.closest("[data-code]");if(!n)return;const a=c.find(e=>e.code===n.dataset.code);if(t.target.closest("[data-edit]"))return T(a);if(t.target.closest("[data-spin]")){O(a,y,e=>{if(!e)return;c=c.map(s=>s.code===e.code?{...s,...e}:s);_()});return}if(t.target.closest("[data-delete]")){if(!await x(`حذف بطاقة «${a.name}»؟ ستُحذف أختامه (${a.stamps}) ولا يمكن استرجاعها.`,{danger:true,okLabel:"متابعة"}))return;if(!await x(`تأكيد أخير: حذف بطاقة «${a.name}» نهائياً؟`,{danger:true,okLabel:"حذف نهائي"}))return;const{error:e}=await u.rpc("loyalty_delete_card",{p_code:a.code});if(e)return d(m(e),"error",6e3);d("انحذفت البطاقة","success");return i()}if(t.target.closest("[data-link]")){const e=new URL(`loyalty.html?c=${a.code}`,location.href).href;try{await navigator.clipboard.writeText(e);d("نُسخ رابط البطاقة، ويمكنك إرساله إلى الزبون","success")}catch{g("رابط البطاقة",r`<input class="input" dir="ltr" readonly value="${e}">`)}return}const o=t.target.closest("[data-act]");if(!o)return;if(o.dataset.act==="loyalty_redeem"&&!await x(`تسليم «${a.reward}» لـ${a.name}؟`,{okLabel:"تم التسليم"}))return;await q(o,async()=>{const{data:e,error:s}=await u.rpc(o.dataset.act,{p_code:a.code});if(s){d(m(s),"error");return}c=c.map(l=>l.code===e.code?e:l);_();d(`${e.name}: ${e.stamps} / ${e.needed}`,"success")})});i()}
