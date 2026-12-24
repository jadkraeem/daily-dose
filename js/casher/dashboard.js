import{sb as $,html as i,setHTML as S,$ as Y,money as a,fmtNum as M,fmtTime as N,todayYMD as q,dayStart as y,addDays as O,STATUS_LABELS as j,STATUS_BADGE as z,toast as B,errMsg as D,waLinkNumber as E}from"../common.js?v=220";import{orderPlace as P}from"../orders-feed.js?v=220";import{loadingTpl as U,errorTpl as C}from"./util.js?v=220";import{payBadge as G}from"./orders.js?v=220";async function H(d,n){const c=window.open("","_blank");const p=q();const _={p_from:y(p).toISOString(),p_to:y(O(p,1)).toISOString()};n.disabled=true;const[m,o,u]=await Promise.all([$.rpc("report_sales",_),$.rpc("report_pnl",_),$.from("menu_items").select("name, stock_qty, low_stock_threshold").eq("track_stock",true)]);n.disabled=false;const r=m.error||o.error;if(r){c?.close();B(D(r),"error");return}const e=o.data,g=m.data.summary;const h=(u.data||[]).filter(s=>s.stock_qty<=s.low_stock_threshold);const k=e.shifts.filter(s=>s.difference!=null);const f=[`📊 ملخّص ${d.settings.cafe_name} — ${p}`,"",`💰 المحصّل: ${a(e.revenue)} (كاش ${a(e.cash)} · بطاقة ${a(e.card)})`,`💸 المصاريف: ${a(e.expenses)}`,`✅ الصافي: ${a(e.net_profit)}`,`🧾 الطلبات: ${g.orders} · المحذوفة: ${g.cancelled}`,e.unpaid_count?`⏳ غير محصّل: ${a(e.unpaid_total)} (${e.unpaid_count})`:null,m.data.top_items.length?`🏆 الأكثر مبيعاً: ${m.data.top_items.slice(0,3).map(s=>`${s.item_name} (${s.qty})`).join("، ")}`:null,...k.map(s=>`🗄️ وردية #${s.id}: ${s.difference===0?"مطابقة":s.difference>0?`زيادة ${a(s.difference)}`:`نقص ${a(-s.difference)}`}`),h.length?`⚠️ تحتاج إلى توريد: ${h.map(s=>`${s.name} (${s.stock_qty})`).join("، ")}`:null].filter(s=>s!==null);const l=`https://wa.me/${E(d.settings.owner_whatsapp)}?text=${encodeURIComponent(f.join("\n"))}`;if(c){c.opener=null;c.location.replace(l)}else location.assign(l)}export function mount(d,n){let c=true;async function p(o=false){if(o)S(d,U("جارٍ تجهيز لمحة اليوم…"));const u=y(q()).toISOString();const r=y(O(q(),1)).toISOString();const[e,g,h]=await Promise.all([$.from("orders").select("id, status, total, paid_at, payment_method, created_at, order_type, table_number").gte("created_at",u).lt("created_at",r).order("created_at",{ascending:false}).limit(1e3),$.from("expenses").select("amount").gte("spent_at",u).lt("spent_at",r),$.from("menu_items").select("name, stock_qty, low_stock_threshold").eq("track_stock",true),n.refreshShift?.()]);if(!c)return;if(e.error){S(d,C(e.error));return}const k=e.data.filter(t=>t.status!=="cancelled");const f=k.filter(t=>t.paid_at);const l=t=>t.reduce((w,A)=>w+Number(A.total),0);const s=l(f.filter(t=>t.payment_method==="cash"));const I=l(f.filter(t=>t.payment_method==="card"));const v=(g.data||[]).reduce((t,w)=>t+Number(w.amount),0);const T=n.orders.filter(t=>!t.paid_at);const L=(h.data||[]).filter(t=>t.stock_qty<=t.low_stock_threshold);const b=n.shift;S(d,i`
      <div class="quick-actions">
        <button class="quick" data-go="pos" type="button"><span>🧾</span>طلب جديد</button>
        <button class="quick" data-go="orders" type="button"><span>🔔</span>الطلبات المفتوحة (${n.orders.length})</button>
        <button class="quick" data-go="shifts" type="button"><span>💵</span>${b?"إغلاق الوردية":"فتح وردية"}</button>
        <button class="quick" data-go="expenses" type="button"><span>💸</span>تسجيل مصروف</button>
        ${n.isManager&&n.settings.wa_summary&&n.settings.owner_whatsapp?i`<button class="quick" data-wa type="button"><span>📤</span>ملخّص اليوم عبر واتساب</button>`:""}
      </div>

      <div class="kpis">
        <div class="kpi gold"><small>المحصّل اليوم</small><b>${a(l(f))}</b></div>
        <div class="kpi"><small>طلبات اليوم</small><b>${M(k.length)}</b></div>
        <div class="kpi"><small>💵 كاش</small><b>${a(s)}</b></div>
        <div class="kpi"><small>💳 بطاقة</small><b>${a(I)}</b></div>
        <div class="kpi ${T.length?"warn":""}"><small>غير محصّل الآن</small><b>${a(l(T))}</b></div>
        <div class="kpi danger"><small>مصاريف اليوم</small><b>${a(v)}</b></div>
        <div class="kpi ${l(f)-v>=0?"ok":"danger"}"><small>صافي اليوم</small><b>${a(l(f)-v)}</b></div>
        <div class="kpi ${b?"ok":"warn"}"><small>الوردية</small><b style="font-size:16px">${b?b.blind?"مفتوحة":`مفتوحة · متوقع بالصندوق ${a(b.expected_cash)}`:"لا توجد وردية مفتوحة"}</b></div>
      </div>

      <div class="cols-2">
        <div class="card section"><h3 style="font-size:16px;margin-bottom:8px">آخر الطلبات</h3>
          ${e.data.length?i`<ul class="mini-list">${e.data.slice(0,8).map(t=>i`<li>
            <span><b class="num">#${t.id}</b> · ${P(t)} · <span class="muted num">${N(t.created_at)}</span></span>
            <span class="row" style="gap:6px"><span class="badge ${z[t.status]}">${j[t.status]}</span>
              ${t.status!=="cancelled"?G(t):""}<b class="num">${a(t.total)}</b></span></li>`)}</ul>`:i`<p class="muted">لا توجد طلبات اليوم بعد.</p>`}
        </div>
        <div class="card section"><h3 style="font-size:16px;margin-bottom:8px">⚠️ مخزون منخفض</h3>
          ${L.length?i`<ul class="mini-list">${L.map(t=>i`<li><span>${t.name}</span>
            <span class="badge ${t.stock_qty<=0?"badge-danger":"badge-warn"} num">${t.stock_qty}</span></li>`)}</ul>`:i`<p class="muted">كل الأصناف المتتبَّعة بكميات جيدة ✓</p>`}
        </div>
      </div>`)}d.addEventListener("click",o=>{const u=o.target.closest("[data-go]");if(u)n.go(u.dataset.go);if(o.target.closest("[data-retry]"))p(true);const r=o.target.closest("[data-wa]");if(r)H(n,r)});let _;const m=()=>{clearTimeout(_);_=setTimeout(()=>p(false),600)};n.ordersListeners.add(m);p(true);return()=>{c=false;n.ordersListeners.delete(m);clearTimeout(_)}}
