import { useEffect, useState, useRef } from 'react';
import { supabase } from './supabase';
import { useAuth } from './authContext';
import { readBranding, type SchoolBranding } from './schoolTheme';

export type SchoolIdentityStatus = 'loading' | 'verified' | 'unavailable';

/** Per-school switches set by the principal or admin (School Setup). Off unless set. */
export interface SchoolFeatures {
  teachesOnline: boolean;
  homeworkUploads: boolean;
}
export const NO_SCHOOL_FEATURES: SchoolFeatures = { teachesOnline: false, homeworkUploads: false };

export interface SchoolIdentity {
  schoolId: string | null;
  name: string | null;
  code: string | null;
  features: SchoolFeatures;
  /** The school's own logo and colours, when set; the app then shows the school, not SomaCampus. */
  logoUrl: string | null;
  branding: SchoolBranding | null;
  status: SchoolIdentityStatus;
  error: string | null;
}

/**
 * Institutional school identity hook.
 *
 * Resolves verified school identity from PostgreSQL catalog.
 * Guarantees:
 * 1. Immediate invalidation/clearing on school context changes.
 * 2. Request sequence tracking to drop stale asynchronous responses.
 * 3. Explicit handling of Supabase errors, distinguishing loading,
 *    unavailable, and verified states.
 * 4. Zero in-memory test cheats or pilot authority bypasses.
 */
export function useSchoolIdentity(explicitSchoolId?: string | null): SchoolIdentity {
  const { schoolId: authSchoolId } = useAuth();
  const targetSchoolId = explicitSchoolId !== undefined ? explicitSchoolId : authSchoolId;

  const [state, setState] = useState<SchoolIdentity>({
    schoolId: targetSchoolId ?? null,
    name: null,
    code: null,
    features: NO_SCHOOL_FEATURES,
        logoUrl: null,
        branding: null,
    status: targetSchoolId ? 'loading' : 'unavailable',
    error: targetSchoolId ? null : 'No school identity available',
  });

  const requestIdRef = useRef(0);

  useEffect(() => {
    const currentRequestId = ++requestIdRef.current;

    if (!targetSchoolId) {
      setState({
        schoolId: null,
        name: null,
        code: null,
        features: NO_SCHOOL_FEATURES,
        logoUrl: null,
        branding: null,
        status: 'unavailable',
        error: 'No school identity available',
      });
      return;
    }

    // Immediately invalidate prior school identity while new identity loads
    setState({
      schoolId: targetSchoolId,
      name: null,
      code: null,
      features: NO_SCHOOL_FEATURES,
        logoUrl: null,
        branding: null,
      status: 'loading',
      error: null,
    });

    let isCancelled = false;

    async function fetchSchool() {
      try {
        const { data, error } = await supabase
          .from('schools')
          .select('id, name, code, settings, logo_url')
          .eq('id', targetSchoolId)
          .maybeSingle();

        if (isCancelled || currentRequestId !== requestIdRef.current) {
          return; // Drop stale response
        }

        if (error) {
          setState({
            schoolId: targetSchoolId,
            name: null,
            code: null,
            features: NO_SCHOOL_FEATURES,
        logoUrl: null,
        branding: null,
            status: 'unavailable',
            error: error.message,
          });
          return;
        }

        if (!data || !data.name) {
          setState({
            schoolId: targetSchoolId,
            name: null,
            code: null,
            features: NO_SCHOOL_FEATURES,
        logoUrl: null,
        branding: null,
            status: 'unavailable',
            error: 'School record not found',
          });
          return;
        }

        setState({
          schoolId: data.id,
          name: data.name,
          code: data.code || null,
          features: {
            teachesOnline: (data as any).settings?.teachesOnline === true,
            homeworkUploads: (data as any).settings?.homeworkUploads === true,
          },
          logoUrl: (data as any).logo_url || null,
          branding: readBranding((data as any).settings),
          status: 'verified',
          error: null,
        });
      } catch (err: any) {
        if (isCancelled || currentRequestId !== requestIdRef.current) return;
        setState({
          schoolId: targetSchoolId,
          name: null,
          code: null,
          features: NO_SCHOOL_FEATURES,
        logoUrl: null,
        branding: null,
          status: 'unavailable',
          error: err?.message || 'Failed to resolve school identity',
        });
      }
    }

    fetchSchool();

    return () => {
      isCancelled = true;
    };
  }, [targetSchoolId]);

  return state;
}
