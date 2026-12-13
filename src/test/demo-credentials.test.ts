import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDemoUserIfMissing, getDemoPassword } from '../../scripts/demo-credentials.mjs';

const folders: string[] = [];
function credentials(value: unknown) {
  const folder = mkdtempSync(join(tmpdir(), 'demo-credentials-test-'));
  folders.push(folder);
  const file = join(folder, 'credentials.json');
  writeFileSync(file, JSON.stringify(value), { mode: 0o600 });
  return file;
}
afterEach(() => {
  folders.forEach((folder) => rmSync(folder, { recursive: true, force: true }));
  folders.length = 0;
});

describe('private demo credentials', () => {
  it('uses the password for the requested account only', () => {
    const file = credentials({
      'first@example.invalid': { password: 'fixture-first-password' },
      'second@example.invalid': { password: 'fixture-second-password' },
    });
    expect(getDemoPassword('second@example.invalid', file)).toBe('fixture-second-password');
    expect(() => getDemoPassword('absent@example.invalid', file)).toThrow('private password');
  });
  it('fails closed for missing, malformed and incomplete configuration', () => {
    expect(() => getDemoPassword('x', '/missing-demo-credentials-file')).toThrow('Configure');
    expect(() => getDemoPassword('x', credentials(null))).toThrow('object indexed');
    expect(() => getDemoPassword('x', credentials({ x: { password: 'short' } }))).toThrow('12 characters');
  });
  it('rejects reuse of the same password for two users', () => {
    const file = credentials({ first: { password: 'fixture-shared-password' }, second: { password: 'fixture-shared-password' } });
    expect(() => getDemoPassword('first', file)).toThrow('different password');
  });
  it('preserves existing users without reading passwords or calling the admin API', async () => {
    const admin = { createUser: vi.fn(), updateUserById: vi.fn() };
    const passwordFor = vi.fn(() => { throw new Error('must not read existing password'); });
    const existing = { id: 'existing', user_metadata: { role: 'teacher' } };
    const result = await createDemoUserIfMissing(admin, existing, { email: 'existing@example.invalid' }, passwordFor);
    expect(result).toEqual({ user: existing, created: false });
    expect(admin.createUser).not.toHaveBeenCalled();
    expect(admin.updateUserById).not.toHaveBeenCalled();
    expect(passwordFor).not.toHaveBeenCalled();
  });
  it('uses the private account password only when creating a new account', async () => {
    const admin = { createUser: vi.fn().mockResolvedValue({ data: { user: { id: 'new' } }, error: null }) };
    const passwordFor = vi.fn(() => 'fixture-unique-new-password');
    expect(await createDemoUserIfMissing(admin, undefined, { email: 'new@example.invalid', user_metadata: { role: 'teacher' } }, passwordFor)).toEqual({ user: { id: 'new' }, created: true });
    expect(passwordFor).toHaveBeenCalledWith('new@example.invalid');
    expect(admin.createUser).toHaveBeenCalledWith({ email: 'new@example.invalid', user_metadata: { role: 'teacher' }, password: 'fixture-unique-new-password', email_confirm: true });
  });
  it('stops on a provisioning error', async () => {
    const admin = { createUser: vi.fn().mockResolvedValue({ data: { user: null }, error: { status: 403 } }) };
    await expect(createDemoUserIfMissing(admin, undefined, { email: 'new@example.invalid' }, () => 'fixture-new-password')).rejects.toThrow('Could not create');
  });
});
