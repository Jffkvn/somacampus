/**
 * The installable app's moving parts: the service worker (opens without signal, tells us
 * when a new version is ready) and the browser's install offer on Android.
 * Components read this through the hooks in usePhoneApp.ts.
 */

/** Chrome's install offer (not in the standard DOM types). */
export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let waitingWorker: ServiceWorker | null = null;
let installPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const isUpdateReady = (): boolean => waitingWorker !== null;
export const canPromptInstall = (): boolean => installPrompt !== null;

/** Called once from main.tsx. In development (npm run dev) there is no service worker. */
export function startPhoneApp(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event as InstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    emit();
  });
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then(watchForUpdates)
      .catch((error) => console.warn('SomaCampus: opening without signal is not available in this browser.', error));
  });
}

function watchForUpdates(registration: ServiceWorkerRegistration): void {
  const markReady = (worker: ServiceWorker | null) => {
    // With no controller this is the first install, not an update: nothing to announce.
    if (!worker || !navigator.serviceWorker.controller) return;
    waitingWorker = worker;
    emit();
  };
  if (registration.waiting) markReady(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed') markReady(worker);
    });
  });
  // Look for a new version whenever the app comes back to the front.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration.update().catch(() => undefined);
  });
}

/** "Refresh": switch to the new version, then reload once it has taken over. */
export function applyUpdate(): void {
  const worker = waitingWorker;
  if (!worker) {
    window.location.reload();
    return;
  }
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  });
  worker.postMessage('SKIP_WAITING');
}

/** Shows Android's own install box. Returns what the person chose. */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const offer = installPrompt;
  if (!offer) return 'unavailable';
  installPrompt = null;
  emit();
  await offer.prompt();
  const choice = await offer.userChoice;
  return choice.outcome;
}
