// Rules for phone pop-ups, kept separate from the server plumbing so they can be tested.
// Pop-ups are short and never carry marks, fees, notes or other private details: the person
// opens SomaCampus to see those, signed in.

export interface PopupText {
  title: string;
  body: string;
  /** Where tapping the pop-up opens the app. */
  url: string;
}

type Payload = Record<string, unknown> | null | undefined;

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const quoted = (v: unknown) => (text(v) ? `“${text(v)}”` : "A quiz");

/** "Friday" for a due date this week or next, otherwise "Fri 30 Oct". */
export function dueDay(iso: string, today: Date = new Date()): string {
  const due = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(due.getTime())) return "";
  const days = Math.round((due.getTime() - new Date(today.toDateString()).getTime()) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days > 1 && days < 7) return due.toLocaleDateString("en-GB", { weekday: "long" });
  return due.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/** The words on the phone for one notice. A child's first name comes first when there is one. */
export function popupText(eventType: string, payload: Payload, today: Date = new Date()): PopupText {
  const child = text(payload?.childName);
  const who = child ? `${child}: ` : "";
  const due = text(payload?.dueDate) ? dueDay(text(payload?.dueDate), today) : "";
  switch (eventType) {
    case "quiz_set":
      return { title: `${who}new quiz`, body: `${quoted(payload?.quizTitle)}${due ? `, hand in ${due === "today" || due === "tomorrow" ? due : `by ${due}`}` : ""}.`, url: "/" };
    case "quiz_due":
      return { title: `${who}quiz due ${due || "soon"}`, body: `${quoted(payload?.quizTitle)} is not finished yet.`, url: "/" };
    case "quiz_marked":
      return { title: `${who}quiz marked`, body: `${quoted(payload?.quizTitle)}. Open SomaCampus to see it.`, url: "/" };
    case "assignment_posted":
    case "assignment_due":
      return { title: `${who}homework`, body: "Open SomaCampus to see it.", url: "/" };
    case "attendance_absent":
    case "attendance_late":
      return { title: `${who}attendance`, body: "Open SomaCampus to see today’s register.", url: "/" };
    case "announcement_published":
      return { title: "New notice from school", body: "Open SomaCampus to read it.", url: "/communication/announcements" };
    case "message_received":
      return { title: "New message", body: "Open SomaCampus to read it.", url: "/communication/messages" };
    case "fee_assessed":
    case "fee_payment_received":
    case "fee_overdue":
      return { title: `${who}fees`, body: "There is an update. Open SomaCampus to see it.", url: "/" };
    default:
      return { title: "SomaCampus", body: "You have a new notice.", url: "/" };
  }
}

/** What a push service's answer means for one phone. */
export type SendOutcome = "sent" | "gone" | "try_later" | "failed";

export function outcomeOf(statusCode: number | null | undefined): SendOutcome {
  if (statusCode == null) return "try_later"; // no answer: network problem
  if (statusCode >= 200 && statusCode < 300) return "sent";
  if (statusCode === 404 || statusCode === 410) return "gone"; // the phone turned pop-ups off or the app was removed
  if (statusCode === 429 || statusCode >= 500) return "try_later";
  return "failed";
}

/** A notice's result across all of a person's phones. */
export function deliveryStatus(outcomes: SendOutcome[], waitingSinceMs: number): "sent" | "skipped" | "pending" | "failed" {
  if (outcomes.includes("sent")) return "sent";
  if (outcomes.length === 0 || outcomes.every((o) => o === "gone")) return "skipped";
  // Keep trying for an hour when the push service is busy or the network failed, then stop.
  if (outcomes.includes("try_later") && waitingSinceMs < 60 * 60 * 1000) return "pending";
  return "failed";
}
