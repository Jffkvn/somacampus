import { useEffect } from 'react';
import { useAuth } from '@/lib/authContext';
import { finishOpening } from './opening';

/** Lets the owl opening screen fade once we know whether someone is signed in. */
export const OpeningScreen: React.FC = () => {
  const { isLoading } = useAuth();
  useEffect(() => {
    if (!isLoading) finishOpening();
  }, [isLoading]);
  return null;
};
