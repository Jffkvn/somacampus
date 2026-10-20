import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('@/lib/authContext', () => ({
  useAuth: () => ({ role: (globalThis as { __role?: string }).__role ?? 'parent', schoolId: 's1', fullName: 'Mrs Grace Okello', user: { id: 'u1', email: '256772123456@parents.somacampus.invalid' }, signOut: vi.fn() }),
}));
vi.mock('@/modules/notifications/notificationService', () => ({
  notificationService: { getMyNotifications: vi.fn(async () => []), markAllRead: vi.fn() },
  resolveMyPersonId: vi.fn(async () => null),
  notificationLine: () => ({ title: '', detail: null, link: null }),
}));

import { PhoneShell, PHONE_TABS } from '../src/PhoneShell';

window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
import { todayLine } from '../src/screens/ParentHome';
import { starsFor } from '../src/screens/PupilScreens';
import { clearFamilyData, selectChild, useSelectedChild } from '../src/family';
import { toLocalYYYYMMDD } from '@/modules/teacher/scheduleUtils';

const renderShell = (role: 'parent' | 'student', at: string) =>
  render(
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path="/" element={<PhoneShell role={role} schoolName="Test School" />}>
          <Route path="*" element={<p>page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

describe('same place on every screen', () => {
  it('Home is the first tab and Me the last, for parents and pupils', () => {
    for (const role of ['parent', 'student'] as const) {
      const tabs = PHONE_TABS[role]!;
      expect(tabs[0].label).toBe('Home');
      expect(tabs[tabs.length - 1]).toMatchObject({ label: 'Me', to: '/me' });
    }
    expect(PHONE_TABS.parent!.map((t) => t.label)).toEqual(['Home', 'Homework', 'Fees', 'Me']);
    expect(PHONE_TABS.student!.map((t) => t.label)).toEqual(['Home', 'Marks', 'Me']);
  });

  it('a main screen shows the school and the bell, with the tab bar', () => {
    renderShell('parent', '/parent/home');
    expect(screen.getByText('Test School')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Back/ })).toBeNull();
  });

  it('an inner screen shows Back at top left', () => {
    renderShell('parent', '/parent/attendance');
    expect(screen.getByRole('button', { name: /Back/ })).toBeInTheDocument();
  });

  it('a quiz gets the whole screen: no tab bar', () => {
    renderShell('student', '/student/quiz/q1');
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
  });
});

describe('words the parent sees', () => {
  const today = toLocalYYYYMMDD(new Date());
  it('says plainly what today’s register says', () => {
    expect(todayLine('Amari', [{ date: today, status: 'present' }])).toBe('Amari is in school today');
    expect(todayLine('Amari', [{ date: today, status: 'late' }])).toBe('Amari arrived late today');
    expect(todayLine('Amari', [{ date: today, status: 'absent' }])).toBe('Amari is marked absent today');
    expect(todayLine('Amari', [{ date: '2020-01-01', status: 'present' }])).toBe("Today's register for Amari is not taken yet");
  });

  it('gives a pupil 3 stars from 90%, 2 from 70%, else 1', () => {
    expect(starsFor(9, 10)).toBe(3);
    expect(starsFor(7, 10)).toBe(2);
    expect(starsFor(4, 10)).toBe(1);
    expect(starsFor(null, 10)).toBe(0);
  });
});

describe('which child is chosen', () => {
  beforeEach(() => clearFamilyData());
  const kids = [
    { studentId: 'a', name: 'Amari Okello', admission: 'A1', class: 'Year 4 Blue' },
    { studentId: 'z', name: 'Zuri Okello', admission: 'Z1', class: 'Year 2 Red' },
  ];
  const Probe = () => <p>{useSelectedChild(kids)?.name}</p>;

  it('starts with the first child, follows the switch, and forgets on sign out', () => {
    render(<Probe />);
    expect(screen.getByText('Amari Okello')).toBeInTheDocument();
    act(() => selectChild('z'));
    expect(screen.getByText('Zuri Okello')).toBeInTheDocument();
    act(() => clearFamilyData());
    expect(screen.getByText('Amari Okello')).toBeInTheDocument();
  });

  it('ignores a remembered child who is not this parent’s', () => {
    act(() => selectChild('someone-else'));
    render(<Probe />);
    expect(screen.getByText('Amari Okello')).toBeInTheDocument();
  });
});

describe('phone screens use the shared services only', () => {
  it('no screen reads the database directly', () => {
    const dir = path.resolve(__dirname, '../src');
    for (const file of ['family.ts', 'screens/ParentHome.tsx', 'screens/ParentHomework.tsx', 'screens/ParentFees.tsx', 'screens/ParentAttendance.tsx', 'screens/PupilScreens.tsx', 'screens/MePage.tsx']) {
      const code = readFileSync(path.join(dir, file), 'utf8');
      expect(code, file).not.toMatch(/lib\/supabase|\.from\(|\.rpc\(/);
    }
  });
});
