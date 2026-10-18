/**
 * What people type to sign in: staff and some parents use an email; parents may use their phone
 * number; pupils use their admission number. Phone and admission-number sign-ins are stored as
 * internal addresses that never receive mail (the `.invalid` domain; nothing is sent).
 * Must match supabase/functions/family-accounts/logic.ts.
 */
export const PUPIL_EMAIL_DOMAIN = 'pupils.somacampus.invalid';
export const PARENT_EMAIL_DOMAIN = 'parents.somacampus.invalid';

/** Ugandan numbers become 256 and nine digits; other countries keep their own code. */
export function normalisePhone(raw: string): string | null {
  const d = raw.replace(/\D/g, '');
  if (d.length < 9) return null;
  if (d.length === 9) return `256${d}`;
  if (d.length === 10 && d.startsWith('0')) return `256${d.slice(1)}`;
  return d;
}

export function toSignInEmail(input: string): string {
  const value = input.trim();
  if (value.includes('@')) return value.toLowerCase();
  // Nine or more digits (spaces, dashes and a leading + allowed): a parent's phone number.
  if (/^\+?[\d\s-]+$/.test(value)) {
    const phone = normalisePhone(value);
    if (phone) return `${phone}@${PARENT_EMAIL_DOMAIN}`;
  }
  const slug = value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `${slug}@${PUPIL_EMAIL_DOMAIN}`;
}

/** What to show as someone's username: the admission number or phone, never the internal address. */
export function displayUsername(email: string | null | undefined): string {
  if (!email) return '';
  const [local, domain] = email.split('@');
  if (domain === PUPIL_EMAIL_DOMAIN) return local.toUpperCase();
  if (domain === PARENT_EMAIL_DOMAIN) return local.startsWith('256') && local.length === 12 ? `0${local.slice(3)}` : `+${local}`;
  return email;
}
