// Deno / Supabase Edge Function: send-push
// Sends phone pop-ups (web push) for notices waiting in notification_deliveries (channel 'push').
// - GET: the public key phones need to turn pop-ups on (public information).
// - POST: called by the database (public.request_push_send, and every 5 minutes as a safety net)
//   with the shared key from the vault. Sends what is waiting, marks each notice sent / skipped /
//   failed, and marks phones that can no longer be reached as inactive (never deleted).
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, PUSH_SEND_KEY (plus the built-in
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY).

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { deliveryStatus, outcomeOf, popupText, type SendOutcome } from "./logic.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const env = (name: string) => Deno.env.get(name) ?? "";
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

/** Constant-time comparison for the shared key. */
function sameKey(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

interface Waiting {
  id: string;
  recipient_person_id: string;
  created_at: string;
  event: { id: string; event_type: string; payload: Record<string, unknown> | null } | null;
}

async function sendWaiting(): Promise<{ notices: number; sent: number }> {
  const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  webpush.setVapidDetails(env("VAPID_SUBJECT"), env("VAPID_PUBLIC_KEY"), env("VAPID_PRIVATE_KEY"));

  const { data: waiting, error } = await admin
    .from("notification_deliveries")
    .select("id, recipient_person_id, created_at, event:notification_events(id, event_type, payload)")
    .eq("channel", "push")
    .eq("status", "pending")
    .order("created_at")
    .limit(200);
  if (error) throw new Error(`waiting notices: ${error.message}`);
  const rows = (waiting ?? []) as unknown as Waiting[];
  if (rows.length === 0) return { notices: 0, sent: 0 };

  const people = [...new Set(rows.map((r) => r.recipient_person_id))];
  const { data: subs, error: subError } = await admin
    .from("push_subscriptions")
    .select("id, person_id, endpoint, p256dh, auth_secret")
    .in("person_id", people)
    .eq("is_active", true);
  if (subError) throw new Error(`phones: ${subError.message}`);

  let sent = 0;
  for (const row of rows) {
    const event = one(row.event);
    const phones = (subs ?? []).filter((s) => s.person_id === row.recipient_person_id);
    const words = popupText(event?.event_type ?? "", event?.payload ?? null);
    const payload = JSON.stringify({ ...words, tag: event?.id ?? row.id });
    const outcomes: SendOutcome[] = [];
    let lastProblem = "";
    for (const phone of phones) {
      let outcome: SendOutcome;
      try {
        const res = await webpush.sendNotification(
          { endpoint: phone.endpoint, keys: { p256dh: phone.p256dh, auth: phone.auth_secret } },
          payload,
          { TTL: 60 * 60 * 24, urgency: "normal", topic: (event?.id ?? row.id).replace(/-/g, "").slice(0, 32) },
        );
        outcome = outcomeOf(res.statusCode);
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        outcome = outcomeOf(status ?? null);
        lastProblem = `push service ${status ?? "no answer"}`;
      }
      outcomes.push(outcome);
      if (outcome === "gone") {
        await admin.from("push_subscriptions").update({ is_active: false, disabled_at: new Date().toISOString(), disabled_reason: "unreachable", updated_at: new Date().toISOString() }).eq("id", phone.id);
      } else if (outcome === "sent") {
        await admin.from("push_subscriptions").update({ last_sent_at: new Date().toISOString() }).eq("id", phone.id);
      }
    }
    const status = deliveryStatus(outcomes, Date.now() - new Date(row.created_at).getTime());
    if (status === "sent") sent++;
    if (status !== "pending") {
      await admin
        .from("notification_deliveries")
        .update({
          status,
          sent_at: status === "sent" ? new Date().toISOString() : null,
          failure_reason: status === "failed" ? lastProblem || "not delivered" : status === "skipped" ? "no phone with pop-ups on" : null,
        })
        .eq("id", row.id);
    }
  }
  return { notices: rows.length, sent };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method === "GET") {
    const publicKey = env("VAPID_PUBLIC_KEY");
    return publicKey ? json({ publicKey }) : json({ error: "Phone pop-ups are not set up for this school yet." }, 503);
  }
  if (req.method !== "POST") return json({ error: "Not allowed" }, 405);
  if (!sameKey(req.headers.get("x-push-key") ?? "", env("PUSH_SEND_KEY"))) return json({ error: "Not allowed" }, 401);
  try {
    return json(await sendWaiting());
  } catch (e) {
    console.error("send-push failed", e);
    return json({ error: "Pop-ups could not be sent this time; they will be tried again." }, 500);
  }
});
