/**
 * A school's own colours. SomaCampus is a service to the school: when a school has colours on
 * its record (schools.settings.branding), the app takes them on for everyone signed in there.
 * Without them the SomaCampus colours stay.
 */
export interface SchoolBranding {
  /** Main colour: buttons, links, highlights. */
  primary: string;
  /** Second colour: the marker on the selected menu item. */
  accent?: string;
  /** The side menu's background. */
  nav?: string;
}

const HEX = /^#([0-9a-f]{6})$/i;
type Rgb = [number, number, number];
const toRgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (c: Rgb) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

export function readBranding(settings: unknown): SchoolBranding | null {
  const b = (settings as { branding?: Record<string, unknown> } | null)?.branding;
  if (!b || typeof b.primary !== 'string' || !HEX.test(b.primary)) return null;
  return {
    primary: b.primary,
    accent: typeof b.accent === 'string' && HEX.test(b.accent) ? b.accent : undefined,
    nav: typeof b.nav === 'string' && HEX.test(b.nav) ? b.nav : undefined,
  };
}

/** The colour settings to apply for a school's branding (name → value). */
export function brandingVariables(b: SchoolBranding): Record<string, string> {
  const primary = toRgb(b.primary);
  const hover = mix(primary, BLACK, 0.18);
  const tint = mix(primary, WHITE, 0.88);
  const nav = b.nav ? toRgb(b.nav) : mix(primary, BLACK, 0.75);
  const vars: Record<string, string> = {};
  const set = (name: string, c: Rgb) => { vars[`--${name}`] = toHex(c); vars[`--${name}-rgb`] = c.map(Math.round).join(' '); };
  set('color-primary', primary);
  set('color-primary-hover', hover);
  set('color-surface-tint', tint);
  set('nav-deep', mix(nav, BLACK, 0.2));
  set('nav-rail', nav);
  set('nav-surface', mix(nav, WHITE, 0.1));
  set('nav-active', mix(primary, BLACK, 0.25));
  set('nav-muted', mix(nav, WHITE, 0.75));
  if (b.accent) vars['--nav-active-marker'] = b.accent;
  return vars;
}

/** Applies a school's colours to the page, or restores the SomaCampus colours (null). */
export function applySchoolTheme(b: SchoolBranding | null, root: HTMLElement = document.documentElement) {
  const all = brandingVariables({ primary: '#000000', accent: '#000000' });
  for (const name of Object.keys(all)) root.style.removeProperty(name);
  if (!b) return;
  for (const [name, value] of Object.entries(brandingVariables(b))) root.style.setProperty(name, value);
}

const REMEMBERED_KEY = 'soma.schoolBranding';

/** Keeps the last school's colours in this browser so they show at once on the next visit. */
export function rememberBranding(b: SchoolBranding | null) {
  try {
    if (b) localStorage.setItem(REMEMBERED_KEY, JSON.stringify(b));
    else localStorage.removeItem(REMEMBERED_KEY);
  } catch {
    /* storage blocked: colours still load from the school record */
  }
}

/** The colours remembered from the last visit, if any. */
export function rememberedBranding(): SchoolBranding | null {
  try {
    const raw = localStorage.getItem(REMEMBERED_KEY);
    return raw ? readBranding({ branding: JSON.parse(raw) }) : null;
  } catch {
    return null;
  }
}
