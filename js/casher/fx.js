// سعر الصرف والأسعار بالدولار (صاحب المحل فقط). الزبون والكاشير بيشوفوا الليرة بس.
import { sb, html, setHTML, $, money, fmtNum, fmtDateTime, errMsg, toast, withBusy, confirmDialog } from '../common.js?v=172';
import { loadingTpl, errorTpl, emptyTpl } from './util.js?v=172';
import { search as fuzzy } from '../search.js?v=172';

/** خطوة التقريب من إعداد المحل (dd_0048: fx_settings.price_round = 5 أو 10) */
let STEP = 5;
export const setRoundStep = (s) => { STEP = Number(s) === 10 ? 10 : 5; };
export const roundStep = () => STEP;
/** نفس حساب السيرفر: لأقرب خطوة لفوق (السيرفر هو المعتمد) */
export const sypPrice = (usd, rate) => Math.ceil(Number((usd * rate / STEP).toFixed(6))) * STEP;
/** يقبل أرقام عربية وفاصلة عربية */
export const parseMoney = (v) => {
  const s = String(v ?? '').trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/[٫,]/g, '.');
  return s === '' ? null : /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
};

export function mount(el) {
  let items = [];
  let usd = new Map();
  let fx = {};
  let search = '';
  let alive = true;

  async function load() {
    const [f, u, i] = await Promise.all([
      sb.from('fx_settings').select('*').maybeSingle(),
      sb.from('item_usd').select('item_id, usd'),
      sb.from('menu_items').select('id, name, name_en, price, sort').order('category_id').order('sort').order('id'),
    ]);
    if (!alive) return;
    const err = f.error || u.error || i.error;
    if (err) {
      setHTML(el, ['PGRST205', '42P01'].includes(err.code) ? emptyTpl('القاعدة بدها ملف التحديث', 'شغّل ملف dd_0015 بقاعدة البيانات حتى يشتغل سعر الصرف.') : errorTpl(err));
      return;
    }
    fx = f.data || {};
    setRoundStep(fx.price_round);
    usd = new Map(u.data.map((x) => [x.item_id, Number(x.usd)]));
    items = i.data;
    render();
  }

  function render() {
    setHTML(el, html`
      <div class="page-head"><h2>سعر الصرف</h2></div>
      <form class="card" data-rate-form novalidate style="max-width:560px;margin-bottom:14px">
        <div class="field"><label for="fx-rate">سعر الدولار الواحد بالليرة</label>
          <input class="input num" id="fx-rate" name="rate" inputmode="decimal" dir="ltr" autocomplete="off" value="${fx.usd_rate ? Number(fx.usd_rate) : ''}"></div>
        <p class="muted" style="font-size:13px;margin-bottom:10px">${fx.usd_rate ? `آخر تعديل: ${fmtDateTime(fx.updated_at)}` : 'لسا ما تحدد سعر صرف.'} · السعر بالليرة يُقرَّب لأقرب ${roundStep()} للأعلى · مربوط بالدولار: <b class="num" data-linked>${usd.size}</b> من <b class="num">${items.length}</b></p>
        <p class="muted" data-summary style="font-size:13px;margin-bottom:10px"></p>
        <p class="form-error" role="alert"></p>
        <button class="btn btn-gold" type="submit">حفظ سعر الصرف</button>
      </form>
      <div class="page-head"><h3>أسعار الأصناف</h3>
        <input class="input" type="search" data-search placeholder="ابحث عن صنف…" aria-label="بحث عن صنف" style="width:200px" value="${search}"></div>
      <p class="muted" style="font-size:13px;margin-bottom:8px">اكتب سعر الصنف بالدولار واطلع من الخانة لينحفظ. فضّي الخانة ليرجع سعره بالليرة يدوي.</p>
      <div data-list></div>`);
    renderList();
    preview();
  }

  function renderList() {
    const list = fuzzy(items, search, (x) => [x.name, x.name_en]);
    setHTML($('[data-list]', el), list.length ? html`<div class="table-wrap"><table class="data">
      <thead><tr><th>الصنف</th><th>بالدولار $</th><th>السعر الحالي</th><th>بعد الحفظ</th></tr></thead>
      <tbody>${list.map((x) => html`<tr data-item="${x.id}">
        <td class="wrap"><b>${x.name}</b></td>
        <td><input class="input num" data-usd inputmode="decimal" dir="ltr" autocomplete="off" aria-label="سعر ${x.name} بالدولار" value="${usd.get(x.id) ?? ''}" style="width:96px"></td>
        <td class="num">${money(x.price)}</td><td class="num" data-next>—</td></tr>`)}</tbody></table></div>` : emptyTpl('لا توجد نتائج'));
    preview();
  }

  /** عرض الأسعار الجديدة قبل الحفظ */
  function preview() {
    const rate = parseMoney($('#fx-rate', el)?.value);
    let changed = 0;
    items.forEach((x) => {
      const u = usd.get(x.id);
      const next = u && rate > 0 ? sypPrice(u, rate) : null;
      if (next !== null && next !== Number(x.price)) changed += 1;
      const cell = $(`tr[data-item="${x.id}"] [data-next]`, el);
      if (!cell) return;
      cell.textContent = next === null ? '—' : next === Number(x.price) ? 'بلا تغيير' : money(next);
      cell.style.fontWeight = next !== null && next !== Number(x.price) ? '800' : '';
    });
    const s = $('[data-summary]', el);
    if (s) s.textContent = rate > 0 && usd.size ? `عند الحفظ بيتغيّر سعر ${fmtNum(changed)} صنف.` : '';
    return changed;
  }

  el.addEventListener('input', (e) => {
    if (e.target.id === 'fx-rate') preview();
    if (e.target.matches('[data-search]')) { search = e.target.value.trim(); renderList(); }
  });

  el.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('.form-error', el);
    const rate = parseMoney($('#fx-rate', el).value);
    err.textContent = '';
    if (!(rate > 0)) { err.textContent = 'اكتب سعر الصرف رقم أكبر من صفر.'; return; }
    const changed = preview();
    const old = Number(fx.usd_rate || 0);
    const far = old && (rate > old * 1.5 || rate < old / 1.5);
    if (!(await confirmDialog(`${far ? '⚠️ الفرق كبير عن السعر السابق، تأكد من الرقم. ' : ''}سعر الدولار ${fmtNum(rate)}، وبيتغيّر سعر ${changed} صنف بالمنيو والكاشير فورًا.`, { okLabel: 'حفظ', danger: !!far }))) return;
    await withBusy($('[data-rate-form] [type=submit]', el), async () => {
      const { data, error } = await sb.rpc('set_usd_rate', { p_rate: rate });
      if (error) { err.textContent = errMsg(error); return; }
      toast(`انحفظ سعر الصرف، وتحدّث سعر ${data} صنف`, 'success', 5000);
      await load();
    });
  });

  el.addEventListener('change', async (e) => {
    const box = e.target.closest('[data-usd]');
    if (!box) return;
    const id = Number(box.closest('[data-item]').dataset.item);
    const value = parseMoney(box.value);
    if (Number.isNaN(value)) { toast('اكتب رقم صحيح، متل 2.5', 'error'); box.value = usd.get(id) ?? ''; return; }
    if ((value ?? null) === (usd.get(id) ?? null)) return;
    box.disabled = true;
    const { data, error } = await sb.rpc('set_item_usd', { p_item: id, p_usd: value });
    box.disabled = false;
    if (error) { toast(errMsg(error), 'error', 6000); box.value = usd.get(id) ?? ''; return; }
    const item = items.find((x) => x.id === id);
    if (value === null) usd.delete(id); else { usd.set(id, Math.round(value * 100) / 100); box.value = usd.get(id); }
    item.price = data;
    $('[data-linked]', el).textContent = usd.size;
    box.closest('tr').children[2].textContent = money(data);
    preview();
    toast(value === null ? `«${item.name}» رجع سعره بالليرة` : `«${item.name}» صار ${money(data)}`, 'success');
  });

  el.addEventListener('click', (e) => { if (e.target.closest('[data-retry]')) load(); });
  setHTML(el, loadingTpl());
  load();
  return () => { alive = false; };
}
