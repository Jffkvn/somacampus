// Deno / Supabase Edge Function: staff-accounts
// The school's admin or principal creates staff sign-ins with a temporary password, resets
// forgotten passwords and turns sign-ins off and on. Staff change their own password here too.
// The caller is identified from their own token; the service role is used only after the
// rules in logic.ts have checked the caller's school role.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { handleStaffAccountAction, HttpError, type EmployeeRow, type StaffAccountStore } from "./logic.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

const env = (name: string) => Deno.env.get(name) ?? "";
// About 100 years: Supabase's way of turning a login off without deleting it.
const TURNED_OFF_FOR = "876000h";

function employeeRow(row: any): EmployeeRow | null {
  if (!row) return null;
  const person = Array.isArray(row.people) ? row.people[0] : row.people;
  return {
    id: row.id,
    schoolId: row.school_id,
    fullName: [person?.first_name, person?.last_name].filter(Boolean).join(" ") || "Staff member",
    email: person?.email ?? null,
    authUserId: person?.auth_user_id ?? null,
  };
}

function buildStore(): StaffAccountStore {
  const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const fail = (what: string, e: { message?: string } | null): never => {
    throw new HttpError(500, "SERVER_ERROR", `${what}: ${e?.message ?? "unknown error"}`);
  };
  return {
    async getCallerRoles(userId) {
      const { data, error } = await admin.from("user_roles").select("school_id, role_id").eq("user_id", userId);
      if (error) fail("Could not check your role", error);
      return data ?? [];
    },
    async getEmployee(employeeId) {
      const { data, error } = await admin.from("employees")
        .select("id, school_id, people!inner(first_name, last_name, email, auth_user_id)").eq("id", employeeId).maybeSingle();
      if (error) fail("Could not load the staff member", error);
      return employeeRow(data);
    },
    async getEmployeeBySignIn(userId) {
      const { data, error } = await admin.from("employees")
        .select("id, school_id, people!inner(first_name, last_name, email, auth_user_id)").eq("people.auth_user_id", userId).limit(1);
      if (error) fail("Could not load your staff record", error);
      return employeeRow(data?.[0]);
    },
    async getAccount(userId) {
      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error || !data?.user) return null;
      const u = data.user as any;
      return {
        email: u.email ?? null,
        turnedOff: Boolean(u.banned_until && new Date(u.banned_until) > new Date()),
        mustChangePassword: u.app_metadata?.must_change_password === true,
        lastSignInAt: u.last_sign_in_at ?? null,
      };
    },
    async getSchoolRoles(userId, schoolId) {
      const { data, error } = await admin.from("user_roles").select("role_id").eq("user_id", userId).eq("school_id", schoolId);
      if (error) fail("Could not load the sign-in role", error);
      return (data ?? []).map((r: any) => r.role_id);
    },
    async createAccount({ email, password, fullName }) {
      const { data, error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true,
        user_metadata: { full_name: fullName },
        app_metadata: { must_change_password: true },
      });
      if (error || !data?.user) {
        const msg = error?.message ?? "";
        if ((error as any)?.code === "email_exists" || /already (been )?registered|already exists/i.test(msg)) {
          throw new HttpError(409, "EMAIL_TAKEN", "Another account already uses this email. Use a different email for this staff member.");
        }
        fail("Could not create the sign-in", error);
      }
      return data!.user!.id;
    },
    async setPassword(userId, password, mustChange) {
      // Choosing their own password also clears "given by the school" (parents' first password).
      const { error } = await admin.auth.admin.updateUserById(userId, { password,
        app_metadata: mustChange ? { must_change_password: true } : { must_change_password: false, given_password: false } });
      if (error) {
        if (/password/i.test(error.message)) throw new HttpError(400, "WEAK_PASSWORD", error.message);
        fail("Could not set the password", error);
      }
    },
    async setTurnedOff(userId, off) {
      const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: off ? TURNED_OFF_FOR : "none" } as any);
      if (error) fail(off ? "Could not turn the sign-in off" : "Could not turn the sign-in on", error);
    },
    async undoCreatedAccount(userId) {
      await admin.auth.admin.deleteUser(userId);
    },
    async attach({ employeeId, userId, role, email, doneBy }) {
      const { error } = await admin.rpc("attach_staff_sign_in", {
        p_employee_id: employeeId, p_auth_user_id: userId, p_role_id: role, p_email: email, p_done_by: doneBy,
      });
      if (error) {
        const status = error.code === "23505" ? 409 : error.code === "22023" ? 400 : 500;
        throw new HttpError(status, "ATTACH_FAILED", error.message);
      }
    },
    async logEvent({ schoolId, employeeId, userId, action, role, doneBy }) {
      const { error } = await admin.from("staff_sign_in_events").insert({
        school_id: schoolId, employee_id: employeeId, auth_user_id: userId, action, role_id: role ?? null, done_by: doneBy,
      });
      if (error) fail("Could not record the change", error);
    },
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "UNAUTHORIZED", message: "Please sign in again." }, 401);
    const userClient = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false },
    });
    const { data: { user }, error } = await userClient.auth.getUser();
    if (error || !user) return json({ error: "UNAUTHORIZED", message: "Please sign in again." }, 401);

    const body = await req.json().catch(() => ({}));
    const result = await handleStaffAccountAction(buildStore(), user.id, String(body?.action ?? ""), body?.payload ?? {});
    return json(result);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.code, message: e.message }, e.status);
    console.error("staff-accounts failed", e);
    return json({ error: "SERVER_ERROR", message: "Something went wrong. Please try again." }, 500);
  }
});
