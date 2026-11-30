// Daily Dose — دخول موظفين الصالة برمز PIN
// «login» مفتوحة (محمية بحد المحاولات بالقاعدة). «set» و«remove» لصاحب المحل فقط.
// المفتاح السري من بيئة Supabase تلقائياً، ولا بينكتب بأي ملف.
import { createClient } from "npm:@supabase/supabase-js@2";

const ORIGINS = ["https://jadkraeem.github.io"];
const HALL = ["waiter", "shisha"];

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

    // ما بعد هون: صاحب المحل فقط
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: userData, error: userErr } = await db.auth.getUser(token);
    if (userErr || !userData?.user) return json({ error: "الجلسة منتهية. سجّل الدخول من جديد." }, 401);
    const { data: me } = await db.from("profiles").select("role, active, full_name").eq("id", userData.user.id).maybeSingle();
    if (!me || !me.active || me.role !== "manager") return json({ error: "هذه العملية لصاحب المحل فقط." }, 403);

    const employeeId = Number(body.employee_id);
    if (!Number.isInteger(employeeId) || employeeId < 1) return json({ error: "الموظف غير صالح." }, 400);
    const { data: emp } = await db.from("employees").select("id, name, active, account_id, recv_waiter, recv_charcoal").eq("id", employeeId).maybeSingle();
    if (!emp) return json({ error: "الموظف غير موجود." }, 404);
    const log = (action: string) =>
      db.from("audit_log").insert({ user_id: userData.user.id, by_name: me.full_name, by_role: me.role, action, subject: emp.name });

    let account: { id: string; role: string } | null = null;
    if (emp.account_id) {
      const { data } = await db.from("profiles").select("id, role").eq("id", emp.account_id).maybeSingle();
      account = data;
    }
    if (account && !HALL.includes(account.role)) {
      return json({ error: "هالموظف مربوط بحساب كاشير أو إدارة. رمز الدخول للكرسون والأراكيل فقط." }, 400);
    }

    if (body.action === "remove") {
      await db.from("staff_pins").delete().eq("employee_id", emp.id);
      if (account) await db.from("profiles").update({ active: false }).eq("id", account.id);
      await log("إلغاء رمز دخول");
      return json({ ok: true });
    }

    if (body.action === "set") {
      if (!/^[0-9]{6}$/.test(pin)) return json({ error: "الرمز لازم يكون ٦ أرقام." }, 400);
      if (!emp.active) return json({ error: "الموظف متوقف." }, 400);
      if (!emp.recv_waiter && !emp.recv_charcoal) return json({ error: "حدد أولاً شو بتوصله إشعارات (كرسون أو فحم) من «تعديل»." }, 400);
      let created: string | null = null;
      if (!account) {
        // حساب داخلي بلا كلمة سر معروفة لحدا: الدخول إله بالرمز بس
        const email = `pin-${crypto.randomUUID()}@pin.dailydose.app`;
        const password = crypto.randomUUID() + crypto.randomUUID();
        const made = await db.auth.admin.createUser({ email, password, email_confirm: true });
        if (made.error || !made.data.user) return json({ error: "تعذّر تجهيز حساب الدخول." }, 500);
        created = made.data.user.id;
        const role = emp.recv_waiter ? "waiter" : "shisha";
        const p = await db.from("profiles").insert({ id: created, full_name: emp.name.slice(0, 80), role, email });
        const l = p.error ? p : await db.from("employees").update({ account_id: created }).eq("id", emp.id);
        if (l.error) {
          await db.auth.admin.deleteUser(created);
          return json({ error: "تعذّر ربط حساب الدخول." }, 500);
        }
        account = { id: created, role };
      }
      await db.from("profiles").update({ active: true }).eq("id", account.id);
      const set = await db.rpc("pin_set", { p_employee: emp.id, p_pin: pin });
      if (set.error) {
        if (created) await db.auth.admin.deleteUser(created);   // الملف والربط بينشالوا معه
        return json({ error: /[؀-ۿ]/.test(set.error.message) ? set.error.message : "تعذّر حفظ الرمز." }, 400);
      }
      await log("تعيين رمز دخول");
      return json({ ok: true });
    }

    return json({ error: "عملية غير معروفة." }, 400);
  } catch (_e) {
    return json({ error: "حدث خطأ غير متوقع. حاول مرة أخرى." }, 500);
  }
});
