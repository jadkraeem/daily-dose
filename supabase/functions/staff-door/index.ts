// Daily Dose — باب العمال (dd_0060): فتح الحساب برمز صاحب المحل، والدخول بالرقم أو البريد مع الرمز السري، والدخول بالبصمة.
// البصمة نفسها لا تغادر الجوال: يُحفظ هنا المفتاح العام فقط، ويوقّع الجوال تحدياً يُستعمل مرة واحدة.
// المفتاح السري من بيئة Supabase تلقائياً، ولا يُكتب في أي ملف.
import { createClient } from "npm:@supabase/supabase-js@2";
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from "npm:@simplewebauthn/server@13.1.1";

const ORIGINS = ["https://jadkraeem.github.io"];
const RP = "jadkraeem.github.io";
const AR = /[\u0600-\u06FF]/;
const ID = /^[A-Za-z0-9_-]{16,400}$/;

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
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** توقيع أندرويد بصيغة DER ← الصيغة الخام (64 بايت) */
function rawSig(der: Uint8Array): Uint8Array {
  const out = new Uint8Array(64);
  let i = 2;
  for (const at of [0, 32]) {
    if (der[i] !== 2) throw new Error("sig");
    const len = der[i + 1];
    let n = der.slice(i + 2, i + 2 + len);
    while (n.length > 32 && n[0] === 0) n = n.slice(1);
    if (n.length > 32) throw new Error("sig");
    out.set(n, at + 32 - n.length);
    i += 2 + len;
  }
  return out;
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
  const fail = (error: string, status = 400) => json({ error }, status);
  if (req.method === "OPTIONS") return new Response(null, { status: allowed ? 204 : 403, headers });
  if (!allowed || req.method !== "POST") return fail("غير مسموح.", 403);
  const url = Deno.env.get("SUPABASE_URL"), key = serviceKey();
  if (!url || !key) return fail("إعدادات الخادم غير مكتملة.", 500);
  const db = createClient(url, key, { db: { schema: "cafe" }, auth: { persistSession: false, autoRefreshToken: false } });
  const b = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!b) return fail("بيانات الطلب غير صالحة.");
  const ip = req.headers.get("cf-connecting-ip") ?? (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const arabic = (m: string, other: string) => (AR.test(m) ? m : other);

  const session = async (email: string) => {
    const link = await db.auth.admin.generateLink({ type: "magiclink", email });
    const hash = link.data?.properties?.hashed_token;
    return link.error || !hash ? fail("تعذّر فتح الجلسة. راجع صاحب المحل.", 500) : json({ token_hash: hash });
  };

  try {
    // ---------- فتح الحساب برمز صاحب المحل ----------
    if (b.action === "code" || b.action === "open") {
      const code = str(b.code, 6);
      if (!/^[0-9]{6}$/.test(code)) return fail("رمز صاحب المحل 6 أرقام.");
      const { data: who, error } = await db.rpc("pin_login", { p_pin: code, p_ip: ip });
      if (error) return fail("تعذّر التحقق. حاول مرة أخرى.", 500);
      if (who.error) return fail(who.error, 401);
      const { data: p } = await db.from("profiles").select("full_name, role").eq("id", who.user_id).maybeSingle();
      if (b.action === "code") return json({ name: p?.full_name ?? "", role: p?.role ?? "" });

      const kind = b.kind === "email" ? "email" : "phone", value = str(b.value).toLowerCase(), pin = str(b.pin, 6);
      const password = typeof b.password === "string" ? b.password : "";
      if (kind === "phone" && !/^09[0-9]{8}$/.test(value)) return fail("رقم الجوال يبدأ بـ09 ويتكوّن من 10 أرقام.");
      if (kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return fail("البريد الإلكتروني غير صالح.");
      if (kind === "email" && (password.length < 8 || password.length > 72)) return fail("كلمة السر 8 أحرف على الأقل.");
      if (!/^[0-9]{6}$/.test(pin)) return fail("الرمز السري 6 أرقام.");
      if (/^([0-9])\1{5}$/.test(pin) || ["123456", "654321", "012345"].includes(pin)) return fail("هذا الرمز سهل التخمين. اختر غيره.");
      // بالرقم: بريد داخلي لا يُستعمل للدخول. بالبريد: بريده وكلمة سره (لا يراها أحد)
      const email = kind === "email" ? value : `pin-${crypto.randomUUID()}@pin.dailydose.app`;
      const up = await db.auth.admin.updateUserById(who.user_id, { email, password: kind === "email" ? password : crypto.randomUUID() + crypto.randomUUID().slice(0, 30), email_confirm: true });
      if (up.error) return fail(/already|exists|registered/i.test(up.error.message) ? "هذا البريد مستعمل لحساب آخر." : /password/i.test(up.error.message) ? "كلمة السر ضعيفة أو شائعة. اختر غيرها." : "تعذّر فتح الحساب. حاول مرة أخرى.");
      await db.from("profiles").update({ email }).eq("id", who.user_id);
      const done = await db.rpc("door_open", { p_account: who.user_id, p_kind: kind, p_contact: value, p_pin: pin, p_device: str(b.device, 80) });
      if (done.error) return fail(arabic(done.error.message, "تعذّر فتح الحساب. حاول مرة أخرى."));
      return await session(email);
    }

    // ---------- الدخول بالرقم أو البريد مع الرمز السري ----------
    if (b.action === "enter") {
      const { data, error } = await db.rpc("door_enter", { p_who: str(b.who), p_pin: str(b.pin, 6), p_ip: ip });
      if (error) return fail("تعذّر التحقق. حاول مرة أخرى.", 500);
      return data.error ? fail(data.error, 401) : await session(data.email);
    }

    // ---------- الدخول بالبصمة ----------
    if (b.action === "bio-login-start") {
      const ids = (Array.isArray(b.ids) ? b.ids : []).filter((x): x is string => typeof x === "string" && ID.test(x)).slice(0, 5);
      if (!ids.length) return fail("لا توجد بصمة على هذا الجهاز.");
      const options = await generateAuthenticationOptions({ rpID: RP, userVerification: "required", allowCredentials: ids.map((id) => ({ id, transports: ["internal" as const] })) });
      const { data, error } = await db.rpc("bio_challenge", { p_challenge: options.challenge, p_user: null });
      return error ? fail("تعذّر التحقق. حاول مرة أخرى.", 500) : json({ id: data, options });
    }
    if (b.action === "bio-login") {
      const { data: ch } = await db.rpc("bio_take", { p_id: str(b.id, 36) });
      if (!ch || ch.user_id) return fail("انتهت المهلة. حاول مرة أخرى.", 401);
      const res = b.response as Record<string, unknown> | undefined, app = b.app as { key?: string; sig?: string } | undefined;
      const credId = str(res ? res.id : app?.key, 400);
      const { data: k } = ID.test(credId) ? await db.rpc("bio_get", { p_id: credId }) : { data: null };
      if (!k) return fail("هذه البصمة لم تعد مفعّلة. ادخل بالرمز السري ثم فعّلها من جديد.", 401);
      let counter = Number(k.counter), good = false;
      try {
        if (res && k.kind === "web") {
          const v = await verifyAuthenticationResponse({ response: res as never, expectedChallenge: ch.challenge, expectedOrigin: ORIGINS, expectedRPID: RP, requireUserVerification: true,
            credential: { id: k.id, publicKey: bytes(k.public_key), counter } });
          good = v.verified; counter = v.authenticationInfo.newCounter;
        } else if (app && k.kind === "app") {
          const pub = await crypto.subtle.importKey("spki", bytes(k.public_key), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
          good = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, rawSig(bytes(str(app.sig, 400))), new TextEncoder().encode(ch.challenge));
        }
      } catch { good = false; }
      if (!good) return fail("لم تُقبل البصمة. حاول مرة أخرى أو ادخل بالرمز السري.", 401);
      await db.rpc("bio_used", { p_id: k.id, p_counter: counter });
      return await session(k.email);
    }

    // ---------- تفعيل البصمة: لصاحب الجلسة على جهازه ----------
    if (b.action === "bio-start" || b.action === "bio-add") {
      const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
      const { data: u, error: ue } = await db.auth.getUser(token);
      if (ue || !u?.user) return fail("انتهت الجلسة. سجّل الدخول من جديد.", 401);
      const { data: me } = await db.from("profiles").select("full_name, active").eq("id", u.user.id).maybeSingle();
      if (!me?.active) return fail("الحساب غير فعّال.", 403);
      if (b.action === "bio-start") {
        const options = await generateRegistrationOptions({ rpName: "Daily Dose", rpID: RP, userName: me.full_name || "Daily Dose", userDisplayName: me.full_name || "Daily Dose",
          attestationType: "none", authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" } });
        const { data, error } = await db.rpc("bio_challenge", { p_challenge: options.challenge, p_user: u.user.id });
        return error ? fail("تعذّر التحضير. حاول مرة أخرى.", 500) : json({ id: data, options });
      }
      const { data: ch } = await db.rpc("bio_take", { p_id: str(b.id, 36) });
      if (!ch || ch.user_id !== u.user.id) return fail("انتهت المهلة. حاول مرة أخرى.");
      let row: { id: string; kind: string; key: string; counter: number } | null = null;
      try {
        if (b.response) {
          const v = await verifyRegistrationResponse({ response: b.response as never, expectedChallenge: ch.challenge, expectedOrigin: ORIGINS, expectedRPID: RP, requireUserVerification: true });
          if (v.verified && v.registrationInfo) row = { id: v.registrationInfo.credential.id, kind: "web", key: b64u(v.registrationInfo.credential.publicKey), counter: v.registrationInfo.credential.counter };
        } else {
          // مفتاح أندرويد: يجب أن يوقّع التحدي بعد البصمة حتى يُقبل
          const app = b.app as { key?: string; pub?: string; sig?: string };
          const pub = await crypto.subtle.importKey("spki", bytes(str(app.pub, 400)), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
          if (ID.test(str(app.key, 400)) && await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, rawSig(bytes(str(app.sig, 400))), new TextEncoder().encode(ch.challenge))) {
            row = { id: str(app.key, 400), kind: "app", key: b64u(bytes(str(app.pub, 400))), counter: 0 };
          }
        }
      } catch { row = null; }
      if (!row) return fail("تعذّر تفعيل البصمة. حاول مرة أخرى.");
      const add = await db.rpc("bio_add", { p_id: row.id, p_user: u.user.id, p_kind: row.kind, p_key: row.key, p_counter: row.counter, p_device: str(b.device, 80) });
      return add.error ? fail(arabic(add.error.message, "تعذّر تفعيل البصمة. حاول مرة أخرى.")) : json({ ok: true, key: row.id });
    }
    return fail("عملية غير معروفة.");
  } catch (_e) {
    return fail("حدث خطأ غير متوقع. حاول مرة أخرى.", 500);
  }
});
