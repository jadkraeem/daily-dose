import{sb as c,html as o,setHTML as w,$ as l,raw as C,toast as u,errMsg as f,withBusy as L,confirmDialog as T,formData as E,openModal as M,safeUrl as x}from"../common.js?v=220";import{loadingTpl as S,errorTpl as z,emptyTpl as U,printTpl as k,intOr as N,uploadPhoto as R}from"./util.js?v=220";export function tableUrl(s){const a=new URL("index.html",location.href);a.search=`?table=${s==="takeaway"?"takeaway":Number(s)}`;a.hash="";return a.href}function v(s){const a=window.qrcode(0,"M");a.addData(tableUrl(s));a.make();return C(a.createSvgTag({cellSize:6,margin:2,scalable:true}))}const _=s=>o`<div class="qr-print">${s.map(a=>o`<div>${v(a.number)}<b>Daily Dose · طاولة ${a.number}${a.label?` · ${a.label}`:""}</b><span>امسح الرمز للطلب</span></div>`)}</div>`;export function mount(s){let a=[];w(s,o`
    <div class="page-head"><h2>إدارة طاولات الكافتيريا</h2>
      <button class="btn" data-print-all type="button">🖨 طباعة كل الرموز</button></div>
    <form class="panel" data-form novalidate>
      <div class="field"><label for="tb-num">رقم الطاولة الجديدة</label><input class="input num" id="tb-num" name="number" type="number" min="1" max="999" step="1" inputmode="numeric"></div>
      <button class="btn btn-add" type="submit">+ إضافة طاولة</button>
      <p class="form-error" role="alert"></p>
    </form>
    <div data-list>${S()}</div>`);const d=l("[data-form]",s);const q=l("[data-list]",s);async function i(){const{data:r,error:n}=await c.from("cafe_tables").select("*").order("number");if(n){w(q,z(n));return}a=r;l("#tb-num",s).placeholder=`مثال: ${Math.max(0,...a.map(t=>t.number))+1}`;w(q,o`<div class="cards">
      <article class="tile qr-tile" data-takeaway>
        <header><b>🥡 سفري</b><span class="badge badge-gold">للكاشير</span></header>
        <div class="qr-box">${v("takeaway")}</div>
        <p class="muted" style="font-size:12px">ضعه عند الكاشير ليطلب الزبون ويكتب اسمه ورقمه.</p>
        <footer><button class="btn btn-sm btn-soft" data-print-takeaway type="button">🖨 طباعة</button></footer>
      </article>
      ${a.map(t=>o`
      <article class="tile qr-tile ${t.active?"":"off"}" data-table="${t.id}">
        <header><b>🪑 طاولة ${t.number}</b>${t.active?"":o`<span class="badge badge-danger">متوقفة</span>`}</header>
        ${t.label?o`<p class="tb-name">${t.label}</p>`:""}
        ${x(t.image_url)?o`<img class="tb-photo" src="${x(t.image_url)}" alt="صورة طاولة ${t.number}" loading="lazy">`:""}
        <div class="qr-box">${v(t.number)}</div>
        <a class="muted qr-link" dir="ltr" href="${tableUrl(t.number)}" target="_blank" rel="noopener">${tableUrl(t.number)}</a>
        <footer>
          <button class="btn btn-sm btn-gold" data-edit type="button">الاسم والصورة</button>
          <button class="btn btn-sm btn-soft" data-print type="button">🖨 طباعة</button>
          <button class="btn btn-sm ${t.active?"btn-warn":"btn-ok"}" data-toggle type="button">${t.active?"إيقاف":"تفعيل"}</button>
          <button class="btn btn-sm btn-red" data-del type="button">حذف 🗑️</button>
        </footer>
      </article>`)}</div>
      ${a.length?"":U("لا توجد طاولات","أضف طاولاتك لتظهر رموز QR.")}`)}d.addEventListener("submit",async r=>{r.preventDefault();const n=l(".form-error",d);const t=N(E(d).number);if(!t||t<1||t>999){n.textContent="رقم الطاولة بين 1 و 999.";return}await L(d.querySelector("[type=submit]"),async()=>{const{error:e}=await c.from("cafe_tables").insert({number:t});if(e){n.textContent=e.code==="23505"?"توجد طاولة بهذا الرقم.":f(e);return}n.textContent="";d.reset();u(`أُضيفت طاولة ${t}`,"success");i()})});function D(r){let n=x(r.image_url)||"";const t=M(`طاولة ${r.number}`,o`<form novalidate>
      <div class="field"><label for="tb-label">اسم الطاولة (اختياري)</label><input class="input" id="tb-label" name="label" maxlength="40" autocomplete="off" value="${r.label||""}" placeholder="مثال: جلسة النافذة"></div>
      <div class="field"><span class="muted">صورة الطاولة (اختيارية)</span>
        <div class="photo-pick"><img class="photo-prev hidden" data-prev alt="صورة الطاولة">
          <div class="photo-actions"><label class="btn btn-soft photo-btn">اختر صورة من المعرض<input type="file" accept="image/*" data-file hidden></label>
            <button class="btn btn-sm hidden" type="button" data-clear>إزالة الصورة</button><small class="muted" data-msg role="status"></small></div></div></div>
      <p class="muted">يظهر الاسم والصورة للزبون عندما يختار طاولته في الحجز.</p>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-gold btn-block" type="submit">حفظ</button></form>`);const e=l("form",t.root),g=l("[data-prev]",e),m=l("[data-msg]",e),y=l("[type=submit]",e);const h=()=>{g.classList.toggle("hidden",!n);l("[data-clear]",e).classList.toggle("hidden",!n);if(n)g.src=n;else g.removeAttribute("src")};h();l("[data-file]",e).addEventListener("change",async p=>{const b=p.target.files?.[0];p.target.value="";if(!b)return;y.disabled=true;m.textContent="جارٍ رفع الصورة…";const $=await R(b,"tables");y.disabled=false;if($.error){m.textContent=$.error;return}n=$.url;m.textContent="رُفعت الصورة. اضغط «حفظ».";h()});l("[data-clear]",e).addEventListener("click",()=>{n="";m.textContent="";h()});e.addEventListener("submit",async p=>{p.preventDefault();await L(y,async()=>{const{error:b}=await c.from("cafe_tables").update({label:e.label.value.trim()||null,image_url:n||null}).eq("id",r.id);if(b){l(".form-error",e).textContent=f(b);return}t.close();u(`حُفظت بيانات طاولة ${r.number}`,"success");i()})})}s.addEventListener("click",async r=>{if(r.target.closest("[data-retry]"))return i();if(r.target.closest("[data-print-all]"))return k(_(a.filter(e=>e.active)));if(r.target.closest("[data-print-takeaway]")){return k(o`<div class="qr-print"><div>${v("takeaway")}<b>Daily Dose · سفري</b><span>امسح الرمز واطلب، ثم استلم من الكاشير</span></div></div>`)}const n=r.target.closest("[data-table]");if(!n)return;const t=a.find(e=>e.id===Number(n.dataset.table));if(r.target.closest("[data-edit]"))return D(t);if(r.target.closest("[data-print]"))return k(_([t]));if(r.target.closest("[data-toggle]")){const{error:e}=await c.from("cafe_tables").update({active:!t.active}).eq("id",t.id);if(e)return u(f(e),"error");return i()}if(r.target.closest("[data-del]")){if(!await T(`حذف طاولة ${t.number}؟ تبقى طلباتها القديمة وتقاريرها كما هي.`,{danger:true,okLabel:"حذف"}))return;const{error:e}=await c.from("cafe_tables").delete().eq("id",t.id);if(e)return u(f(e),"error");u(`انحذفت طاولة ${t.number}`,"success");i()}});i()}
