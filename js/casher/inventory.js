import{sb as i,html as n,setHTML as q,$ as p,toast as f,errMsg as y,withBusy as E,openModal as C,formData as j,fmtDateTime as H}from"../common.js?v=220";import{loadingTpl as I,errorTpl as P,emptyTpl as M,intOr as $}from"./util.js?v=220";import{fmtQty as N,levelBadge as Q,levelOf as F,moveIngredientForm as R}from"./ingredients.js?v=220";const z={restock:"توريد",sale:"بيع",waste:"تالف",adjust:"تصحيح جرد",cancel:"إرجاع (إلغاء طلب)"};export function mount(_,h){let m=[];let v=[];let k=[];let g=[];async function c(){if(!m.length)q(_,I());const[a,t,s,r]=await Promise.all([i.from("menu_items").select("id, name, track_stock, stock_qty, low_stock_threshold, available, categories(name)").order("name"),i.from("stock_movements").select("id, change, reason, note, created_at, order_id, created_by, menu_items(name)").order("created_at",{ascending:false}).limit(60),i.from("profiles").select("id, full_name"),i.rpc("ingredients_stock")]);g=r.error?[]:r.data;if(a.error){q(_,P(a.error));return}m=a.data.filter(e=>e.track_stock).sort((e,o)=>e.stock_qty-e.low_stock_threshold-(o.stock_qty-o.low_stock_threshold));k=a.data.filter(e=>!e.track_stock);const d=new Map((s.data||[]).map(e=>[e.id,e.full_name]));v=(t.error?[]:t.data).map(e=>({...e,by:d.get(e.created_by)}));S();h.checkStock?.()}function O(a){if(a.stock_qty<=0)return n`<span class="badge badge-danger">نفد</span>`;if(a.stock_qty<=a.low_stock_threshold)return n`<span class="badge badge-warn">منخفض</span>`;return n`<span class="badge badge-ok">جيد</span>`}function S(){const a=m.filter(t=>t.stock_qty<=t.low_stock_threshold);q(_,n`
      <div class="page-head"><h2>المخزون والكميات</h2>
        <button class="btn btn-add" data-track type="button">+ إضافة صنف للمخزون</button></div>
      <p class="muted" style="margin-bottom:12px">تُخصم المبيعات تلقائياً، وتعود كمية الطلب المحذوف. ويصلك تنبيه عند بلوغ حد التنبيه.</p>
      ${a.length?n`<div class="card stock-alert" role="alert"><h3>⚠️ ${a.length} ${a.length===1?"صنف يحتاج إلى":"أصناف تحتاج إلى"} توريد</h3>
        <div class="row">${a.map(t=>n`<span class="badge ${t.stock_qty<=0?"badge-danger":"badge-warn"}">${t.name}: ${t.stock_qty<=0?"نفد":`باقي ${t.stock_qty}`}</span>`)}</div></div>`:""}

      ${m.length?n`<div class="table-wrap section"><table class="data">
        <thead><tr><th>الصنف</th><th>القسم</th><th>الكمية</th><th>حد التنبيه</th><th>الحالة</th><th></th></tr></thead>
        <tbody>${m.map(t=>n`<tr data-id="${t.id}">
          <td><b>${t.name}</b></td><td>${t.categories?.name??""}</td>
          <td class="num"><b>${t.stock_qty}</b></td><td class="num">${t.low_stock_threshold}</td>
          <td>${O(t)}</td>
          <td><div class="row">
            <button class="btn btn-sm btn-ok" data-act="restock" type="button">+ إضافة كمية</button>
            <button class="btn btn-sm" data-limit type="button">حد التنبيه</button>
            ${h.can("inventory")?n`<button class="btn btn-sm btn-danger" data-act="waste" type="button">− تالف</button>
            <button class="btn btn-sm" data-act="adjust" type="button">جرد فعلي</button>
            <button class="btn btn-sm btn-ghost" data-untrack type="button">إيقاف التتبّع</button>`:""}
          </div></td></tr>`)}</tbody></table></div>`:M("لا توجد أصناف في المخزون بعد","اضغط «إضافة صنف للمخزون» واكتب الكمية الموجودة.")}

      ${g.length?n`<div class="section"><h3>🧂 المواد الخام</h3>
        <p class="muted" style="margin-bottom:8px">تُخصم تلقائياً مع كل عملية بيع بحسب مقادير الصنف. عند وصول بضاعة اضغط «+ توريد».${h.can("inventory")?" الأسعار والمقادير من «التكلفة والمقادير».":""}</p>
        <div class="table-wrap"><table class="data">
        <thead><tr><th>المادة</th><th>بالمخزون</th><th>نبّهني عند</th><th>الحالة</th><th></th></tr></thead>
        <tbody>${[...g].sort((t,s)=>({out:0,low:1,ok:2})[F(t)]-{out:0,low:1,ok:2}[F(s)]).map(t=>n`<tr data-ing="${t.id}">
          <td><b>${t.name}</b></td><td class="num"><b>${N(t.stock_qty,t.unit)}</b></td><td class="num">${N(t.low_threshold,t.unit)}</td>
          <td>${Q(t)}</td>
          <td><button class="btn btn-sm btn-ok" data-ing-restock type="button">+ توريد</button></td></tr>`)}</tbody></table></div></div>`:""}

      <div class="section"><h3>آخر الحركات</h3>
        ${v.length?n`<div class="table-wrap"><table class="data">
          <thead><tr><th>الوقت</th><th>الصنف</th><th>الحركة</th><th>الكمية</th><th>ملاحظة</th><th>بواسطة</th></tr></thead>
          <tbody>${v.map(t=>n`<tr>
            <td class="num">${H(t.created_at)}</td><td>${t.menu_items?.name??"—"}</td>
            <td>${z[t.reason]}${t.order_id?n` <span class="muted num">#${t.order_id}</span>`:""}</td>
            <td class="num" style="color:${t.change>0?"var(--ok)":"var(--danger)"}">${t.change>0?"+":""}${t.change}</td>
            <td class="wrap">${t.note??""}</td><td>${t.by??(t.reason==="sale"?"زبون":"—")}</td></tr>`)}
          </tbody></table></div>`:M("لا توجد حركات بعد")}
      </div>`)}function x(a,t){const s={restock:`توريد — ${a.name}`,waste:`تسجيل تالف — ${a.name}`,adjust:`جرد فعلي — ${a.name}`};const r=t==="adjust"?"الكمية الموجودة فعلياً الآن":"الكمية";const d=C(s[t],n`
      <form novalidate>
        <p class="muted" style="margin-bottom:12px">الكمية الحالية في النظام: <b class="num">${a.stock_qty}</b></p>
        <div class="field"><label for="mv-qty">${r}</label>
          <input class="input" id="mv-qty" name="qty" type="number" min="${t==="adjust"?0:1}" step="1" inputmode="numeric" required></div>
        <div class="field"><label for="mv-note">ملاحظة (اختياري)</label>
          <input class="input" id="mv-note" name="note" maxlength="200"></div>
        <p class="form-error" role="alert"></p>
        <button class="btn btn-gold" type="submit">حفظ</button>
      </form>`);const e=p("form",d.body);const o=p(".form-error",e);e.addEventListener("submit",async u=>{u.preventDefault();const b=j(e);const l=$(b.qty);if(l===null||l<0||t!=="adjust"&&l===0){o.textContent="أدخل كمية صحيحة.";return}const L=t==="restock"?l:t==="waste"?-l:l-a.stock_qty;if(L===0){o.textContent="الكمية مطابقة للنظام، لا حاجة لتصحيح.";return}await E(e.querySelector("[type=submit]"),async()=>{const{error:D}=await i.rpc("adjust_stock",{p_item_id:a.id,p_change:L,p_reason:t,p_note:(b.note||"").trim()||null});if(D){o.textContent=y(D);return}d.close();f("تم تحديث المخزون","success");c()})})}function B(){if(!k.length)return f("كل أصناف المنيو موجودة في المخزون. لإضافة صنف جديد ابدأ من «إدارة المنيو».");const a=C("إضافة صنف للمخزون",n`
      <form novalidate>
        <div class="field"><label for="tr-item">الصنف (من المنيو)</label><select class="input" id="tr-item" name="item">
          <option value="">-- اختر الصنف --</option>${k.map(r=>n`<option value="${r.id}">${r.name}</option>`)}</select></div>
        <div class="field"><label for="tr-qty">الكمية الموجودة الآن</label><input class="input num" id="tr-qty" name="qty" type="number" min="1" step="1" inputmode="numeric"></div>
        <div class="field"><label for="tr-low">نبّهني عند الوصول إلى</label><input class="input num" id="tr-low" name="low" type="number" min="0" step="1" inputmode="numeric" value="5"></div>
        <p class="form-error" role="alert"></p><button class="btn btn-gold" type="submit">إضافة</button>
      </form>`);const t=p("form",a.body);const s=p(".form-error",t);t.addEventListener("submit",async r=>{r.preventDefault();const d=j(t);const e=k.find(b=>b.id===Number(d.item));const o=$(d.qty),u=$(d.low);if(!e){s.textContent="اختر الصنف.";return}if(!o||o<1){s.textContent="اكتب الكمية الموجودة (1 أو أكثر).";return}if(u===null||u<0){s.textContent="حد التنبيه غير صالح.";return}await E(t.querySelector("[type=submit]"),async()=>{if(o>e.stock_qty){const l=await i.rpc("adjust_stock",{p_item_id:e.id,p_change:o-e.stock_qty,p_reason:"restock",p_note:"رصيد افتتاحي"});if(l.error){s.textContent=y(l.error);return}}const{error:b}=await i.from("menu_items").update({track_stock:true,low_stock_threshold:u}).eq("id",e.id);if(b){s.textContent=y(b);return}a.close();f(`أُضيف «${e.name}» للمخزون`,"success");c()})})}function A(a){const t=C(`حد التنبيه — ${a.name}`,n`<form novalidate>
      <div class="field"><label for="lm-low">نبّهني عندما تصبح الكمية</label><input class="input num" id="lm-low" name="low" type="number" min="0" step="1" value="${a.low_stock_threshold}"></div>
      <p class="form-error" role="alert"></p><button class="btn btn-gold" type="submit">حفظ</button></form>`);const s=p("form",t.body);s.addEventListener("submit",async r=>{r.preventDefault();const d=$(j(s).low);if(d===null||d<0){p(".form-error",s).textContent="رقم غير صالح.";return}const{error:e}=await i.from("menu_items").update({low_stock_threshold:d}).eq("id",a.id);if(e){p(".form-error",s).textContent=y(e);return}t.close();f("تم الحفظ","success");c()})}_.addEventListener("click",async a=>{if(a.target.closest("[data-retry]"))return c();if(a.target.closest("[data-track]"))return B();const t=a.target.closest("[data-ing-restock]");if(t){const e=g.find(o=>o.id===Number(t.closest("[data-ing]").dataset.ing));if(e)R(e,"restock",{isManager:false,onDone:c});return}const s=a.target.closest("[data-limit], [data-untrack]");if(s){const e=m.find(u=>u.id===Number(s.closest("[data-id]").dataset.id));if(s.matches("[data-limit]"))return A(e);const{error:o}=await i.from("menu_items").update({track_stock:false}).eq("id",e.id);if(o)return f(y(o),"error");f(`توقّف تتبّع «${e.name}»`,"success");return c()}const r=a.target.closest("[data-act]");if(!r)return;const d=m.find(e=>e.id===Number(r.closest("[data-id]").dataset.id));if(d)x(d,r.dataset.act)});let w;const T=()=>{clearTimeout(w);w=setTimeout(c,700)};h.ordersListeners.add(T);c();return()=>{h.ordersListeners.delete(T);clearTimeout(w)}}
