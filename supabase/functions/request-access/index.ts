// Creates an account that waits for the owner's approval. No email is sent, so it works without an email provider.
// The new account can sign in, but the database rules let it do nothing until the owner approves it.
import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "Bad request." }, 400); }
  const email = String(b.email ?? "").trim().toLowerCase();
  const password = String(b.password ?? "");
  const name = String(b.name ?? "").trim().slice(0, 60);
  const note = String(b.note ?? "").trim().slice(0, 300);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return json({ error: "Enter a valid email address." }, 400);
  if (password.length < 8 || password.length > 72) return json({ error: "Use a password of 8 to 72 characters." }, 400);
  if (!name) return json({ error: "Enter your name." }, 400);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Keep strangers from piling up accounts: stop when 30 requests are already waiting.
  const { count, error: cErr } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("status", "pending");
  if (cErr) return json({ error: "The server is not ready yet. Try again later." }, 500);
  if ((count ?? 0) >= 30) return json({ error: "Too many requests are waiting right now. Try again later." }, 429);

  const { error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { display_name: name, note },
  });
  if (error) {
    const dup = /already|registered|exists/i.test(error.message);
    return json({ error: dup ? "That email already has an account. Sign in instead." : "Could not create the account. Try again later." }, dup ? 409 : 400);
  }
  return json({ ok: true });
});
