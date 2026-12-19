// Daily Dose — إرسال التقرير اليومي إلى متصفح صاحب المحل أو آيفون (dd_0056)، وطلبات الأقسام إلى من يحضّرها (dd_0059).
// تستدعيها القاعدة كل ساعة عند وجود تقرير. الرمز السري تولّده القاعدة وتتحقق منه report_claim، وكل تقرير يُرسل مرة واحدة.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const HOSTS = /^https:\/\/([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.apple\.com|notify\.windows\.com|push\.services\.mozilla\.com)\//;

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
  const done = (status: number) => new Response(status === 200 ? '{"ok":true}' : '{"ok":false}', { status, headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST") return done(405);
  const secret = req.headers.get("x-report-secret") ?? "";
  if (!/^[0-9a-f]{64}$/.test(secret)) return done(401);
  const url = Deno.env.get("SUPABASE_URL"), key = serviceKey();
  if (!url || !key) return done(500);
  const db = createClient(url, key, { db: { schema: "cafe" }, auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const { data: keys } = await db.from("push_keys").select("public_key, private_key").eq("id", 1).maybeSingle();
    if (!keys) return done(500);
    const { data: jobs, error } = await db.rpc("report_claim", { p_secret: secret });
    if (error) return done(error.code === "42501" ? 401 : 500);
    webpush.setVapidDetails("https://jadkraeem.github.io/daily-dose/", keys.public_key, keys.private_key);
    const dead: number[] = [];
    await Promise.all((jobs ?? []).filter((j: { endpoint: string }) => HOSTS.test(j.endpoint)).map(async (j: { id: number; endpoint: string; p256dh: string; auth: string; msg: unknown }) => {
      try {
        await webpush.sendNotification({ endpoint: j.endpoint, keys: { p256dh: j.p256dh, auth: j.auth } }, JSON.stringify(j.msg), (j.msg as { part?: boolean })?.part ? { TTL: 900, urgency: "high", timeout: 8000 } : { TTL: 43200, urgency: "normal", timeout: 8000 });
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) dead.push(j.id);
      }
    }));
    if (dead.length) await db.from("push_subscriptions").delete().in("id", dead);
    return done(200);
  } catch (_e) {
    return done(500);
  }
});
