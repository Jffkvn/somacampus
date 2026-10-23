import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/** Files every install keeps from the start, besides the built entry script and styles. */
export const BASE_PRECACHE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon_192.png',
  '/icon_512.png',
  '/apple_touch_icon_180.png',
  // The opening screen and sign-in logos, so they show without signal too.
  '/brand/somacampus/svg/badge/somacampus_badge_reversed.svg',
  '/brand/somacampus/svg/lockups/somacampus_wordmark_reversed.svg',
  '/brand/somacampus/svg/lockups/somacampus_horizontal_tagline_reversed.svg',
];

/** Fills the service worker template with this build's version and the files to keep. */
export function renderServiceWorker(template: string, buildId: string, precache: string[]): string {
  const versionLine = "const VERSION = '__BUILD_ID__';";
  const precacheLine = 'const PRECACHE = __PRECACHE__;';
  if (!template.includes(versionLine) || !template.includes(precacheLine)) {
    throw new Error('Service worker template is missing its __BUILD_ID__ or __PRECACHE__ line.');
  }
  const unique = [...new Set(precache)];
  return template
    .replace(versionLine, `const VERSION = ${JSON.stringify(buildId)};`)
    .replace(precacheLine, `const PRECACHE = ${JSON.stringify(unique)};`);
}

interface BundleFile {
  type: 'chunk' | 'asset';
  fileName: string;
  isEntry?: boolean;
  imports?: string[];
}

/** The entry script, the scripts it always loads, and the styles: what the app needs to open. */
export function entryFiles(bundle: Record<string, BundleFile>): string[] {
  const keep = new Set<string>();
  const visit = (fileName: string) => {
    if (keep.has(fileName)) return;
    const file = bundle[fileName];
    if (!file) return;
    keep.add(fileName);
    file.imports?.forEach(visit);
  };
  Object.values(bundle).forEach((file) => {
    if (file.type === 'chunk' && file.isEntry) visit(file.fileName);
    if (file.type === 'asset' && file.fileName.endsWith('.css')) keep.add(file.fileName);
  });
  return [...keep].sort().map((name) => `/${name}`);
}

/** Writes sw.js into the production build. Development (npm run dev) has no service worker. */
export function phoneAppServiceWorker(templatePath: string): Plugin {
  return {
    name: 'somacampus-phone-app-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const template = readFileSync(templatePath, 'utf8');
      const source = renderServiceWorker(
        template,
        new Date().toISOString(),
        [...BASE_PRECACHE, ...entryFiles(bundle as unknown as Record<string, BundleFile>)],
      );
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}
