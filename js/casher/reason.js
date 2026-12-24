import{html as u,$ as a,openModal as f,formData as m}from"../common.js?v=220";export function askReason(i,l,d="تأكيد الإلغاء"){return new Promise(c=>{let r=false;const o=f(i,u`
      <form novalidate>
        <div class="field"><label for="rs-text">${l}</label>
          <input class="input" id="rs-text" name="reason" maxlength="200" required placeholder="مثال: الزبون غيّر رأيه"></div>
        <p class="form-error" role="alert"></p>
        <div class="row"><button class="btn btn-danger" type="submit">${d}</button>
          <button class="btn" data-close type="button">رجوع</button></div>
      </form>`);const s=t=>{if(!r){r=true;o.close();c(t)}};const n=a("form",o.body);n.addEventListener("submit",t=>{t.preventDefault();const e=String(m(n).reason||"").trim();if(e.length<3){a(".form-error",n).textContent="اكتب السبب (3 أحرف على الأقل).";return}s(e)});new MutationObserver((t,e)=>{if(!o.root.isConnected){e.disconnect();s(null)}}).observe(document.body,{childList:true})})}
