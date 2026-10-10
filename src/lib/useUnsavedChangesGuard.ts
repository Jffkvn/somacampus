import { useCallback, useEffect, useRef } from 'react';
import { useBeforeUnload, useBlocker, type BlockerFunction } from 'react-router-dom';

/** Block router transitions before the page unmounts; Cancel leaves history intact. */
export function useUnsavedChangesGuard(enabled: boolean, message: string) {
  const dirty = useRef(enabled);
  dirty.current = enabled;
  const blocker = useBlocker(useCallback<BlockerFunction>(({ currentLocation, nextLocation }) =>
    dirty.current && (currentLocation.pathname !== nextLocation.pathname ||
      currentLocation.search !== nextLocation.search || currentLocation.hash !== nextLocation.hash), []));

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (window.confirm(message)) blocker.proceed();
    else blocker.reset();
  }, [blocker, message]);

  useBeforeUnload(useCallback((event) => {
    if (!dirty.current) return;
    event.preventDefault();
    event.returnValue = '';
  }, []));

  // A confirmed server save may navigate before React commits the clean state.
  return useCallback(() => { dirty.current = false; }, []);
}
