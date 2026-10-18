import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const signIn = vi.hoisted(() => vi.fn());
vi.mock('../lib/authContext', () => ({ useAuth: () => ({ signIn }) }));
import { LoginPage } from '../modules/auth/LoginPage';

function openLogin() {
  const view = render(<MemoryRouter><LoginPage /></MemoryRouter>);
  const email = view.container.querySelector('input[autocomplete="username"]') as HTMLInputElement;
  const password = view.container.querySelector('input[type="password"]') as HTMLInputElement;
  return { ...view, email, password };
}

beforeEach(() => {
  signIn.mockReset();
  signIn.mockResolvedValue({ error: null });
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

describe('login credential handling', () => {
  it('starts production sign-in empty and hides demo account shortcuts', () => {
    vi.stubEnv('DEV', false);
    const { email, password } = openLogin();
    expect(email.value).toBe('');
    expect(password.value).toBe('');
    expect(screen.queryByRole('button', { name: /Sarah Namukasa/ })).toBeNull();
  });

  it('does not authenticate a demo shortcut without a supplied password', () => {
    vi.stubEnv('DEV', true);
    openLogin();
    fireEvent.click(screen.getByRole('button', { name: /Sarah Namukasa/ }));
    expect(signIn).not.toHaveBeenCalled();
    expect(screen.getByText('Enter the demo account password, then choose a role.')).toBeInTheDocument();
  });

  it('uses the entered password when a developer selects a demo account', async () => {
    vi.stubEnv('DEV', true);
    const { password } = openLogin();
    fireEvent.change(password, { target: { value: 'test-user-supplied-password' } });
    fireEvent.click(screen.getByRole('button', { name: /Sarah Namukasa/ }));
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('teacher@somacampus.ug', 'test-user-supplied-password'));
  });

  it('submits the production user supplied credentials', async () => {
    vi.stubEnv('DEV', false);
    const { email, password } = openLogin();
    fireEvent.change(email, { target: { value: 'teacher@example.test' } });
    fireEvent.change(password, { target: { value: 'test-user-supplied-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In to SomaCampus' }));
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('teacher@example.test', 'test-user-supplied-password'));
  });
});

describe('signing in with a phone number or admission number', () => {
  it('turns what people type into their sign-in', async () => {
    const { toSignInEmail } = await import('../lib/signInUsername');
    expect(toSignInEmail('Teacher@SomaCampus.ug ')).toBe('teacher@somacampus.ug');
    expect(toSignInEmail('0754 435 679')).toBe('256754435679@parents.somacampus.invalid');
    expect(toSignInEmail('+256 754 435679')).toBe('256754435679@parents.somacampus.invalid');
    expect(toSignInEmail('754435679')).toBe('256754435679@parents.somacampus.invalid');
    expect(toSignInEmail('GCC-2024-009')).toBe('gcc-2024-009@pupils.somacampus.invalid');
    expect(toSignInEmail('gcc 2024 009')).toBe('gcc-2024-009@pupils.somacampus.invalid');
    expect(toSignInEmail('1234')).toBe('1234@pupils.somacampus.invalid');
  });

  it('signs a parent in with their phone number', async () => {
    vi.stubEnv('DEV', false);
    const { email, password, container } = openLogin();
    fireEvent.change(email, { target: { value: '0754435679' } });
    fireEvent.change(password, { target: { value: 'mango-river-47' } });
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('256754435679@parents.somacampus.invalid', 'mango-river-47'));
  });
});
