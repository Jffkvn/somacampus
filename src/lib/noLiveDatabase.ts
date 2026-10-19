/**
 * True when there is no real database to talk to: unit tests, or a placeholder or mock
 * Supabase address (CI uses https://mock.supabase.co). Services then return honest empties
 * instead of calling Supabase.
 *
 * Kept in its own module so a test that stubs Supabase can switch it off with vi.mock:
 * Vite fixes `import.meta.env` values inside source modules, so vi.stubEnv in a test
 * does not reach them.
 */
export function noLiveDatabase(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL;
  return process.env.NODE_ENV === 'test' || !url || url.includes('placeholder') || url.includes('mock');
}
