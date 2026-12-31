import{sb as j,html as l,setHTML as E,$,toast as O,errMsg as Y,withBusy as rt,openModal as ct,confirmDialog as Et,formData as zt,money as S,fmtNum as C,fmtDateTime as $t}from"../common.js?v=222";import{loadingTpl as ht,errorTpl as Lt,emptyTpl as G}from"./util.js?v=222";import{UNITS as v,fmtQty as B,fmtCost as vt,unitCost as H,qtyFieldTpl as ft,readQty as tt,entryUnits as jt,levelOf as et,levelBadge as Ot,moveIngredientForm as Dt}from"./ingredients.js?v=222";import{libraryFor as Rt,matchMaterial as It}from"../recipe-suggest.js?v=222";import{roundUp as Pt}from"../price-round.js?v=222";const yt={restock:"توريد",sale:"بيع",waste:"تالف",adjust:"جرد فعلي",cancel:"إرجاع (حذف/تعديل طلب)"};const X=30;const _t=q=>q==null?"":q<=X?"ok":q<=40?"warn":"danger";export function mount(q,at){const F=at.settings?.currency||"ل.س";let D="items";let T=[],st=[],f=[],ut=[],nt=[];let lt="",J="all",A="all",K="";const I=e=>!K.trim()||String(e||"").includes(K.trim());let h=null,g=[],y=false;const U=e=>f.find(t=>t.id===e);const w=e=>ut.filter(t=>t.item_id===e);const mt=e=>e.reduce((t,s)=>{const i=U(s.ingredient_id);return t+(i?H(i)*Number(s.qty||0):0)},0);const it=e=>mt(w(e));const R=e=>!(Number(e.pack_price)>0);const Q=e=>e.map(t=>U(t.ingredient_id)).filter(t=>t&&R(t));const W=(e,t)=>t>0?e/t*100:null;async function z(){if(!T.length)E(q,ht());const[e,t,s]=await Promise.all([j.from("menu_items").select("id, name, price, category_id, sort").order("sort").order("id"),j.from("categories").select("id, name, sort").order("sort").order("id"),j.rpc("costing_data")]);const i=e.error||t.error||s.error;if(i){E(q,Lt(i));return}T=e.data;st=t.data;f=s.data.ingredients.map(a=>({...a,stock_qty:Number(a.stock_qty),low_threshold:Number(a.low_threshold),pack_size:Number(a.pack_size)}));ut=s.data.recipes.map(a=>({...a,qty:Number(a.qty)}));nt=s.data.moves;if(h&&!y)g=w(h).map(a=>({...a}));L()}function L(){const e=T.filter(m=>w(m.id).length);const t=e.filter(m=>Q(w(m.id)).length);const s=m=>Q(w(m.id)).length?null:W(it(m.id),m.price);const i=e.map(s).filter(m=>m!=null);const a=i.length?i.reduce((m,r)=>m+r,0)/i.length:null;const o=e.filter(m=>(s(m)??0)>40);const n=f.filter(R);const p=f.filter(m=>et(m)!=="ok");const u=scrollY;E(q,l`
      <div class="page-head"><h2>التكلفة والمقادير</h2>
        <div class="row"><button class="btn btn-add" data-new-ing type="button">+ مادة خام</button></div></div>
      <p class="muted" style="margin:-6px 0 14px">اكتب سعر كل مادة خام مرة واحدة، ثم مقادير كل صنف، فتُحسب التكلفة والربح تلقائياً. كل عملية بيع تخصم المواد من المخزون، ويصلك تنبيه حين تقارب مادة على النفاد.</p>

      <div class="kpis">
        <div class="kpi"><small>أصناف لها مقادير</small><b class="num">${C(e.length)}</b><small>من ${C(T.length)} صنف${t.length?` · ${C(t.length)} ناقصها سعر`:""}</small></div>
        <div class="kpi ${a!=null&&a>40?"":"gold"}"><small>متوسط نسبة التكلفة</small><b class="num">${a==null?"—":Math.round(a)+"٪"}</b><small>المريح: ${X}٪ أو أقل</small></div>
        <div class="kpi"><small>أصناف ربحها قليل</small><b class="num" style="${o.length?"color:var(--danger)":""}">${C(o.length)}</b><small>تكلفتها أكثر من 40٪</small></div>
        <div class="kpi"><small>مواد قاربت النفاد</small><b class="num" style="${p.length?"color:var(--warn)":""}">${C(p.length)}</b><small>من ${C(f.length)} مادة</small></div>
      </div>

      ${n.length?l`<div class="card notice-soft">⚠️ <b>${C(n.length)}</b> مادة بلا سعر: ${n.map(m=>m.name).join("، ")}. اكتب سعرها من «المواد الخام» ← «تعديل» لتكتمل التكلفة.</div>`:""}

      <div class="seg cost-views" role="tablist">
        ${[["items","🍽️ الأصناف والتكلفة"],["ings","🧂 المواد الخام"],["moves","🔄 الحركات"]].map(([m,r])=>l`<button type="button" role="tab" class="${D===m?"on":""}" aria-selected="${D===m}" data-view="${m}">${r}</button>`)}
      </div>
      <div class="cost-body">${D==="items"?wt():D==="ings"?kt():qt()}</div>`);if(D==="items"&&h)P();scrollTo(0,u)}function wt(){const e=lt.trim();const t=T.filter(s=>(J==="all"||String(s.category_id)===J)&&(!e||s.name.includes(e))&&(A==="all"||(A==="none"?!w(s.id).length:A==="heavy"?!Q(w(s.id)).length&&(W(it(s.id),s.price)??0)>40:w(s.id).length)));return l`<div class="cost-layout ${h?"editing":""}">
      <div class="cost-list">
        <div class="filters">
          <input class="input" type="search" data-q placeholder="ابحث عن صنف…" value="${lt}">
          <select class="input" data-cat style="width:auto"><option value="all">كل الأقسام</option>
            ${st.map(s=>l`<option value="${s.id}" ${String(s.id)===J?l`selected`:""}>${s.name}</option>`)}</select>
          <select class="input" data-only style="width:auto">
            ${[["all","كل الأصناف"],["done","لها مقادير"],["none","بلا مقادير"],["heavy","ربحها قليل"]].map(([s,i])=>l`<option value="${s}" ${A===s?l`selected`:""}>${i}</option>`)}</select>
        </div>
        ${!f.length?l`<div class="card notice-soft">ابدأ بإضافة المواد الخام (بن، حليب، سكر…) بسعر العبوة، ثم افتح أي صنف واكتب مقاديره. <button class="btn btn-sm btn-gold" data-new-ing type="button">+ أول مادة خام</button></div>`:""}
        ${t.length?l`<div class="table-wrap m-wrap"><table class="data cost-table m-cards">
          <thead><tr><th>الصنف</th><th>سعر البيع</th><th>التكلفة</th><th>الربح بالقطعة</th><th>نسبة التكلفة</th><th></th></tr></thead>
          <tbody>${t.map(s=>{const i=w(s.id).length,a=it(s.id),o=Q(w(s.id)),n=o.length?null:W(a,s.price);return l`<tr data-item="${s.id}" class="${h===s.id?"on":""}">
              <td class="m-full"><b>${s.name}</b><small class="muted"> · ${st.find(p=>p.id===s.category_id)?.name??""}</small></td>
              <td class="num" data-label="سعر البيع">${S(s.price)}</td>
              <td class="num" data-label="التكلفة">${i?S(Math.round(a)):l`<span class="muted">—</span>`}${o.length?l` <span class="badge badge-warn" title="${o.map(p=>p.name).join("، ")}">ناقص سعر ${o.length}</span>`:""}</td>
              <td class="num" data-label="الربح بالقطعة">${i&&!o.length&&s.price>0?l`<b style="color:${s.price-a<0?"var(--danger)":"var(--ok)"}">${S(Math.round(s.price-a))}</b>`:""}</td>
              <td class="bar-cell" data-label="نسبة التكلفة">${i&&n!=null?l`<div class="pct ${_t(n)}"><span class="num">${Math.round(n)}٪</span><div class="bar-track"><div class="bar" style="width:${Math.min(100,n)}%"></div></div></div>`:""}</td>
              <td class="m-full m-act"><button class="btn btn-sm ${i?"":"btn-gold"}" data-edit type="button">${i?`✎ المقادير (${i})`:"+ المقادير"}</button></td></tr>`})}</tbody></table></div>`:G("لا توجد أصناف مطابقة للبحث")}
      </div>
      <aside class="cost-editor card" id="cost-editor" ${h?"":"hidden"}></aside>
    </div>`}function kt(){const e=f.filter(t=>et(t)!=="ok");return l`
      ${e.length?l`<div class="card stock-alert" role="alert"><h3>⚠️ ${e.length} ${e.length===1?"مادة قاربت النفاد":"مواد قاربت النفاد"}</h3>
        <div class="row">${e.map(t=>l`<span class="badge ${et(t)==="out"?"badge-danger":"badge-warn"}">${t.name}: ${et(t)==="out"?"نفدت":`باقي ${B(t.stock_qty,t.unit)}`}</span>`)}</div></div>`:""}
      ${f.length?pt("ابحث عن مادة خام…"):""}
      ${f.length&&!f.some(t=>I(t.name))?G("لا توجد مواد مطابقة للبحث"):""}
      ${f.some(t=>I(t.name))?l`<div class="table-wrap m-wrap"><table class="data ing-table m-cards">
        <thead><tr><th>المادة</th><th>العبوة وسعرها</th><th>سعر الوحدة</th><th>بالمخزون</th><th>نبّهني عند</th><th>الحالة</th><th>داخلة بـ</th><th></th></tr></thead>
        <tbody>${[...f].filter(t=>I(t.name)).sort((t,s)=>R(s)-R(t)).map(t=>l`<tr data-ing="${t.id}">
          <td class="m-full"><b>${t.name}</b></td>
          <td class="num" data-label="العبوة وسعرها">${R(t)?l`<span class="badge badge-warn">بلا سعر</span>`:l`${B(t.pack_size,t.unit)} بـ ${S(t.pack_price)}`}</td>
          <td class="num" data-label="سعر الوحدة">${R(t)?"—":l`${vt(H(t),F)} / ${v[t.unit].short}`}</td>
          <td class="num" data-label="بالمخزون"><b>${B(t.stock_qty,t.unit)}</b></td>
          <td class="num" data-label="نبّهني عند">${B(t.low_threshold,t.unit)}</td>
          <td data-label="الحالة">${Ot(t)}</td>
          <td class="num" data-label="داخلة بـ">${t.used_in?`${C(t.used_in)} صنف`:l`<span class="muted">—</span>`}</td>
          <td class="m-full m-act"><div class="row">
            <button class="btn btn-sm btn-soft" data-usage type="button" title="أين ذهبت هذه المادة: يومي، أسبوعي، شهري">📊 الاستهلاك</button>
            <button class="btn btn-sm btn-ok" data-move="restock" type="button">+ توريد</button>
            <button class="btn btn-sm" data-edit-ing type="button">تعديل</button>
            <button class="btn btn-sm btn-danger" data-move="waste" type="button">− تالف</button>
            <button class="btn btn-sm" data-move="adjust" type="button">جرد فعلي</button>
            <button class="btn btn-sm btn-ghost" data-del-ing type="button" title="حذف المادة">🗑</button>
          </div></td></tr>`)}</tbody></table></div>`:f.length?"":G("لا توجد مواد خام بعد","اضغط «+ مادة خام» واكتب اسمها وسعر العبوة التي تشتريها (مثلًا: بن، 1 كيلو بـ 220,000).")}`}function pt(e){return l`<div class="filters"><input class="input" type="search" data-iq placeholder="${e}" value="${K}"></div>`}function qt(){const e=nt.filter(t=>I(t.name)||I(t.note)||I(t.by));return nt.length?l`${pt("ابحث عن مادة أو ملاحظة…")}${!e.length?G("لا توجد حركات مطابقة للبحث"):l`<div class="table-wrap m-wrap"><table class="data m-cards">
      <thead><tr><th>الوقت</th><th>المادة</th><th>الحركة</th><th>الكمية</th><th>ملاحظة</th><th>بواسطة</th></tr></thead>
      <tbody>${e.map(t=>l`<tr>
        <td class="num" data-label="الوقت">${$t(t.created_at)}</td><td data-label="المادة"><b>${t.name}</b></td>
        <td data-label="الحركة">${yt[t.reason]??t.reason}${t.order_id?l` <span class="muted num">#${t.order_id}</span>`:""}</td>
        <td class="num" data-label="الكمية" style="color:${Number(t.change)>0?"var(--ok)":"var(--danger)"}">${Number(t.change)>0?"+":"−"}${B(Math.abs(t.change),t.unit)}</td>
        <td class="wrap m-full" data-label="ملاحظة">${t.note??""}</td><td data-label="بواسطة">${t.by??"—"}</td></tr>`)}</tbody></table></div>`}`:G("لا توجد حركات بعد","يُسجَّل التوريد والبيع والتالف هنا تلقائياً.")}function Nt(e){if(y&&h!==e&&!window.confirm("لديك تعديلات غير محفوظة على المقادير. هل تريد تركها؟"))return;h=e;y=false;g=w(e).map(t=>({...t}));if(!g.length)g.push({ingredient_id:null,qty:""});L();$("#cost-editor")?.scrollIntoView({behavior:"smooth",block:"nearest"})}function Mt(){if(y&&!window.confirm("لديك تعديلات غير محفوظة. هل تريد الإغلاق؟"))return;h=null;y=false;g=[];L()}function P(){const e=$("#cost-editor");const t=T.find(a=>a.id===h);if(!e||!t)return;const s=new Set(g.map(a=>a.ingredient_id).filter(Boolean));const i=T.filter(a=>a.id!==t.id&&w(a.id).length);e.hidden=false;E(e,l`
      <div class="ce-head"><div><small class="muted">مقادير</small><h3>${t.name}</h3></div>
        <button class="btn btn-ghost btn-icon" data-close-editor type="button" aria-label="إغلاق">✕</button></div>
      <div class="ce-lines">
        ${g.map((a,o)=>{const n=U(a.ingredient_id);const p=n&&Number(a.qty)>0?H(n)*Number(a.qty):null;return l`<div class="ce-line" data-idx="${o}">
            <select class="input" data-ing-pick aria-label="المادة">
              <option value="">اختر مادة…</option>
              ${f.map(u=>l`<option value="${u.id}" ${u.id===a.ingredient_id?l`selected`:""} ${s.has(u.id)&&u.id!==a.ingredient_id?l`disabled`:""}>${u.name}</option>`)}
              <option value="new">+ مادة جديدة…</option>
            </select>
            <div class="ce-qty"><input class="input num" data-qty type="number" min="0" step="any" inputmode="decimal" value="${a.qty}" placeholder="الكمية" aria-label="الكمية">
              <span class="muted">${n?v[n.unit].short:""}</span></div>
            <span class="ce-cost num">${p!=null?S(Math.round(p)):""}</span>
            <button class="btn btn-ghost btn-icon" data-del-line type="button" aria-label="إزالة السطر">✕</button>
          </div>`})}
      </div>
      <div class="row" style="gap:6px;margin:8px 0 14px">
        <button class="btn btn-sm" data-add-line type="button">+ أضف مادة</button>
        <button class="btn btn-sm btn-soft" data-suggest type="button" title="مقادير قياسية مقترحة لهذا الصنف، تختار منها وتعدّل">اقتراح مقادير</button>
        ${i.length?l`<select class="input" data-copy style="width:auto;min-height:34px;font-size:13px"><option value="">انسخ المقادير من صنف…</option>
          ${i.map(a=>l`<option value="${a.id}">${a.name}</option>`)}</select>`:""}
      </div>
      <div data-sum>${bt(t)}</div>
      <p class="form-error" role="alert"></p>
      <div class="row" style="gap:8px"><button class="btn btn-gold" data-save type="button" ${y?"":l`disabled`}>💾 حفظ المقادير</button>
        <button class="btn" data-close-editor type="button">إلغاء</button></div>`)}function bt(e){const t=g.filter(n=>n.ingredient_id&&Number(n.qty)>0);const s=Q(t);const i=mt(t),a=s.length?null:W(i,e.price),o=e.price-i;return l`${s.length?l`<p class="ce-hint">⚠️ التكلفة ناقصة: بلا سعر ${s.map(n=>n.name).join("، ")}</p>`:""}<div class="ce-sum">
        <div><small>التكلفة</small><b class="num">${S(Math.round(i))}</b></div>
        <div><small>سعر البيع</small><b class="num">${S(e.price)}</b></div>
        <div><small>الربح بالقطعة</small><b class="num" style="color:${o<0?"var(--danger)":"var(--ok)"}">${S(Math.round(o))}</b></div>
        <div><small>نسبة التكلفة</small><b class="num pct-text ${_t(a)}">${a==null||!t.length?"—":Math.round(a)+"٪"}</b></div>
      </div>
      ${t.length&&a!=null&&a>X?l`<p class="ce-hint">💡 لتكون التكلفة ${X}٪ من السعر، السعر المقترح: <b class="num">${S(Pt(i/(X/100)))}</b></p>`:""}`}async function St(e){const t=$("#cost-editor .form-error");const s=g.filter(i=>i.ingredient_id||String(i.qty).trim()!=="");if(s.some(i=>!i.ingredient_id)){t.textContent="اختر المادة في كل سطر، أو أزل السطر الفارغ.";return}if(s.some(i=>!(Number(i.qty)>0))){t.textContent="اكتب كمية أكبر من صفر لكل مادة.";return}await rt(e,async()=>{const{error:i}=await j.rpc("save_recipe",{p_item:h,p_lines:s.map(o=>({ingredient_id:o.ingredient_id,qty:Number(o.qty)}))});if(i){t.textContent=Y(i);return}const a=T.find(o=>o.id===h)?.name;O(`انحفظت مقادير «${a}»`,"success");y=false;h=null;g=[];await z()})}function Tt(){const e=T.find(n=>n.id===h);if(!e)return;const t=Rt(e.name);if(!t){O("هذا الصنف ليس في مكتبة المقادير القياسية. أضف مقاديره يدوياً.","error");return}const s=t.lines.map(n=>({...n,mat:It(n,f)?.id??0}));const i=t.extra.length?`انتبه: في اسم الصنف «${t.extra.join(" ")}» ولم تُقترح لها مادة؛ أضفها إن كانت مكوّناً.`:"";const a=ct(`اقتراح مقادير — ${e.name}`,l`<form novalidate class="sug-form">
      <p class="muted small">${t.title!==e.name?l`أقرب صنف في المكتبة: <b>${t.title}</b>. `:""}${t.note}</p>
      ${i?l`<p class="ce-hint">${i}</p>`:""}
      <div class="sug-lines">${s.map((n,p)=>l`<div class="sug-line" data-n="${p}">
        <label class="check"><input type="checkbox" data-on checked> <b>${n.name}</b>${n.note?l` <small class="muted">${n.note}</small>`:""}</label>
        <div class="ce-qty"><input class="input num" data-sq type="number" min="0" step="any" inputmode="decimal" value="${n.qty}" aria-label="كمية ${n.name}"><span class="muted">${v[n.unit].short}</span></div>
        <select class="input" data-mat aria-label="المادة المقابلة لـ ${n.name}">
          <option value="0">مادة جديدة: ${n.name}</option>
          ${f.filter(u=>u.unit===n.unit).map(u=>l`<option value="${u.id}" ${u.id===n.mat?l`selected`:""}>${u.name}</option>`)}
        </select></div>`)}</div>
      <p class="muted small">المواد الجديدة تُضاف إلى «المواد الخام» بلا سعر؛ اكتب سعرها بعد ذلك لتكتمل التكلفة.</p>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-gold" type="submit">إضافة المختار إلى المقادير</button></form>`,{wide:true});const o=$("form",a.body);o.addEventListener("submit",async n=>{n.preventDefault();const p=$(".form-error",o);const u=[...o.querySelectorAll(".sug-line")].filter(r=>$("[data-on]",r).checked).map(r=>({r:s[Number(r.dataset.n)],qty:Number($("[data-sq]",r).value),mat:Number($("[data-mat]",r).value)}));if(!u.length){p.textContent="اختر مادة واحدة على الأقل.";return}if(u.some(r=>!(r.qty>0))){p.textContent="اكتب كمية أكبر من صفر لكل مادة مختارة.";return}const m=u.map(r=>r.mat).filter(Boolean);if(new Set(m).size!==m.length){p.textContent="اخترت المادة نفسها لسطرين. غيّر إحداهما.";return}await rt(o.querySelector("[type=submit]"),async()=>{let r=0;for(const d of u){if(d.mat)continue;const{data:b,error:k}=await j.rpc("save_ingredient",{p_id:null,p_name:d.r.name,p_unit:d.r.unit,p_pack_size:d.r.unit==="pc"?1:1e3,p_pack_price:0,p_low:0,p_stock:null});if(k){p.textContent=`${d.r.name}: ${Y(k)}`;return}d.mat=Number(b);r++}g=g.filter(d=>d.ingredient_id);for(const d of u){const b=g.find(k=>k.ingredient_id===d.mat);if(b)b.qty=d.qty;else g.push({ingredient_id:d.mat,qty:d.qty})}y=true;a.close();O(r?`أُضيفت المقادير، و${r} مادة جديدة بلا سعر. راجع الكميات واحفظ.`:"أُضيفت المقادير. راجع الكميات واحفظ.","success");await z()})})}function Ct(e){const t=[["day","يومي"],["week","أسبوعي"],["month","شهري"]];const s={day:"منذ بداية اليوم",week:"آخر 7 أيام",month:"آخر 30 يوماً"};const i=document.createElement("div");i.className="usage";const a=ct(`استهلاك — ${e.name}`,i,{wide:true});const o=R(e)?null:H(e);const n=d=>o==null?"":S(Math.round(o*d));const p=d=>B(Math.round(Number(d)*100)/100,e.unit);let u="day",m=0;const r=async()=>{const d=++m;E(i,l`<div class="seg usage-seg" role="tablist">${t.map(([c,M])=>l`<button type="button" role="tab" data-per="${c}" class="${c===u?"on":""}" aria-selected="${c===u}">${M}</button>`)}</div>${ht()}`);const{data:b,error:k}=await j.rpc("ingredient_usage",{p_id:e.id,p_period:u});if(d!==m||!i.isConnected)return;if(k){E(i,l`<p class="form-error">${Y(k)}</p>`);return}const _=Object.fromEntries(b.reasons.map(c=>[c.reason,Number(c.qty)]));const N=b.manual.filter(c=>c.reason==="adjust").reduce((c,M)=>c+Number(M.change),0);const V=(_.sale||0)-(_.cancel||0)+(_.waste||0)+Math.max(0,-N);const x=b.items.reduce((c,M)=>c+Number(M.qty),0)||1;const Z=(c,M,xt="")=>l`<div><small>${c}</small><b class="num">${p(M)}</b>${o!=null&&M?l`<small class="num">${n(M)}</small>`:""}${xt}</div>`;E(i,l`
        <div class="seg usage-seg" role="tablist">${t.map(([c,M])=>l`<button type="button" role="tab" data-per="${c}" class="${c===u?"on":""}" aria-selected="${c===u}">${M}</button>`)}</div>
        <p class="muted small usage-per">${s[u]}</p>
        <div class="ce-sum usage-sum">
          ${Z("المستهلك كله",V)}
          ${Z("بالبيع",Math.max(0,(_.sale||0)-(_.cancel||0)))}
          ${Z("تالف",_.waste||0)}
          ${Z("توريد",_.restock||0)}
        </div>
        ${N?l`<p class="ce-hint">الجرد الفعلي ${N<0?"أنقص":"زاد"} المخزون بمقدار <b class="num">${p(Math.abs(N))}</b>${N<0&&o!=null?l` (${n(-N)})`:""}: فرق بين المحسوب والموجود فعلاً.</p>`:""}
        ${o==null?l`<p class="ce-hint">المادة بلا سعر، لذلك تظهر الكميات بدون تكلفة.</p>`:""}

        <h4 class="usage-h">الأصناف التي استهلكتها</h4>
        ${b.items.length?l`<div class="usage-list">${b.items.map(c=>l`<div class="usage-row">
            <div class="usage-name"><b>${c.name}</b><small class="muted num">بيع ${C(c.sold)} مرة</small></div>
            <div class="usage-val"><b class="num">${p(c.qty)}</b>${o!=null?l`<small class="num muted">${n(Number(c.qty))}</small>`:""}</div>
            <div class="bar-track"><div class="bar" style="width:${Math.max(2,Math.round(Number(c.qty)/x*100))}%"></div></div>
          </div>`)}</div>
          <p class="muted small">الكمية لكل صنف محسوبة حسب مقاديره الحالية.</p>`:l`<p class="muted">لم تُبع أصناف تستخدم هذه المادة في هذه الفترة.</p>`}

        ${u!=="day"&&b.days.length?l`<h4 class="usage-h">يوماً بيوم</h4>
          <div class="usage-list">${b.days.map(c=>l`<div class="usage-row usage-day"><span class="num">${new Date(c.day+"T12:00:00").toLocaleDateString("ar-SY",{weekday:"long",day:"numeric",month:"numeric"})}</span>
            <span class="usage-val"><b class="num">${p(c.qty)}</b>${o!=null?l`<small class="num muted">${n(Number(c.qty))}</small>`:""}</span></div>`)}</div>`:""}

        <h4 class="usage-h">تالف وجرد وتوريد</h4>
        ${b.manual.length?l`<div class="usage-list">${b.manual.map(c=>l`<div class="usage-row usage-day">
            <span><b>${yt[c.reason]??c.reason}</b><small class="muted num usage-when">${$t(c.created_at)}${c.by?` · ${c.by}`:""}</small>${c.note?l`<small class="usage-note">${c.note}</small>`:""}</span>
            <b class="num" style="color:${Number(c.change)>0?"var(--ok)":"var(--danger)"}">${Number(c.change)>0?"+":"−"}${p(Math.abs(c.change))}</b></div>`)}</div>`:l`<p class="muted">لا توجد حركات يدوية في هذه الفترة.</p>`}`)};i.addEventListener("click",d=>{const b=d.target.closest("[data-per]");if(b&&b.dataset.per!==u){u=b.dataset.per;r()}});r();return a}function dt(e=null,t=null){const s=e?.unit||"g";const i=ct(e?`تعديل — ${e.name}`:"مادة خام جديدة",l`<form novalidate class="ing-form">
      <div class="field"><label for="ig-name">اسم المادة</label><input class="input" id="ig-name" name="name" maxlength="60" value="${e?.name??""}" placeholder="مثلًا: بن اسبريسو"></div>
      <div class="field"><label>وحدة القياس</label>
        <div class="seg seg-wide" data-unit-seg>${Object.entries(v).map(([r,d])=>l`<button type="button" class="${r===s?"on":""}" data-unit="${r}" title="${d.hint}">${d.label}</button>`)}</div>
        <small class="muted" data-unit-hint>${v[s].hint}</small></div>
      <div class="ing-pack" data-pack></div>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-gold" type="submit">${e?"حفظ":"إضافة"}</button>
    </form>`,{wide:true});const a=$("form",i.body);const o=$(".form-error",a);let n=s;const p=()=>{const r=v[n].big;const d=e?r&&e.pack_size>=r.f&&e.pack_size%r.f===0?r.key:n:r?r.key:n;const b=e?d===n?e.pack_size:e.pack_size/r.f:1;E($("[data-pack]",a),l`
        <div class="ing-grid">
          ${u("ig-size","size","العبوة التي تشتريها",n,b,d)}
          <div class="field"><label for="ig-price">سعرها (${F})</label><input class="input num" id="ig-price" name="price" type="number" min="0" step="1" inputmode="numeric" value="${e?.pack_price??""}" placeholder="مثلًا: 220000"></div>
        </div>
        <p class="muted ing-unit-cost" data-unit-cost></p>
        <div class="ing-grid">
          ${e?"":ft("ig-stock","stock","الكمية الموجودة الآن (اختياري)",n,null)}
          ${ft("ig-low","low","نبّهني عند الوصول إلى",n,null,e?v[n].big&&e.low_threshold>=v[n].big.f?e.low_threshold/v[n].big.f:e.low_threshold:"",e&&v[n].big&&e.low_threshold>=v[n].big.f?v[n].big.key:null)}
        </div>`);m()};const u=(r,d,b,k,_,N)=>{const V=jt(k,null);return l`<div class="field"><label for="${r}">${b}</label><div class="qty-unit">
        <input class="input num" id="${r}" name="${d}" type="number" min="0" step="any" inputmode="decimal" value="${_}">
        <select class="input" name="${d}_u" aria-label="الوحدة">${V.map(x=>l`<option value="${x.key}" data-f="${x.f}" ${x.key===N?l`selected`:""}>${x.label}</option>`)}</select></div></div>`};const m=()=>{const r=tt(a,"size"),d=Number(a.elements.price.value);$("[data-unit-cost]",a).textContent=r>0&&d>=0&&a.elements.price.value!==""?`أي: ${vt(d/r,F)} لكل ${v[n].label}${v[n].big?` · ${C(Math.round(d/r*v[n].big.f))} ${F} لكل ${v[n].big.label}`:""}`:""};p();a.addEventListener("input",m);a.addEventListener("change",m);$("[data-unit-seg]",a).addEventListener("click",r=>{const d=r.target.closest("[data-unit]");if(!d||d.dataset.unit===n)return;n=d.dataset.unit;a.querySelectorAll("[data-unit]").forEach(b=>b.classList.toggle("on",b===d));$("[data-unit-hint]",a).textContent=v[n].hint;p()});a.addEventListener("submit",async r=>{r.preventDefault();const d=zt(a);const b=tt(a,"size"),k=tt(a,"low")??0,_=e?null:tt(a,"stock");const N=Number(d.price);if(!String(d.name||"").trim()){o.textContent="اكتب اسم المادة.";return}if(!(b>0)){o.textContent="اكتب حجم العبوة.";return}if(String(d.price??"").trim()===""||!Number.isInteger(N)||N<0){o.textContent="اكتب سعر العبوة (رقم صحيح).";return}if(!Number.isFinite(k)||k<0||_!==null&&(!Number.isFinite(_)||_<0)){o.textContent="الكمية غير صحيحة.";return}await rt(a.querySelector("[type=submit]"),async()=>{const{data:V,error:x}=await j.rpc("save_ingredient",{p_id:e?.id??null,p_name:d.name,p_unit:n,p_pack_size:b,p_pack_price:N,p_low:k,p_stock:_});if(x){o.textContent=Y(x);return}i.close();O(e?"انحفظت المادة":`أُضيفت «${String(d.name).trim()}»`,"success");await z();t?.(Number(V))})})}q.addEventListener("click",async e=>{const t=e.target;if(t.closest("[data-retry]"))return z();const s=t.closest("[data-view]");if(s){if(y&&!window.confirm("لديك تعديلات غير محفوظة. هل تريد تركها؟"))return;D=s.dataset.view;if(D!=="items"){h=null;y=false}return L()}if(t.closest("[data-new-ing]"))return dt();if(t.closest("[data-edit]"))return Nt(Number(t.closest("[data-item]").dataset.item));if(t.closest("[data-close-editor]"))return Mt();if(t.closest("[data-suggest]"))return Tt();if(t.closest("[data-add-line]")){g.push({ingredient_id:null,qty:""});P();$("#cost-editor .ce-line:last-child select")?.focus();return}const i=t.closest("[data-del-line]");if(i){g.splice(Number(i.closest("[data-idx]").dataset.idx),1);if(!g.length)g.push({ingredient_id:null,qty:""});y=true;return P()}const a=t.closest("[data-save]");if(a)return St(a);const o=t.closest("[data-ing]");if(o){const n=U(Number(o.dataset.ing));if(!n)return;const p=t.closest("[data-move]");if(p)return Dt(n,p.dataset.move,{isManager:true,currency:F,onDone:z});if(t.closest("[data-edit-ing]"))return dt(n);if(t.closest("[data-usage]"))return Ct(n);if(t.closest("[data-del-ing]")){if(n.used_in)return O(`«${n.name}» مستعملة في مقادير ${n.used_in} صنف. يرجى إزالتها من المقادير أولاً.`,"error");if(!await Et(`حذف المادة «${n.name}» مع حركاتها؟`,{okLabel:"حذف",danger:true}))return;const{error:u}=await j.rpc("delete_ingredient",{p_id:n.id});if(u)return O(Y(u),"error");O("انحذفت المادة","success");return z()}}});q.addEventListener("input",e=>{const t=e.target;if(t.matches("[data-q]")){lt=t.value;const s=t.selectionStart;L();const i=$("[data-q]",q);i.focus();i.setSelectionRange(s,s);return}if(t.matches("[data-iq]")){K=t.value;const s=t.selectionStart;L();const i=$("[data-iq]",q);i.focus();i.setSelectionRange(s,s);return}if(t.matches("[data-qty]")){const s=t.closest("[data-idx]");const i=g[Number(s.dataset.idx)];i.qty=t.value;y=true;const a=U(i.ingredient_id);$(".ce-cost",s).textContent=a&&Number(i.qty)>0?S(Math.round(H(a)*Number(i.qty))):"";const o=T.find(n=>n.id===h);if(o)E($("#cost-editor [data-sum]"),bt(o));$("#cost-editor [data-save]").disabled=false}});q.addEventListener("change",e=>{const t=e.target;if(t.matches("[data-cat]")){J=t.value;return L()}if(t.matches("[data-only]")){A=t.value;return L()}if(t.matches("[data-ing-pick]")){const s=Number(t.closest("[data-idx]").dataset.idx);if(t.value==="new"){t.value=g[s].ingredient_id??"";return dt(null,i=>{if(h){g[s].ingredient_id=i;y=true;P();$(`#cost-editor [data-idx="${s}"] [data-qty]`)?.focus()}})}g[s].ingredient_id=t.value?Number(t.value):null;y=true;P();$(`#cost-editor [data-idx="${s}"] [data-qty]`)?.focus();return}if(t.matches("[data-copy]")&&t.value){const s=w(Number(t.value));const i=new Set(g.map(a=>a.ingredient_id).filter(Boolean));g=g.filter(a=>a.ingredient_id).concat(s.filter(a=>!i.has(a.ingredient_id)).map(a=>({ingredient_id:a.ingredient_id,qty:a.qty})));if(!g.length)g.push({ingredient_id:null,qty:""});y=true;P();O("نُسخت المقادير. عدّل الكميات عند الحاجة ثم احفظ")}});let ot;const gt=()=>{clearTimeout(ot);ot=setTimeout(()=>{if(!y&&!document.querySelector(".modal-backdrop"))z()},1500)};at.ordersListeners.add(gt);z();return()=>{at.ordersListeners.delete(gt);clearTimeout(ot)}}
