import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BASE_PRECACHE, entryFiles, renderServiceWorker } from '../vite-plugin';
import { isInstalledApp, isIOSDevice } from '../src/platform';

const root = path.resolve(__dirname, '../..');
const template = readFileSync(path.join(root, 'phone-app/sw-template.js'), 'utf8');

describe('service worker build', () => {
  it('fills in the version and the files to keep, with no placeholders left', () => {
    const sw = renderServiceWorker(template, '2026-10-20T08:00:00.000Z', ['/', '/assets/index-abc.js', '/']);
    expect(sw).toContain('const VERSION = "2026-10-20T08:00:00.000Z";');
    expect(sw).toContain('const PRECACHE = ["/","/assets/index-abc.js"];');
    expect(sw).not.toMatch(/const VERSION = '__BUILD_ID__'|const PRECACHE = __PRECACHE__/);
  });

  it('refuses a template without its placeholders', () => {
    expect(() => renderServiceWorker('self.addEventListener("fetch", () => {});', 'x', [])).toThrow(/placeholders|__BUILD_ID__/);
  });

  it('never stores school data: other addresses and saving requests are left alone', () => {
    expect(template).toContain("if (request.method !== 'GET') return;");
    expect(template).toContain('if (url.origin !== self.location.origin) return;');
  });

  it('waits for "Refresh" instead of taking over by itself', () => {
    const installHandler = template.slice(template.indexOf("addEventListener('install'"), template.indexOf("addEventListener('activate'"));
    expect(installHandler).not.toContain('skipWaiting');
    expect(template).toContain("if (event.data === 'SKIP_WAITING') self.skipWaiting();");
  });

  it('keeps the entry script, what it always loads, and the styles, but not pages opened later', () => {
    const files = entryFiles({
      'assets/index-1.js': { type: 'chunk', fileName: 'assets/index-1.js', isEntry: true, imports: ['assets/vendor-2.js'] },
      'assets/vendor-2.js': { type: 'chunk', fileName: 'assets/vendor-2.js', imports: [] },
      'assets/PayrollPage-3.js': { type: 'chunk', fileName: 'assets/PayrollPage-3.js', imports: ['assets/vendor-2.js'] },
      'assets/index-4.css': { type: 'asset', fileName: 'assets/index-4.css' },
    });
    expect(files).toEqual(['/assets/index-1.js', '/assets/index-4.css', '/assets/vendor-2.js']);
  });

  it('keeps only files that exist in public/', () => {
    for (const file of BASE_PRECACHE.filter((f) => f !== '/' && f !== '/index.html')) {
      expect(existsSync(path.join(root, 'public', file)), file).toBe(true);
    }
  });
});

describe('install settings (manifest)', () => {
  const manifest = JSON.parse(readFileSync(path.join(root, 'public/manifest.webmanifest'), 'utf8'));

  it('is the SomaCampus app, full screen, in brand teal', () => {
    expect(manifest.name).toBe('SomaCampus');
    expect(manifest.short_name).toBe('SomaCampus');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('/');
    expect(manifest.theme_color).toBe('#0F6B6B');
  });

  it('has the icons Android needs, and every icon file exists', () => {
    const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect(manifest.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true);
    for (const icon of manifest.icons) expect(existsSync(path.join(root, 'public', icon.src)), icon.src).toBe(true);
  });

  it('is linked from index.html', () => {
    const html = readFileSync(path.join(root, 'index.html'), 'utf8');
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(html).toContain('<meta name="theme-color" content="#0F6B6B" />');
  });
});

describe('smaller download', () => {
  it('App.tsx loads pages on demand instead of all at once', () => {
    const app = readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
    const eagerPages = [...app.matchAll(/^import \{ (\w+) \} from '\.\/modules\/[^']+';$/gm)].map((m) => m[1]);
    // Only what the sign-in path needs before any page opens.
    expect(eagerPages.sort()).toEqual(['ChangePasswordPage', 'LoginPage', 'mustChangePassword']);
    expect(app).toContain("const ParentHomePage = lazyPage(() => import('./modules/parent/ParentHomePage'), 'ParentHomePage');");
    expect(app).toContain("const PayrollDashboardPage = lazyPage(() => import('./modules/payroll/PayrollDashboardPage'), 'PayrollDashboardPage');");
  });
});

describe('platform checks', () => {
  it('recognises iPhones and iPads (including iPads that say Macintosh)', () => {
    expect(isIOSDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 5)).toBe(true);
    expect(isIOSDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
    expect(isIOSDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
    expect(isIOSDevice('Mozilla/5.0 (Linux; Android 14; SM-A145F)', 5)).toBe(false);
  });

  it('knows when it is running as the installed app', () => {
    const fakeWindow = (standalone: boolean, iosStandalone?: boolean) =>
      ({ matchMedia: () => ({ matches: standalone }), navigator: { standalone: iosStandalone } }) as unknown as Window;
    expect(isInstalledApp(fakeWindow(true))).toBe(true);
    expect(isInstalledApp(fakeWindow(false, true))).toBe(true);
    expect(isInstalledApp(fakeWindow(false))).toBe(false);
  });
});
