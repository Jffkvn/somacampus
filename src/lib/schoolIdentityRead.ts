import { supabase } from './supabase';
import { AUTH_CLEARED_EVENT } from './authEvents';

const requests = new Map<string, { at: number; promise: Promise<any> }>();
export function clearSchoolIdentityReads(): void { requests.clear(); }
if (typeof window !== 'undefined') window.addEventListener(AUTH_CLEARED_EVENT, clearSchoolIdentityReads);

/** Shared display read; the database still checks the caller's JWT and RLS. */
export function readSchoolIdentity(schoolId: string, userId?: string): Promise<any> {
  const key = userId ? `${userId}:${schoolId}` : null;
  const hit = key ? requests.get(key) : null;
  if (hit && Date.now() - hit.at < 15_000) return hit.promise;
  const promise = Promise.resolve().then(() => supabase.from('schools')
    .select('id, name, code, settings, logo_url').eq('id', schoolId).maybeSingle());
  if (key) {
    requests.set(key, { at: Date.now(), promise });
    // Failed reads are never a cached school or a cached empty result.
    void promise.then(result => {
      if ((result.error || !result.data?.name) && requests.get(key)?.promise === promise) requests.delete(key);
    }).catch(() => { if (requests.get(key)?.promise === promise) requests.delete(key); });
  }
  return promise;
}
