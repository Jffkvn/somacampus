import { isInstalledApp } from './platform';

/** How long the owl shows at least, counted from when the app was opened. */
export const OPENING_MIN_MS_INSTALLED = 2000;
/** Never keep anyone waiting longer than this, even if sign-in has not answered. */
export const OPENING_MAX_MS = 8000;

/** When the opening screen should start fading: in the installed app, not before 2 seconds. */
export function openingDelay(elapsedMs: number, installed: boolean): number {
  return installed ? Math.max(0, OPENING_MIN_MS_INSTALLED - elapsedMs) : 0;
}

/**
 * Fades out the owl opening screen (written into index.html so it shows before the app loads).
 * Called once sign-in has been checked. Safe to call more than once.
 */
export function finishOpening(doc: Document = document, win: Window = window): void {
  const el = doc.getElementById('opening');
  if (!el || el.dataset.closing === '1') return;
  el.dataset.closing = '1';
  const wait = openingDelay(win.performance.now(), isInstalledApp(win));
  win.setTimeout(() => {
    el.classList.add('done');
    win.setTimeout(() => el.remove(), 500);
  }, wait);
}
