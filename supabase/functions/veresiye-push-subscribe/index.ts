import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};
const enc = new TextEncoder();

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers });
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function secretKey() {
  const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
  const key = keys.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!key) throw new Error("Supabase secret key missing");
  return key as string;
}
async function hmac(value: string) {
  const root = secretKey();
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(`SilopiDijital-Veresiye:v1:customer-session:${root}`));
  const key = await crypto.subtle.importKey("raw", digest, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(value));
  return Array.from(new Uint8Array(sig), b => b.toString(16).padStart(2, "0")).join("");
}
function decodeB64Url(s: string) {
  const x = s.replace(/-/g, "+").replace(/_/g, "/");
  return new Uint8Array(atob(x + "=".repeat((4 - x.length % 4) % 4)).split("").map(c => c.charCodeAt(0)));
}
async function verifyToken(token: string) {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  if (!safeEqual(await hmac(parts[0]), parts[1])) return null;
  try {
    const p = JSON.parse(new TextDecoder().decode(decodeB64Url(parts[0])));
    if (typeof p.exp !== "number" || p.exp < Date.now()/1000 ||
      typeof p.customer_id !== "string" || typeof p.business_id !== "string" ||
      typeof p.code_hash !== "string" || typeof p.issued_at_ms !== "number") return null;
    return p;
  } catch { return null; }
}
function admin() {
  return createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } });
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ success: false, message: "POST required" }, 405);
  try {
    const body = await req.json();
    const token = String(body.session_token || "");
    if (!token || token.length > 4096) return json({ success: false, message: "Müşteri oturumu geçersiz." }, 401);
    const payload = await verifyToken(token);
    if (!payload) return json({ success: false, message: "Müşteri oturumu geçersiz veya süresi dolmuş." }, 401);

    const sub = body.subscription || {};
    const endpoint = String(sub.endpoint || "");
    const p256dh = String(sub.keys?.p256dh || "");
    const auth = String(sub.keys?.auth || "");
    if (!endpoint.startsWith("https://") || endpoint.length > 2048 || !p256dh || !auth) {
      return json({ success: false, message: "Push aboneliği geçersiz." }, 400);
    }
    const trusted = new Set(["fcm.googleapis.com", "web.push.apple.com", "updates.push.services.mozilla.com", "push.services.mozilla.com"]);
    const u = new URL(endpoint);
    if (u.protocol !== "https:" || u.username || u.password || u.port || !trusted.has(u.hostname.toLowerCase())) {
      return json({ success: false, message: "Push sağlayıcı adresi desteklenmiyor." }, 400);
    }
    const decode = (s: string) => {
      const x=s.replace(/-/g,"+").replace(/_/g,"/");
      return atob(x+"=".repeat((4-x.length%4)%4)).length;
    };
    if (decode(p256dh)!==65 || decode(auth)!==16) return json({ success:false, message:"Push anahtarları geçersiz." },400);

    const db = admin();
    const { data: business, error: be } = await db.rpc("get_default_business_id");
    if (be || business !== payload.business_id) return json({ success:false, message:"İşletme doğrulanamadı." },401);
    const { data: access, error: ae } = await db.from("veresiye_portal_access")
      .select("customer_id,access_code_hash,updated_at,is_active")
      .eq("business_id", payload.business_id).eq("customer_id", payload.customer_id)
      .eq("is_active", true).maybeSingle();
    if (ae) throw ae;
    if (!access || access.access_code_hash !== payload.code_hash ||
      (access.updated_at && new Date(access.updated_at).getTime() > payload.issued_at_ms)) {
      return json({ success:false, message:"Veresiye erişimi kapalı veya oturum yenilenmiş." },401);
    }
    const { data: existing, error: ee } = await db.from("push_subscriptions")
      .select("id,customer_id,business_id").eq("endpoint", endpoint).maybeSingle();
    if (ee) throw ee;
    if (existing && (existing.customer_id !== payload.customer_id || existing.business_id !== payload.business_id)) {
      return json({ success:false, message:"Bu cihaz başka müşteri hesabına kayıtlı." },409);
    }
    if (!existing) {
      const { count, error: ce } = await db.from("push_subscriptions").select("id",{count:"exact",head:true})
        .eq("customer_id",payload.customer_id).eq("business_id",payload.business_id);
      if (ce) throw ce;
      if ((count || 0) >= 10) return json({success:false,message:"Hesap başına en fazla 10 cihaz kaydedilebilir."},429);
    }
    const now = new Date().toISOString();
    const { error: se } = await db.from("push_subscriptions").upsert({
      business_id:payload.business_id, customer_id:payload.customer_id, endpoint, p256dh, auth,
      updated_at:now, last_seen_at:now,
    },{onConflict:"endpoint"});
    if (se) throw se;
    return json({success:true,message:"Bu cihaz SD Veresiye bildirimlerine kaydedildi."});
  } catch (e) {
    console.error("push-subscribe",e);
    return json({success:false,message:"Abonelik kaydedilemedi."},500);
  }
});