import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { keyBytes } from '../src/popups';

const template = readFileSync(path.resolve(__dirname, '../sw-template.js'), 'utf8');

describe('phone pop-ups', () => {
  it('turns the school’s public key into the bytes phones need', () => {
    const bytes = keyBytes('BAEC_w');
    expect(Array.from(bytes)).toEqual([4, 1, 2, 255]);
  });

  it('the service worker shows the pop-up with the SomaCampus icon, one per notice', () => {
    const push = template.slice(template.indexOf("addEventListener('push'"), template.indexOf("addEventListener('notificationclick'"));
    expect(push).toContain("icon: '/icon_192.png'");
    expect(push).toContain('tag: data.tag');
    expect(push).toContain("data.title || 'SomaCampus'");
  });

  it('tapping a pop-up opens SomaCampus on this site only', () => {
    const click = template.slice(template.indexOf("addEventListener('notificationclick'"));
    expect(click).toContain('new URL(');
    expect(click).toContain('self.location.origin');
    expect(click).toContain('openWindow(target)');
  });
});
