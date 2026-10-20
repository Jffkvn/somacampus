import { useSyncExternalStore } from 'react';
import type { UserRole } from '@/config/permissions';

const PHONE_QUERY = '(max-width: 767px)';

/** Roles that get the phone screens so far (step 2: parents and pupils). */
export const PHONE_ROLES: UserRole[] = ['parent', 'student'];

function subscribe(listener: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  const media = window.matchMedia(PHONE_QUERY);
  media.addEventListener?.('change', listener);
  return () => media.removeEventListener?.('change', listener);
}

const isNarrow = () => typeof window.matchMedia === 'function' && window.matchMedia(PHONE_QUERY).matches;

/** True on a phone-sized screen. */
export function useNarrowScreen(): boolean {
  return useSyncExternalStore(subscribe, isNarrow, () => false);
}

/** True when this person should see the phone screens: a family role on a phone-sized screen. */
export function usePhoneLayout(role: UserRole): boolean {
  const narrow = useNarrowScreen();
  return narrow && PHONE_ROLES.includes(role);
}
