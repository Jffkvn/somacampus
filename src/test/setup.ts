import '@testing-library/jest-dom';
import fs from 'fs';
import path from 'path';

const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  for (const line of envContent.split('\n')) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
      const idx = trimmed.indexOf('=');
      const key = trimmed.slice(0, idx).trim();
      const val = trimmed.slice(idx + 1).trim();
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

/**
 * Fail-fast network guard for the unit suite.
 *
 * CI injects VITE_SUPABASE_URL=https://mock.supabase.co (a non-resolving host).
 * Unmocked supabase.functions.invoke / fetch then hang on DNS until vitest's
 * 5s timeout — that is what produced the Stage 5 timeouts on teaching-ai-grounding.
 *
 * LIVE-GATED mode is exempt: `TEST_LIVE_DB=true` (live-e2e.yml) intentionally
 * queries real Supabase; the guard would reject every admin-client call.
 * Unit/CI (`npm test`) leaves TEST_LIVE_DB unset, so the guard stays on.
 */
const liveDbMode = process.env.TEST_LIVE_DB === 'true';

if (!liveDbMode) {
  const originalFetch = globalThis.fetch.bind(globalThis);

  function extractUrl(input: RequestInfo | URL): string {
    if (typeof input === 'string') return input;
    if (input instanceof URL) return input.href;
    if (input && typeof input === 'object' && 'url' in input) return String((input as Request).url);
    return String(input);
  }

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = extractUrl(input);
    if (/supabase\.(co|in)/i.test(url) || /127\.0\.0\.1:54321|localhost:54321/i.test(url)) {
      throw new TypeError(
        `Blocked network call in unit tests (fail-fast): ${url}. Mock the supabase client or set TEST_LIVE_DB=true for the LIVE-GATED suite.`,
      );
    }
    return originalFetch(input, init);
  };
}


/**
 * Node 22 exposes a bare `localStorage` that is undefined unless
 * `--localstorage-file` is set; that global can shadow / omit Storage in
 * jsdom and break auth tests. Provide a minimal in-memory Storage when
 * the environment has none.
 */
if (typeof globalThis.localStorage === 'undefined' || globalThis.localStorage == null) {
  const store = new Map<string, string>();
  const memoryStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) as string) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryStorage,
    configurable: true,
    writable: true,
  });
  if (typeof window !== 'undefined' && (window as any).localStorage == null) {
    Object.defineProperty(window, 'localStorage', {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });
  }
}
