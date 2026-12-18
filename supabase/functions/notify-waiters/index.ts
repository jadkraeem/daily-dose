// Daily Dose — إشعارات نداءات الطاولات لموبايلات الكراسين (المتصفح، وتطبيق أندرويد عبر الاتصال الدائم)
// بترسل فقط نداءات حقيقية موجودة بالقاعدة ولسا ما انبعتت (فاستدعاؤها المتكرر ما بيعمل إزعاج).
// مفاتيح الإشعارات بتتولّد هون وبتنحفظ بالقاعدة، ولا بتنكتب بأي ملف.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const ORIGINS = ["https://jadkraeem.github.io"];
const HOSTS = /^https:\/\/([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.apple\.com|notify\.windows\.com|push\.services\.mozilla\.com)\//;
const TEXT: Record<string, string> = { waiter: "🙋 بدها الكرسون", charcoal: "🔥 بدها تغيير فحم", bill: "🧾 بدها الفاتورة" };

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

  try {
    let { data: keys } = await db.from("push_keys").select("public_key, private_key").eq("id", 1).maybeSingle();
    if (!keys) {
      const made = webpush.generateVAPIDKeys();
      await db.from("push_keys").upsert({ id: 1, public_key: made.publicKey, private_key: made.privateKey }, { onConflict: "id", ignoreDuplicates: true });
      ({ data: keys } = await db.from("push_keys").select("public_key, private_key").eq("id", 1).maybeSingle());
    }
    if (!keys) return json({ error: "تعذّر تجهيز مفاتيح الإشعارات." }, 500);

    const body = await req.json().catch(() => ({}));
    if (body?.action === "key") return json({ publicKey: keys.public_key });

    // نحجز النداءات الجديدة أولاً حتى ما تنبعت مرتين
    const { data: calls, error } = await db.from("service_calls")
      .update({ pushed_at: new Date().toISOString() })
      .is("pushed_at", null).is("done_at", null)
      .gte("created_at", new Date(Date.now() - 5 * 60000).toISOString())
      .select("id, table_number, kind");
    if (error) return json({ error: "تعذّر قراءة النداءات." }, 500);
    if (!calls?.length) return json({ sent: 0 });

    // كل نوع نداء بيروح لأجهزة أصحاب هالوظيفة بس (الكرسون / مسؤول الأراكيل)
    const targets: Record<string, { id: number; endpoint: string; p256dh: string; auth: string }[]> = {};
    for (const kind of new Set(calls.map((c) => c.kind))) {
      const { data } = await db.rpc("push_targets", { p_kind: kind });
      targets[kind] = data ?? [];
    }

    webpush.setVapidDetails("https://jadkraeem.github.io/daily-dose/", keys.public_key, keys.private_key);
    let sent = 0;
    const dead: number[] = [];
    await Promise.all(calls.flatMap((call) => (targets[call.kind] ?? []).filter((s) => HOSTS.test(s.endpoint)).map(async (s) => {
      const payload = JSON.stringify({ id: call.id, title: `طاولة ${call.table_number}`, body: TEXT[call.kind] ?? "نداء" });
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 300, urgency: "high", timeout: 8000 });
        sent += 1;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) dead.push(s.id);
      }
    })));
    // تطبيق أندرويد «ديلي دوز» دون Google: بثّ مباشر على قناة كل جهاز + صندوق لما يفوته (dd_0047)
    for (const call of calls) {
      const live = (targets[call.kind] ?? []).filter((s) => s.endpoint.startsWith("rt:"));
      if (!live.length) continue;
      const { data: n } = await db.rpc("push_live", { p_ids: live.map((s) => s.id), p_msg: { title: `طاولة ${call.table_number}`, body: TEXT[call.kind] ?? "نداء", path: "", cafe: "", tag: `call-${call.id}` } });
      sent += Number(n) || 0;
    }
    if (dead.length) await db.from("push_subscriptions").delete().in("id", dead);
    return json({ sent });
  } catch (_e) {
    return json({ error: "حدث خطأ غير متوقع." }, 500);
  }
});
