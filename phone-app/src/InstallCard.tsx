import React, { useState } from 'react';
import { Download, Share, SquarePlus, X } from 'lucide-react';
import { promptInstall } from './pwa';
import { isInstalledApp, isIOSDevice, isTouchDevice } from './platform';
import { useCanPromptInstall } from './usePhoneApp';

const DISMISS_KEY = 'somacampus.installCard.hidden';

function wasHidden(): boolean {
  try {
    return window.localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberHidden(): void {
  try {
    window.localStorage.setItem(DISMISS_KEY, '1');
  } catch {
    // Private browsing: the card simply shows again next time.
  }
}

/**
 * "Add SomaCampus to your home screen", on phones and tablets only, until it is installed
 * or the person says "Not now". Android gets the one-tap install; iPhone gets the steps.
 */
export const InstallCard: React.FC = () => {
  const canPrompt = useCanPromptInstall();
  const [hidden, setHidden] = useState(() => wasHidden());
  const [showSteps, setShowSteps] = useState(false);

  if (hidden || isInstalledApp()) return null;
  const ios = isIOSDevice(navigator.userAgent, navigator.maxTouchPoints ?? 0);
  if (!canPrompt && !isTouchDevice()) return null;

  const hide = () => {
    rememberHidden();
    setHidden(true);
  };

  const install = async () => {
    if (canPrompt) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') setHidden(true);
      return;
    }
    setShowSteps(true);
  };

  return (
    <section
      aria-label="Add SomaCampus to your home screen"
      className="relative rounded-2xl bg-surface-tint border border-line/60 p-4 print:hidden"
    >
      <button
        type="button"
        onClick={hide}
        aria-label="Not now"
        className="absolute right-2 top-2 p-2 rounded-xl text-text-muted hover:text-ink"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
      <div className="flex items-start gap-3 pr-8">
        <img src="/icon_192.png" alt="" className="w-11 h-11 rounded-xl shrink-0" />
        <div className="space-y-1">
          <p className="font-semibold text-ink">Add SomaCampus to your home screen</p>
          <p className="text-sm text-text-muted">It opens like an app, full screen, and starts faster.</p>
        </div>
      </div>

      {showSteps || ios ? (
        <ol className="mt-3 space-y-2 text-sm text-ink">
          {ios ? (
            <>
              <li className="flex items-center gap-2">
                <span className="font-bold">1.</span> In Safari, tap <Share className="w-4 h-4" aria-label="Share" /> Share.
              </li>
              <li className="flex items-center gap-2">
                <span className="font-bold">2.</span> Tap <SquarePlus className="w-4 h-4" aria-hidden="true" /> Add to Home Screen.
              </li>
              <li className="flex items-center gap-2">
                <span className="font-bold">3.</span> Open SomaCampus from the new icon.
              </li>
            </>
          ) : (
            <>
              <li>
                <span className="font-bold">1.</span> Open your browser menu (⋮ at the top right).
              </li>
              <li>
                <span className="font-bold">2.</span> Choose "Install app" or "Add to home screen".
              </li>
            </>
          )}
        </ol>
      ) : (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={install}
            className="min-h-11 inline-flex items-center gap-2 rounded-xl bg-primary text-white px-4 text-sm font-bold"
          >
            <Download className="w-4 h-4" aria-hidden="true" /> Install
          </button>
          <button type="button" onClick={hide} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-text-muted">
            Not now
          </button>
        </div>
      )}
    </section>
  );
};
