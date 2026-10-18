// Deno / Supabase Edge Function: family-accounts
// Pupil and parent sign-ins: the class teacher or the office creates them and prints slips;
// passwords are reset by the class teacher, the office, or (for a pupil) their own parent.
// The caller is identified from their own token; the service role is used only after the
// rules in logic.ts have checked the caller.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { handleFamilyAction, HttpError, type FamilyStore, type Guardian, type Pupil } from "./logic.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const env = (name: string) => Deno.env.get(name) ?? "";
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

function toGuardian(link: any): Guardian | null {
  const g = one(link?.guardian);
  if (!g) return null;
  return { personId: g.id, firstName: g.first_name ?? "", lastName: g.last_name ?? "", phone: g.phone ?? null, email: g.email ?? null,
    authUserId: g.auth_user_id ?? null, relationship: link.relationship ?? null };
}
function toPupil(st: any): Pupil {
  const person = one(st.person) as any;
  return {
    studentId: st.id, personId: person?.id, firstName: person?.first_name ?? "", lastName: person?.last_name ?? "",
    admissionNumber: st.admission_number ?? "", authUserId: person?.auth_user_id ?? null,
    guardians: ((st.student_guardians ?? []) as any[]).map(toGuardian).filter((g): g is Guardian => g !== null),
  };
}
const PUPIL_SELECT = "id, admission_number, person:people!students_person_id_fkey(id, first_name, last_name, auth_user_id), "
  + "student_guardians(relationship, guardian:people!student_guardians_guardian_person_id_fkey(id, first_name, last_name, phone, email, auth_user_id))";

function buildStore(): FamilyStore {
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
    async getCallerEmployeeId(userId, schoolId) {
      const { data, error } = await admin.from("employees").select("id, people!inner(auth_user_id)")
        .eq("school_id", schoolId).eq("people.auth_user_id", userId).limit(1);
      if (error) fail("Could not load your staff record", error);
      return (data?.[0]?.id as string | undefined) ?? null;
    },
    async isClassTeacher(employeeId, classId) {
      const today = new Date().toISOString().slice(0, 10);
      const { data, error } = await admin.from("class_teachers").select("id").eq("class_id", classId).eq("teacher_id", employeeId)
        .lte("effective_from", today).or(`effective_to.is.null,effective_to.gte.${today}`).limit(1);
      if (error) fail("Could not check the class teacher", error);
      return Boolean(data?.length);
    },
    async getClass(classId) {
      const { data, error } = await admin.from("classes").select("id, school_id, name, stage_level").eq("id", classId).maybeSingle();
      if (error) fail("Could not load the class", error);
      return data ? { id: data.id, schoolId: data.school_id, name: data.name, stageLevel: data.stage_level } : null;
    },
    async listClassPupils(classId) {
      const { data, error } = await admin.from("student_enrolments").select(`student_id, students!inner(${PUPIL_SELECT})`)
        .eq("class_id", classId).eq("status", "active");
      if (error) fail("Could not load the class list", error);
      return ((data ?? []) as any[]).map((r) => toPupil(one(r.students)))
        .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
    },
    async getPupil(studentId) {
      const { data, error } = await admin.from("students").select(`${PUPIL_SELECT}, student_enrolments(class_id, school_id, status)`)
        .eq("id", studentId).maybeSingle();
      if (error) fail("Could not load the pupil", error);
      if (!data) return null;
      const enrolment = ((data as any).student_enrolments ?? []).find((e: any) => e.status === "active");
      if (!enrolment) return null;
      return { ...toPupil(data), classId: enrolment.class_id, schoolId: enrolment.school_id };
    },
    async getGuardian(personId) {
      const { data, error } = await admin.from("people")
        .select("id, first_name, last_name, phone, email, auth_user_id, student_guardians!student_guardians_guardian_person_id_fkey(relationship, students(student_enrolments(class_id, school_id, status)))")
        .eq("id", personId).maybeSingle();
      if (error) fail("Could not load the parent", error);
      if (!data) return null;
      const enrolments = ((data as any).student_guardians ?? []).flatMap((l: any) => (one(l.students) as any)?.student_enrolments ?? [])
        .filter((e: any) => e.status === "active");
      if (!enrolments.length) return null;
      return { personId: data.id, firstName: data.first_name ?? "", lastName: data.last_name ?? "", phone: data.phone ?? null, email: data.email ?? null,
        authUserId: data.auth_user_id ?? null, relationship: null, schoolId: enrolments[0].school_id, classIds: [...new Set(enrolments.map((e: any) => e.class_id))] as string[] };
    },
    async isGuardianOf(userId, studentId) {
      const { data, error } = await admin.from("student_guardians").select("id, people!inner(auth_user_id)")
        .eq("student_id", studentId).eq("people.auth_user_id", userId).limit(1);
      if (error) fail("Could not check the family link", error);
      return Boolean(data?.length);
    },
    async getLoginEmails(userIds) {
      const out: Record<string, string> = {};
      for (const id of [...new Set(userIds)]) {
        const { data } = await admin.auth.admin.getUserById(id);
        if (data?.user?.email) out[id] = data.user.email;
      }
      return out;
    },
    async createAccount({ email, password, fullName, appMetadata }) {
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName }, app_metadata: appMetadata });
      if (error || !data?.user) {
        if ((error as any)?.code === "email_exists" || /already (been )?registered|already exists/i.test(error?.message ?? "")) {
          throw new HttpError(409, "USERNAME_TAKEN", "Another account already uses this username (admission number, phone or email).");
        }
        fail("Could not create the sign-in", error);
      }
      return data!.user!.id;
    },
    async setPassword(userId, password, appMetadata) {
      const { error } = await admin.auth.admin.updateUserById(userId, { password, app_metadata: appMetadata });
      if (error) fail("Could not set the password", error);
    },
    async undoCreatedAccount(userId) {
      await admin.auth.admin.deleteUser(userId);
    },
    async attach({ personId, userId, role, schoolId, email, doneBy }) {
      const { error } = await admin.rpc("attach_family_sign_in", {
        p_person_id: personId, p_auth_user_id: userId, p_role_id: role, p_school_id: schoolId, p_email: email, p_done_by: doneBy,
      });
      if (error) throw new HttpError(error.code === "23505" ? 409 : error.code === "22023" ? 400 : 500, "ATTACH_FAILED", error.message);
    },
    async logReset({ schoolId, personId, role, userId, doneBy }) {
      const { error } = await admin.from("family_sign_in_events").insert({
        school_id: schoolId, person_id: personId, role_id: role, auth_user_id: userId, action: "password_reset", done_by: doneBy,
      });
      if (error) fail("Could not record the reset", error);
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
    return json(await handleFamilyAction(buildStore(), user.id, String(body?.action ?? ""), body?.payload ?? {}));
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.code, message: e.message }, e.status);
    console.error("family-accounts failed", e);
    return json({ error: "SERVER_ERROR", message: "Something went wrong. Please try again." }, 500);
  }
});
