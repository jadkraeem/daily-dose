// Daily Dose — دخول العمال برمز PIN (مطبخ / كرسون / أراكيل)
// «login» مفتوحة (محمية بحد المحاولات بالقاعدة). إدارة الرموز لصاحب المحل والكاشير،
// وعلى حسابات العمال فقط: ما بتقدر تلمس حساب صاحب محل أو كاشير.
// المفتاح السري من بيئة Supabase تلقائياً، ولا بينكتب بأي ملف.
import { createClient } from "npm:@supabase/supabase-js@2";

const ORIGINS = ["https://jadkraeem.github.io"];
const PIN_ROLES = ["kitchen", "waiter", "shisha"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AR = /[؀-ۿ]/;

function serviceKey(): string | undefined {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    return keys.default ?? Object.values(keys)[0] as string | undefined;
  } catch {
    return undefined;
  }
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") ?? "";
  const allowed = ORIGINS.includes(origin);
  const headers = {
    "Access-Control-Allow-Origin": allowed ? origin : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json; charset=utf-8",
  };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === "OPTIONS") return new Response(null, { status: allowed ? 204 : 403, headers });
  if (!allowed || req.method !== "POST") return json({ error: "غير مسموح." }, 403);

  const url = Deno.env.get("SUPABASE_URL");
  const key = serviceKey();
  if (!url || !key) return json({ error: "إعدادات السيرفر غير مكتملة." }, 500);
  const db = createClient(url, key, { db: { schema: "cafe" }, auth: { persistSession: false, autoRefreshToken: false } });

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return json({ error: "بيانات الطلب غير صالحة." }, 400);
  const pin = typeof body.pin === "string" ? body.pin.trim() : "";

  try {
    if (body.action === "login") {
      if (!/^[0-9]{6}$/.test(pin)) return json({ error: "الرمز ٦ أرقام." }, 400);
      const ip = req.headers.get("cf-connecting-ip") ?? (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
      const { data, error } = await db.rpc("pin_login", { p_pin: pin, p_ip: ip });
      if (error) return json({ error: "تعذّر التحقق. حاول مرة أخرى." }, 500);
      if (data.error) return json({ error: data.error }, 401);
      const link = await db.auth.admin.generateLink({ type: "magiclink", email: data.email });
      const hash = link.data?.properties?.hashed_token;
      if (link.error || !hash) return json({ error: "تعذّر فتح الجلسة. راجع صاحب المحل." }, 500);
      return json({ token_hash: hash });
    }

    // ---------- ما بعد هون: صاحب المحل أو الكاشير ----------
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: userData, error: userErr } = await db.auth.getUser(token);
    if (userErr || !userData?.user) return json({ error: "الجلسة منتهية. سجّل الدخول من جديد." }, 401);
    const { data: me } = await db.from("profiles").select("role, active, full_name").eq("id", userData.user.id).maybeSingle();
    if (!me || !me.active || !["manager", "cashier"].includes(me.role)) return json({ error: "هذه العملية لصاحب المحل أو الكاشير." }, 403);
    const log = (action: string, subject: string) =>
      db.from("audit_log").insert({ user_id: userData.user.id, by_name: me.full_name, by_role: me.role, action, subject });

    // حساب داخلي بلا كلمة سر معروفة لحدا: الدخول إله بالرمز بس
    const createAccount = async (name: string, role: string) => {
      const email = `pin-${crypto.randomUUID()}@pin.dailydose.app`;
      const made = await db.auth.admin.createUser({ email, password: crypto.randomUUID() + crypto.randomUUID(), email_confirm: true });
      if (made.error || !made.data.user) return null;
      const id = made.data.user.id;
      const p = await db.from("profiles").insert({ id, full_name: name.slice(0, 80), role, email });
      if (p.error) { await db.auth.admin.deleteUser(id); return null; }
      return id;
    };
    const savePin = async (id: string) => {
      const set = await db.rpc("pin_set_account", { p_account: id, p_pin: pin });
      return set.error ? (AR.test(set.error.message) ? set.error.message : "تعذّر حفظ الرمز.") : null;
    };

    if (body.action === "create") {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const role = String(body.role ?? "");
      if (name.length < 1 || name.length > 80) return json({ error: "الاسم مطلوب." }, 400);
      if (!PIN_ROLES.includes(role)) return json({ error: "الوظيفة غير صالحة." }, 400);
      if (!/^[0-9]{6}$/.test(pin)) return json({ error: "الرمز لازم يكون ٦ أرقام." }, 400);
      const id = await createAccount(name, role);
      if (!id) return json({ error: "تعذّر تجهيز حساب الدخول." }, 500);
      const msg = await savePin(id);
      if (msg) { await db.auth.admin.deleteUser(id); return json({ error: msg }, 400); }
      await log("إضافة عامل برمز دخول", name);
      return json({ ok: true, id });
    }

    // الهدف: حساب مباشرة، أو موظف (من صفحة الموظفين، لصاحب المحل)
    let accountId = typeof body.account_id === "string" && UUID_RE.test(body.account_id) ? body.account_id : null;
    let emp: { id: number; name: string; active: boolean; account_id: string | null; recv_waiter: boolean; recv_charcoal: boolean; job: string | null } | null = null;
    if (!accountId) {
      const employeeId = Number(body.employee_id);
      if (!Number.isInteger(employeeId) || employeeId < 1) return json({ error: "العامل غير صالح." }, 400);
      if (me.role !== "manager") return json({ error: "هذه العملية لصاحب المحل." }, 403);
      const { data } = await db.from("employees").select("id, name, active, account_id, recv_waiter, recv_charcoal, job").eq("id", employeeId).maybeSingle();
      if (!data) return json({ error: "الموظف غير موجود." }, 404);
      emp = data;
      accountId = data.account_id;
    }
    let account: { id: string; role: string; full_name: string } | null = null;
    if (accountId) {
      const { data } = await db.from("profiles").select("id, role, full_name").eq("id", accountId).maybeSingle();
      account = data;
      if (!account) return json({ error: "الحساب غير موجود." }, 404);
      if (!PIN_ROLES.includes(account.role)) return json({ error: "هذا حساب كاشير أو إدارة. رمز الدخول للمطبخ والكرسون والأراكيل فقط." }, 400);
      // عامل فُتحت له أقسام إضافية: لا يدير دخوله إلا صاحب المحل، حتى لا يدخل الكاشير مكانه
      if (me.role !== "manager") {
        const extra = await db.rpc("account_extra", { p_account: account.id });
        if (extra.error || extra.data) return json({ error: "لهذا العامل صلاحيات إضافية، فلا يدير دخوله إلا صاحب المحل." }, 403);
      }
    }

    if (body.action === "set") {
      if (!/^[0-9]{6}$/.test(pin)) return json({ error: "الرمز لازم يكون ٦ أرقام." }, 400);
      let created: string | null = null;
      if (!account) {
        if (!emp || !emp.active) return json({ error: "الموظف متوقف أو غير موجود." }, 400);
        const role = emp.recv_waiter ? "waiter" : emp.recv_charcoal ? "shisha" : ["مطبخ", "باريستا"].includes(emp.job ?? "") ? "kitchen" : null;
        if (!role) return json({ error: "حدد وظيفته أولاً من «تعديل» (كرسون، أراكيل، مطبخ)." }, 400);
        created = await createAccount(emp.name, role);
        if (!created) return json({ error: "تعذّر تجهيز حساب الدخول." }, 500);
        const l = await db.from("employees").update({ account_id: created }).eq("id", emp.id);
        if (l.error) { await db.auth.admin.deleteUser(created); return json({ error: "تعذّر ربط حساب الدخول." }, 500); }
        account = { id: created, role, full_name: emp.name };
      }
      const msg = await savePin(account.id);
      if (msg) { if (created) await db.auth.admin.deleteUser(created); return json({ error: msg }, 400); }
      await db.from("profiles").update({ active: true }).eq("id", account.id);
      await db.auth.admin.updateUserById(account.id, { ban_duration: "none" });
      await log("تعيين رمز دخول", account.full_name);
      return json({ ok: true });
    }

    if (!account) return json({ error: "ما إله حساب دخول." }, 404);

    if (body.action === "toggle" || body.action === "remove") {
      const active = body.action === "toggle" && body.active === true;
      if (body.action === "remove") await db.from("account_pins").delete().eq("profile_id", account.id);
      const p = await db.from("profiles").update({ active }).eq("id", account.id);
      if (p.error) return json({ error: "تعذّر تحديث الحساب." }, 500);
      const ban = await db.auth.admin.updateUserById(account.id, { ban_duration: active ? "none" : "876000h" });
      if (ban.error) return json({ error: "تغيّرت الحالة بس تعذّر تحديث الدخول. حاول مرة أخرى." }, 500);
      await log(body.action === "remove" ? "إلغاء رمز دخول" : active ? "تفعيل عامل" : "إيقاف عامل", account.full_name);
      return json({ ok: true });
    }

    return json({ error: "عملية غير معروفة." }, 400);
  } catch (_e) {
    return json({ error: "حدث خطأ غير متوقع. حاول مرة أخرى." }, 500);
  }
});
