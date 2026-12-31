// Reads the title and preview picture of a part's page, the way a chat app unfurls a link.
// Approved members only, model-sharing sites only. With store:true (owner only) the result is saved for the library cards.
import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SITES = ["makerworld.com", "printables.com", "thingiverse.com", "cults3d.com", "myminifactory.com", "thangs.com",
  "cgtrader.com", "youmagine.com", "crealitycloud.com", "stlfinder.com", "3dgo.app", "github.com"];
function allowed(u: URL) {
  return u.protocol === "https:" && !u.port && !u.username && SITES.some((d) => u.hostname === d || u.hostname.endsWith("." + d));
}
function meta(html: string, keys: string[]) {
  for (const k of keys) {
    const a = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']+)["']`, "i")) ||
      html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${k}["']`, "i"));
    if (a) return a[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").trim();
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: who, error: aErr } = await admin.auth.getUser(token);
  if (aErr || !who?.user) return json({ error: "Sign in first." }, 401);
  const { data: prof } = await admin.from("profiles").select("status,is_owner").eq("id", who.user.id).maybeSingle();
  if (!prof || prof.status !== "approved") return json({ error: "Your account is not approved yet." }, 403);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "Bad request." }, 400); }
  const store = b.store === true;
  if (store && !prof.is_owner) return json({ error: "Owner only." }, 403);
  let u: URL;
  try { u = new URL(String(b.url ?? "")); } catch { return json({ error: "That is not a link." }, 400); }
  const start = u.toString();
  if (start.length > 600 || !allowed(u)) return json({ title: null, image: null, skipped: true });

  let html = "";
  try {
    for (let hop = 0; hop < 4; hop++) {          // follow redirects by hand so every hop stays on an allowed site
      const r = await fetch(u, {
        redirect: "manual", signal: AbortSignal.timeout(8000),
        headers: { "User-Agent": "Mozilla/5.0 (compatible; rc-parts-library link preview)", "Accept": "text/html" },
      });
      if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
        u = new URL(r.headers.get("location")!, u);
        if (!allowed(u)) return json({ title: null, image: null, skipped: true });
        continue;
      }
      if (!r.ok) return json({ title: null, image: null, status: r.status });
      html = (await r.text()).slice(0, 400000);
      break;
    }
  } catch { return json({ title: null, image: null, status: 0 }); }

  const title = (meta(html, ["og:title", "twitter:title"]) ?? html.match(/<title[^>]*>([^<]{1,300})<\/title>/i)?.[1]?.trim() ?? null)?.slice(0, 300) ?? null;
  let image = meta(html, ["og:image", "og:image:secure_url", "twitter:image"]);
  try { image = image ? new URL(image, u).toString() : null; } catch { image = null; }
  if (image && (!image.startsWith("https://") || image.length > 600)) image = null;
  if (store) await admin.from("part_thumbs").upsert({ url: start, image, title, fetched_at: new Date().toISOString() });
  return json({ title, image });
});
