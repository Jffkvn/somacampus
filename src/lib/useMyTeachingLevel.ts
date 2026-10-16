import { useEffect, useState } from 'react';
import { useAuth } from './authContext';
import { resolveMyTeachingLevel } from '../modules/auth/identity';
import type { TeachingLevel } from '../config/navigation';

/**
 * The signed-in teacher's level, for menu display only.
 * 'loading' until it is known; a teacher without a recorded level is primary.
 */
export function useMyTeachingLevel(): TeachingLevel | 'loading' {
  const { schoolId, role, user } = useAuth();
  const [level, setLevel] = useState<TeachingLevel | 'loading'>('loading');

  useEffect(() => {
    let cancelled = false;
    setLevel('loading');
    if (role !== 'teacher' || !schoolId || !user?.id) return;
    resolveMyTeachingLevel(schoolId)
      .then((value) => { if (!cancelled) setLevel(value ?? 'primary'); })
      .catch((err) => {
        console.error('Teaching level could not be loaded', err);
        if (!cancelled) setLevel('primary');
      });
    return () => { cancelled = true; };
  }, [schoolId, role, user?.id]);

  return level;
}
