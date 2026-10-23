import { useSyncExternalStore } from 'react';
import { canPromptInstall, isUpdateReady, subscribe } from './pwa';

function subscribeOnline(listener: () => void): () => void {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

/** False when the phone reports no connection. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

/** True when a new version has downloaded and is waiting for "Refresh". */
export function useUpdateReady(): boolean {
  return useSyncExternalStore(subscribe, isUpdateReady, () => false);
}

/** True when Android's browser can show its own install box. */
export function useCanPromptInstall(): boolean {
  return useSyncExternalStore(subscribe, canPromptInstall, () => false);
}
