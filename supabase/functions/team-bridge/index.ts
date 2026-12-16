// Daily Dose — جسر تطبيق الفريق الموحّد (برايم فيو).
// الموظف يدخل تطبيق «برايم تيم» (‎/primeteam/) برقمه ورمزه، ثم يضغط «فتح ديلي دوز»:
//   action = "open": نتحقق من جلسته في القاعدة المركزية (team_external_me بجلسته نفسها)، فنعرف دوره وهل هو في دوامه،
//                    ثم نجهّز حسابه هنا (cafe.profiles) ونعيد جلسة جاهزة والصفحة التي تناسب دوره ومفتاح حفظ الجلسة.
//   action = "whoami": تسأله دالة «team» المركزية عن صاحب جلسة ديلي دوز (لربط المدير بالفريق دون رموز).
//   action = "sync": مالك المشروع أو مديره أوقف موظفاً أو أزاله من الفريق ← نوقف حسابه هنا فوراً.
// لا مفتاح سري مشترك: عنوان القاعدة المركزية ومفتاحها العام (publishable) ليسا سريين، والتحقق بجلسة المستخدم نفسه.
// المفتاح السري لهذه القاعدة يأتي من بيئة Supabase تلقائياً ولا يُكتب في أي ملف.
import { createClient } from "npm:@supabase/supabase-js@2";

const ORIGINS = ["https://jadkraeem.github.io"];
const HUB_URL = "https://wsgpvqwapdpmpqsdjbks.supabase.co";
const HUB_KEY = "sb_publishable_NRLTHP1jIdH_DYL7-jtOCw_XXe8s4Tf";
const PROJECT = "dailydose";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AR = /[؀-ۿ]/;

// دور الفريق ← دور ديلي دوز، وصفحته، ومفتاح الجلسة الذي تقرؤه تلك الصفحة
const ROLE: Record<string, string> = { owner: "manager", manager: "manager", cashier: "cashier", kitchen: "kitchen", waiter: "waiter", captain: "waiter", hall: "waiter", charcoal: "shisha" };
const PAGE: Record<string, { page: string; store: string }> = {
  manager: { page: "casher.html", store: "dd-cafe-auth" },
  cashier: { page: "casher.html", store: "dd-cafe-auth" },
  kitchen: { page: "kitchen.html", store: "dd-cafe-auth-kitchen" },
  waiter: { page: "waiter.html", store: "dd-cafe-auth-hall" },
  shisha: { page: "waiter.html", store: "dd-cafe-auth-hall" },
};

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

/** استدعاء دالة في القاعدة المركزية بجلسة المستخدم نفسه */
async function hub(fn: string, token: string, args: Record<string, unknown>) {
  const r = await fetch(`${HUB_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: HUB_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    const m = typeof data?.message === "string" ? data.message : "";
    return { error: AR.test(m) ? m : r.status === 401 ? "انتهت جلستك في تطبيق الفريق. ادخل من جديد." : "تعذّر التحقق من حسابك في تطبيق الفريق." };
  }
  return { data };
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
  if (!url || !key) return json({ error: "إعدادات الخادم غير مكتملة." }, 500);
  const db = createClient(url, key, { db: { schema: "cafe" }, auth: { persistSession: false, autoRefreshToken: false } });

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;

  // ---------- من أنا؟ (تسأله دالة الفريق المركزية لربط مدير ديلي دوز بتطبيق الفريق تلقائياً) ----------
  if (body?.action === "whoami") {
    const dd = typeof body.token === "string" ? body.token : "";
    if (dd.length < 20 || dd.length > 4000) return json({ error: "انتهت جلستك. ادخل من جديد." }, 401);
    const u = await db.auth.getUser(dd);
    if (u.error || !u.data.user) return json({ error: "انتهت جلستك. ادخل من جديد." }, 401);
    if ((u.data.user.email ?? "").endsWith("@team.dailydose.app")) return json({ error: "حسابك مربوط بتطبيق الفريق بالفعل." }, 403);
    const { data: p } = await db.from("profiles").select("role, active, full_name").eq("id", u.data.user.id).maybeSingle();
    if (!p?.active) return json({ error: "حسابك غير مفعّل." }, 403);
    return json({ uid: u.data.user.id, role: p.role, name: p.full_name ?? "" });
  }

  const token = typeof body?.hub_token === "string" ? body.hub_token : "";
  if (!body || token.length < 20 || token.length > 4000) return json({ error: "بيانات الطلب غير صالحة." }, 400);

  const emailOf = (hubUser: string) => `team-${hubUser}@team.dailydose.app`;
  const findProfile = async (hubUser: string) =>
    (await db.from("profiles").select("id, role, active, full_name").eq("email", emailOf(hubUser)).maybeSingle()).data;

  try {
    // ---------- فتح ديلي دوز للموظف ----------
    if (body.action === "open") {
      const me = await hub("team_external_me", token, { p_project: PROJECT });
      if (me.error) return json({ error: me.error }, 403);
      const m = me.data as { user_id: string; role: string; name: string; on_duty: boolean; suspended: boolean };
      if (!m?.user_id || !UUID_RE.test(m.user_id)) return json({ error: "تعذّر التحقق من حسابك." }, 403);
      if (m.suspended) return json({ error: "أوقفت الإدارة حسابك في هذا المشروع." }, 403);
      if (!m.on_duty) return json({ error: "أنت خارج وقت دوامك الآن. تُفتح أدواتك قبل موعدك بنصف ساعة، أو حين تسمح لك الإدارة." }, 403);
      const role = ROLE[m.role];
      if (!role) return json({ error: "دورك في الفريق لا يقابله دور في هذا المشروع." }, 403);
      const name = (m.name || "موظف").slice(0, 80);
      const email = emailOf(m.user_id);

      let p = await findProfile(m.user_id);
      if (!p) {
        const made = await db.auth.admin.createUser({ email, password: crypto.randomUUID() + crypto.randomUUID(), email_confirm: true, user_metadata: { team_user: m.user_id } });
        if (made.error || !made.data.user) return json({ error: "تعذّر تجهيز حسابك في المشروع." }, 500);
        const ins = await db.from("profiles").insert({ id: made.data.user.id, full_name: name, role, email, active: true });
        if (ins.error) { await db.auth.admin.deleteUser(made.data.user.id); return json({ error: "تعذّر تجهيز حسابك في المشروع." }, 500); }
        await db.from("audit_log").insert({ user_id: made.data.user.id, by_name: name, by_role: role, action: "انضمام من تطبيق الفريق", subject: name });
        p = { id: made.data.user.id, role, active: true, full_name: name };
      } else if (p.role !== role || !p.active || p.full_name !== name) {
        // الدور والاسم يتبعان تطبيق الفريق دائماً
        await db.from("profiles").update({ role, active: true, full_name: name }).eq("id", p.id);
        await db.auth.admin.updateUserById(p.id, { ban_duration: "none" });
      }
      const link = await db.auth.admin.generateLink({ type: "magiclink", email });
      const hash = link.data?.properties?.hashed_token;
      if (link.error || !hash) return json({ error: "تعذّر فتح الجلسة. حاول مرة أخرى." }, 500);
      // نفتح الجلسة هنا ونعيدها جاهزة: التطبيق يحفظها بمفتاح الصفحة ثم يفتحها (نفس النطاق)
      const auth = createClient(url, Deno.env.get("SUPABASE_ANON_KEY") ?? key, { auth: { persistSession: false, autoRefreshToken: false } });
      const v = await auth.auth.verifyOtp({ token_hash: hash, type: "email" });
      if (v.error || !v.data.session) return json({ error: "تعذّر فتح الجلسة. حاول مرة أخرى." }, 500);
      return json({ session: v.data.session, ...PAGE[role], role });
    }

    // ---------- مزامنة إيقاف أو إزالة (من مالك المشروع أو مديره) ----------
    if (body.action === "sync") {
      const target = typeof body.user_id === "string" && UUID_RE.test(body.user_id) ? body.user_id : "";
      if (!target) return json({ error: "الموظف غير صالح." }, 400);
      const st = await hub("team_external_check", token, { p_project: PROJECT, p_user: target });
      if (st.error) return json({ error: st.error }, 403);
      const s = st.data as { role: string | null; suspended: boolean; name: string };
      const p = await findProfile(target);
      if (!p) return json({ ok: true, synced: false });
      const off = !s.role || s.suspended;
      if (off) {
        await db.from("profiles").update({ active: false }).eq("id", p.id);
        await db.auth.admin.updateUserById(p.id, { ban_duration: "876000h" });
      } else if (ROLE[s.role!] && ROLE[s.role!] !== p.role) {
        await db.from("profiles").update({ role: ROLE[s.role!] }).eq("id", p.id);
      }
      return json({ ok: true, synced: true, active: !off });
    }

    return json({ error: "عملية غير معروفة." }, 400);
  } catch (_e) {
    return json({ error: "حدث خطأ غير متوقع. حاول مرة أخرى." }, 500);
  }
});
