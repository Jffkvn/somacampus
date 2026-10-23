import React, { useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { usePopups } from './popups';

const HIDE_KEY = 'somacampus.popupsCard.hidden';
const wasHidden = () => {
  try {
    return window.localStorage.getItem(HIDE_KEY) === '1';
  } catch {
    return false;
  }
};

/**
 * "Get a pop-up when there is new homework": on the family home screens, until pop-ups are on
 * or the person says "Not now". The Me page always has the switch (PopupsSwitch).
 */
export const PopupsCard: React.FC = () => {
  const { state, busy, problem, turnOn } = usePopups();
  const [hidden, setHidden] = useState(wasHidden);
  if (hidden || !(state === 'off' || state === 'blocked')) return null;
  const hide = () => {
    try {
      window.localStorage.setItem(HIDE_KEY, '1');
    } catch {
      // Private browsing: shows again next time.
    }
    setHidden(true);
  };
  return (
    <section aria-label="Phone pop-ups" className="relative rounded-[22px] bg-[#FFF3CC] p-4 print:hidden">
      <button type="button" onClick={hide} aria-label="Not now" className="absolute right-2 top-2 p-2 rounded-xl text-[#9A5B00]">
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
      <div className="flex items-start gap-3 pr-8">
        <span className="w-11 h-11 rounded-xl bg-white/70 text-[#9A5B00] grid place-items-center shrink-0">
          <BellRing className="w-6 h-6" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <p className="font-bold text-ink">Get a pop-up for new homework</p>
          <p className="text-sm text-[#7A4A00]">
            {state === 'blocked'
              ? 'Pop-ups are blocked for SomaCampus. Turn them on in your phone’s Settings, under Notifications.'
              : 'Your phone tells you when a quiz is set, the day before it is due, and when it is marked.'}
          </p>
        </div>
      </div>
      {problem && <p role="alert" className="mt-2 text-sm font-semibold text-critical-text">{problem}</p>}
      {state === 'off' && (
        <button type="button" disabled={busy} onClick={() => void turnOn()} className="phone-press mt-3 min-h-11 rounded-xl bg-[#14323B] px-4 text-sm font-bold text-white">
          {busy ? 'Turning on…' : 'Turn on pop-ups'}
        </button>
      )}
    </section>
  );
};

const NOTE: Record<string, string> = {
  checking: 'Checking…',
  unsupported: 'This browser cannot show pop-ups. Use Chrome on Android, or the installed app on iPhone.',
  needs_install: 'On iPhone, add SomaCampus to your home screen first, then open it from the icon.',
  not_set_up: 'Pop-ups are not set up for this school yet.',
  blocked: 'Blocked in your phone’s Settings, under Notifications.',
  off: 'Off on this phone',
  on: 'On for this phone',
};

/** The Me page row: pop-ups on this phone, with an on/off switch. */
export const PopupsSwitch: React.FC = () => {
  const { state, busy, problem, turnOn, turnOff } = usePopups();
  const canSwitch = state === 'on' || state === 'off';
  return (
    <div className="py-3">
      <div className="flex items-center gap-3">
        <span className="w-9 h-9 rounded-xl bg-[#FFF3CC] text-[#9A5B00] grid place-items-center">
          <BellRing className="w-5 h-5" aria-hidden="true" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-bold text-ink">Phone pop-ups</span>
          <span className="block text-xs text-text-muted">{NOTE[state]}</span>
        </span>
        {canSwitch && (
          <button
            type="button"
            role="switch"
            aria-checked={state === 'on'}
            aria-label="Phone pop-ups"
            disabled={busy}
            onClick={() => void (state === 'on' ? turnOff() : turnOn())}
            className={`relative w-[51px] h-[31px] rounded-full transition-colors ${state === 'on' ? 'bg-[#2E9D6A]' : 'bg-[#E3EBEA]'}`}
          >
            <span className={`absolute top-0.5 left-0.5 w-[27px] h-[27px] rounded-full bg-white shadow transition-transform ${state === 'on' ? 'translate-x-5' : ''}`} />
          </button>
        )}
      </div>
      {problem && <p role="alert" className="mt-2 text-sm font-semibold text-critical-text">{problem}</p>}
    </div>
  );
};
