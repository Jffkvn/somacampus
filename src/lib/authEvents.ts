/** Fired as soon as a signed-in person is known (before their role is checked): detail { userId, email }. */
export const SIGNED_IN_EVENT = 'somacampus:signed-in';

/** Fired once the server role/school is known: detail { userId, role, schoolId }. */
export const ROLE_KNOWN_EVENT = 'somacampus:role-known';

/** Invalidate account-bound preloads immediately on sign-out/account change. */
export const AUTH_CLEARED_EVENT = 'somacampus:auth-cleared';
