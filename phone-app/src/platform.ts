/** Is SomaCampus running as an installed app (opened from the home-screen icon)? */
export function isInstalledApp(win: Window = window): boolean {
  const standaloneMedia = typeof win.matchMedia === 'function' && win.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = (win.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return standaloneMedia || iosStandalone;
}

/** iPhone or iPad. iPads report themselves as a Mac with a touch screen. */
export function isIOSDevice(userAgent: string, maxTouchPoints: number): boolean {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return true;
  return /Macintosh/i.test(userAgent) && maxTouchPoints > 1;
}

/** A phone or tablet (finger, not mouse). The install card is only shown there. */
export function isTouchDevice(win: Window = window): boolean {
  return typeof win.matchMedia === 'function' && win.matchMedia('(pointer: coarse)').matches;
}
