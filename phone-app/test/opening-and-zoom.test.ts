import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { finishOpening, openingDelay, OPENING_MIN_MS_INSTALLED } from '../src/opening';

const root = path.resolve(__dirname, '../..');

describe('owl opening screen', () => {
  it('is written into index.html so it shows before the app loads', () => {
    const html = readFileSync(path.join(root, 'index.html'), 'utf8');
    expect(html).toContain('<div id="opening" aria-hidden="true">');
    expect(html).toContain('somacampus_badge_reversed.svg');
    expect(html.indexOf('id="opening"')).toBeLessThan(html.indexOf('id="root"'));
  });

  it('shows for at least 2 seconds in the installed app, and no longer than needed in a browser', () => {
    expect(OPENING_MIN_MS_INSTALLED).toBe(2000);
    expect(openingDelay(300, true)).toBe(1700);
    expect(openingDelay(2600, true)).toBe(0);
    expect(openingDelay(300, false)).toBe(0);
  });

  it('fades and then removes itself, once', () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="opening"></div>';
    const win = Object.assign(Object.create(window), {
      performance: { now: () => 0 },
      matchMedia: () => ({ matches: false }),
      navigator: {},
      setTimeout: window.setTimeout.bind(window),
    }) as Window;
    finishOpening(document, win);
    finishOpening(document, win);
    vi.advanceTimersByTime(0);
    expect(document.getElementById('opening')?.classList.contains('done')).toBe(true);
    vi.advanceTimersByTime(500);
    expect(document.getElementById('opening')).toBeNull();
    vi.useRealTimers();
  });
});

describe('no zoom when typing on a phone', () => {
  it('text boxes are 16px on touch screens', () => {
    const css = readFileSync(path.join(root, 'src/styles/index.css'), 'utf8');
    expect(css).toMatch(/@media \(pointer: coarse\)[\s\S]*select,\s*textarea\s*\{\s*font-size: 16px !important;/);
  });
});
