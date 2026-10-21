import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { AUTH_CLEARED_EVENT, ROLE_KNOWN_EVENT, SIGNED_IN_EVENT } from './authEvents';
import { clearStaffIdentity, loadMyStaffRecords } from '../modules/auth/staffIdentity';
import { UserRole, getRoleLandingRoute } from '../config/permissions';

interface AuthUserContextType {
  user: User | null;
  session: Session | null;
  role: UserRole;
  fullName: string;
  schoolId: string | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null; landingRoute?: string }>;
  signOut: () => Promise<void>;
  switchDevRole: (newRole: UserRole) => void;
}

const AuthContext = createContext<AuthUserContextType | undefined>(undefined);

/** Least-privilege pre-session role. Never principal/admin until the server says so. */
const FALLBACK_ROLE: UserRole = 'teacher';

const DEV_ROLE_KEY = 'somacampus_dev_role';

function readDevRoleOverride(): UserRole | null {
  if (!import.meta.env.DEV || typeof window === 'undefined') return null;
  // localStorage can be absent in some SSR/test shells — never throw on read.
  try {
    const saved = window.localStorage?.getItem(DEV_ROLE_KEY);
    return saved ? (saved as UserRole) : null;
  } catch {
    return null;
  }
}

function clearDevRoleOverride(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.removeItem(DEV_ROLE_KEY);
  } catch {
    /* ignore quota / privacy-mode failures */
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole>(() => readDevRoleOverride() ?? FALLBACK_ROLE);
  const [fullName, setFullName] = useState<string>('');
  const [schoolId, setSchoolId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // The role lookup runs once per signed-in person, however many sign-in events fire
  // (start-up, sign-in and token refreshes used to repeat it).
  const identityRequest = useRef<{ userId: string; promise: Promise<UserRole> } | null>(null);
  const identityVersion = useRef(0);
  const clearIdentity = () => {
    ++identityVersion.current;
    identityRequest.current = null;
    clearStaffIdentity();
    window.dispatchEvent(new Event(AUTH_CLEARED_EVENT));
  };
  const resolveIdentity = (u: User): Promise<UserRole> => {
    if (identityRequest.current?.userId !== u.id) {
      clearIdentity();
      const version = identityVersion.current;
      // Let the app start loading the person's home page now, alongside the role lookup.
      window.dispatchEvent(new CustomEvent(SIGNED_IN_EVENT, { detail: { userId: u.id, email: u.email ?? '' } }));
      // Own employment and institutional role do not depend on one another.
      // This preload grants nothing; only the role RPC may choose a school/role.
      void loadMyStaffRecords(u.id).catch(() => undefined);
      const promise = applyServerIdentity(u, version);
      identityRequest.current = { userId: u.id, promise };
      promise.catch(() => {
        if (identityRequest.current?.promise === promise) identityRequest.current = null;
      });
    }
    return identityRequest.current.promise;
  };

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      // Await role resolution before clearing isLoading: consumers (role-aware
      // landing, route gates) must never see the fail-closed fallback role as
      // if it were the resolved one.
      if (session?.user) {
        await resolveIdentity(session.user);
      }
      setIsLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (!session?.user) {
        clearIdentity();
        setSchoolId(null);
        setRole(FALLBACK_ROLE);
        setIsLoading(false);
        return;
      }
      // Never wait for another Supabase call inside this handler: Supabase holds its sign-in
      // lock while the handler runs, so a call made here waits for that lock and stalls
      // sign-in and sign-out. Run it just after instead.
      const signedIn = session.user;
      const version = identityVersion.current;
      window.setTimeout(() => {
        if (version !== identityVersion.current && identityRequest.current?.userId !== signedIn.id) return;
        void resolveIdentity(signedIn).finally(() => setIsLoading(false));
      }, 0);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  /**
   * Institutional role comes from user_roles via SECURITY DEFINER RPC.
   * user_metadata.role is display-only and MUST NOT elevate UI gates.
   * On RPC failure or empty rows: fail closed to teacher, schoolId null.
   */
  const applyServerIdentity = async (u: User, version: number): Promise<UserRole> => {
    const meta = u.user_metadata || {};
    if (meta.full_name) {
      setFullName(String(meta.full_name));
    } else if (u.email) {
      setFullName(u.email.split('@')[0]);
    } else {
      setFullName('');
    }

    const { data, error } = await supabase.rpc('resolve_my_app_roles');
    if (version !== identityVersion.current) return FALLBACK_ROLE;
    if (error || !Array.isArray(data) || data.length === 0) {
      if (!readDevRoleOverride()) {
        setRole(FALLBACK_ROLE);
        setSchoolId(null);
      }
      return FALLBACK_ROLE;
    }

    const primary = data[0] as { school_id?: string; role_id?: string };
    const serverRole = (primary.role_id as UserRole) || FALLBACK_ROLE;
    const serverSchool = primary.school_id ?? null;

    const override = readDevRoleOverride();
    setRole(override ?? serverRole);
    setSchoolId(serverSchool);
    window.dispatchEvent(new CustomEvent(ROLE_KNOWN_EVENT, { detail: { userId: u.id, role: serverRole, schoolId: serverSchool } }));
    return override ?? serverRole;
  };

  const signIn = async (email: string, password: string) => {
    try {
      // Cross-audit P1: a DEV role override must never survive a real login
      // (only signOut cleared it — stale persona hijacked the next user).
      clearDevRoleOverride();
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        return { error };
      }
      if (data.user) {
        const resolved = await resolveIdentity(data.user);
        return { error: null, landingRoute: getRoleLandingRoute(resolved) };
      }
      return { error: null, landingRoute: getRoleLandingRoute(FALLBACK_ROLE) };
    } catch (err: unknown) {
      return { error: err instanceof Error ? err : new Error('Login failed') };
    }
  };

  /**
   * Signing out feels instant: the app forgets the person at once and returns to sign-in,
   * while Supabase finishes ending the session (it always removes it from this phone, even
   * without signal). Only this device is signed out; other devices stay signed in.
   */
  const signOut = async () => {
    clearDevRoleOverride();
    clearIdentity();
    setUser(null);
    setSession(null);
    setSchoolId(null);
    setFullName('');
    setRole(FALLBACK_ROLE);
    await supabase.auth.signOut({ scope: 'local' });
  };

  const switchDevRole = (newRole: UserRole) => {
    if (!import.meta.env.DEV) return;
    setRole(newRole);
    if (typeof window !== 'undefined') {
      localStorage.setItem(DEV_ROLE_KEY, newRole);
    }
    if (newRole === 'teacher') {
      setFullName('Sarah Namukasa');
    } else if (newRole === 'principal') {
      setFullName('Dr. Florence Namugga');
    } else if (newRole === 'bursar') {
      setFullName('Sarah Nabwire');
    } else if (newRole === 'admin') {
      setFullName('Peter Okello');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        role,
        fullName,
        schoolId,
        isLoading,
        signIn,
        signOut,
        switchDevRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
