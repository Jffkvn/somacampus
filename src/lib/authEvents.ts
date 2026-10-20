/** Fired as soon as a signed-in person is known (before their role is checked): detail { userId, email }. */
export const SIGNED_IN_EVENT = 'somacampus:signed-in';

/** Fired once a signed-in person's role is known: detail { userId, role }. */
export const ROLE_KNOWN_EVENT = 'somacampus:role-known';
