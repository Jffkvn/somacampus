/**
 * Phone pop-ups on this phone: can it have them, are they on, turn them on or off.
 * Android: in Chrome, installed or not. iPhone: only in the installed app (iOS 16.4 or newer).
 */
import { useCallback, useEffect, useState } from 'react';
import { pushService } from '@/modules/notifications/pushService';
import { isInstalledApp, isIOSDevice } from './platform';

export type PopupState =
  | 'checking'
  | 'unsupported' // this browser cannot show pop-ups
  | 'needs_install' // iPhone: add to the home screen first
  | 'not_set_up' // the school's pop-ups are not set up yet
  | 'blocked' // the person said no in the phone's settings
  | 'off'
  | 'on';

const supported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!supported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** The public key as the bytes the browser wants. */
export function keyBytes(base64url: string): Uint8Array {
  const padded = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const deviceLabel = () => {
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  const android = ua.match(/Android [\d.]+; ([^;)]+)/);
  return android ? android[1].trim().slice(0, 60) : 'Phone';
};

export async function popupState(): Promise<PopupState> {
  if (!supported()) {
    return isIOSDevice(navigator.userAgent, navigator.maxTouchPoints ?? 0) && !isInstalledApp() ? 'needs_install' : 'unsupported';
  }
  if (Notification.permission === 'denied') return 'blocked';
  const sub = await currentSubscription();
  if (sub && Notification.permission === 'granted') {
    try {
      if (await pushService.isOnForMe(sub.endpoint)) return 'on';
    } catch {
      return 'off';
    }
  }
  return 'off';
}

/** Ask the phone for permission (needs a tap), then save this phone for the person signed in. */
export async function turnOnPopups(): Promise<PopupState> {
  if (!supported()) return popupState();
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  const publicKey = await pushService.getPublicKey();
  if (!publicKey) return 'not_set_up';
  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) as BufferSource }));
  await pushService.saveMyPhone(sub.toJSON(), deviceLabel());
  return 'on';
}

/** Turn pop-ups off on this phone (switched off, or signing out: the next person gets none of these). */
export async function turnOffPopups(reason: 'turned_off' | 'signed_out'): Promise<void> {
  const sub = await currentSubscription().catch(() => null);
  if (!sub) return;
  await Promise.allSettled([pushService.stopMyPhone(sub.endpoint, reason), sub.unsubscribe()]);
}

/** Before signing out: stop this phone's pop-ups, waiting at most 1.5 s so sign-out stays quick. */
export function stopPopupsBeforeSignOut(): Promise<void> {
  return Promise.race([turnOffPopups('signed_out'), new Promise<void>((r) => setTimeout(r, 1500))]);
}

export function usePopups() {
  const [state, setState] = useState<PopupState>('checking');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    popupState()
      .then((s) => active && setState(s))
      .catch(() => active && setState('off'));
    return () => {
      active = false;
    };
  }, []);
  const turnOn = useCallback(async () => {
    setBusy(true);
    setProblem(null);
    try {
      setState(await turnOnPopups());
    } catch {
      setProblem('Pop-ups could not be turned on. Check your signal and try again.');
    } finally {
      setBusy(false);
    }
  }, []);
  const turnOff = useCallback(async () => {
    setBusy(true);
    setProblem(null);
    try {
      await turnOffPopups('turned_off');
      setState('off');
    } finally {
      setBusy(false);
    }
  }, []);
  return { state, busy, problem, turnOn, turnOff };
}
