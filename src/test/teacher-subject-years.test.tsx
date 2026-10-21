import { useState } from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { orderTeachingYears } from '../modules/staff/staffService';
import { SubjectYearGrid, tickKey, tickSummary } from '../modules/staff/SubjectYearGrid';
import type { StaffDossier, TeachingYear } from '../types/domain';

const api = vi.hoisted(() => ({
  getSchoolSubjects: vi.fn(),
  getTeachingYears: vi.fn(),
  getSubjectYears: vi.fn(),
  setSubjectYears: vi.fn(),
}));
vi.mock('../modules/staff/staffService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../modules/staff/staffService')>();
  return { ...actual, staffService: { ...actual.staffService, ...api } };
});

const { TeacherYearsCard } = await import('../modules/staff/TeacherYearsCard');

const years: TeachingYear[] = [
  { id: 'y1', name: 'Year 1', stageLevel: 'Stage 1' },
  { id: 'y2', name: 'Year 2', stageLevel: 'Stage 2' },
  { id: 'y5', name: 'Year 5', stageLevel: 'Stage 5' },
];
const subjects = [
  { id: 'math', name: 'Mathematics' },
  { id: 'eng', name: 'English' },
];

describe('years in school order', () => {
  it('puts KG first, then Year 1 upwards, not alphabetical', () => {
    const ordered = orderTeachingYears([
      { id: 'a', name: 'Year 10', stageLevel: 'Stage 10' },
      { id: 'b', name: 'Year 2', stageLevel: 'Stage 2' },
      { id: 'c', name: 'KG 2', stageLevel: 'KG 2' },
      { id: 'd', name: 'Year 1', stageLevel: 'Stage 1' },
      { id: 'e', name: 'KG 1', stageLevel: 'KG 1' },
    ]);
    expect(ordered.map((y) => y.name)).toEqual(['KG 1', 'KG 2', 'Year 1', 'Year 2', 'Year 10']);
  });
});

function EditableGrid({ taught }: { taught?: Map<string, string> }) {
  const [ticks, setTicks] = useState(new Set([tickKey('math', 'y5')]));
  return (
    <>
      <SubjectYearGrid subjects={subjects} years={years} ticks={ticks} taught={taught} editable onChange={setTicks} />
      <output data-testid="ticks">{Array.from(ticks).sort().join(' ')}</output>
    </>
  );
}

describe('subjects ticked year by year', () => {
  it('ticks one year at a time', () => {
    render(<EditableGrid />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mathematics, Year 1' }));
    expect(screen.getByTestId('ticks')).toHaveTextContent('math:y1 math:y5');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mathematics, Year 1' }));
    expect(screen.getByTestId('ticks')).toHaveTextContent('math:y5');
  });

  it('"All years" ticks a whole subject, and a second tap clears it', () => {
    render(<EditableGrid />);
    fireEvent.click(screen.getByRole('button', { name: 'All years for English' }));
    expect(screen.getByTestId('ticks')).toHaveTextContent('eng:y1 eng:y2 eng:y5 math:y5');
    fireEvent.click(screen.getByRole('button', { name: 'All years for English' }));
    expect(screen.getByTestId('ticks')).toHaveTextContent('math:y5');
  });

  it('a year the teacher teaches now is locked', () => {
    render(<EditableGrid taught={new Map([[tickKey('math', 'y5'), 'Year 5 Blue']])} />);
    const locked = screen.getByRole('checkbox', { name: 'Mathematics, Year 5: teaches Year 5 Blue now' });
    fireEvent.click(locked);
    fireEvent.click(screen.getByRole('button', { name: 'All years for Mathematics' }));
    fireEvent.click(screen.getByRole('button', { name: 'All years for Mathematics' }));
    expect(screen.getByTestId('ticks')).toHaveTextContent('math:y5');
  });

  it('read-only shows only ticked subjects, and the summary reads plainly', () => {
    const ticks = new Set([tickKey('math', 'y1'), tickKey('math', 'y2')]);
    render(<SubjectYearGrid subjects={subjects} years={years} ticks={ticks} />);
    expect(screen.getByText('Mathematics')).toBeInTheDocument();
    expect(screen.queryByText('English')).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(tickSummary(subjects, years, ticks)).toEqual([{ subject: 'Mathematics', years: ['Year 1', 'Year 2'] }]);
  });
});

const dossier = {
  id: 'emp-sarah',
  schoolId: 'school-1',
  personal: { firstName: 'Sarah', fullName: 'Sarah Namukasa' },
  employment: { isTeacher: true, status: 'active' },
  activeAllocations: [
    { id: 'a1', classId: 'y5', className: 'Year 5', streamName: 'Blue', subjectId: 'math', status: 'approved', effectiveTo: null },
  ],
} as unknown as StaffDossier;

describe('the profile card', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getSchoolSubjects.mockResolvedValue(subjects.map((s) => ({ ...s, code: '' })));
    api.getTeachingYears.mockResolvedValue(years);
    api.getSubjectYears.mockResolvedValue([{ subjectId: 'math', classId: 'y5' }]);
  });

  it('the office changes the ticks and saves them', async () => {
    api.setSubjectYears.mockResolvedValue(undefined);
    const onSaved = vi.fn();
    render(<TeacherYearsCard dossier={dossier} canManage role="principal" onSaved={onSaved} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'English, Year 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(api.setSubjectYears).toHaveBeenCalledWith(
      'emp-sarah',
      expect.arrayContaining([{ subjectId: 'math', classId: 'y5' }, { subjectId: 'eng', classId: 'y2' }]),
      'principal',
    );
  });

  it('shows the school’s plain refusal when a save is refused', async () => {
    api.setSubjectYears.mockRejectedValue(new Error('Sarah Namukasa still teaches Mathematics in Year 5 Blue. Give that class another teacher first, then remove it here.'));
    render(<TeacherYearsCard dossier={dossier} canManage role="admin" onSaved={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'English, Year 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('still teaches Mathematics in Year 5 Blue');
  });

  it('teachers see their ticks but cannot change them', async () => {
    render(<TeacherYearsCard dossier={dossier} canManage={false} role="teacher" onSaved={vi.fn()} />);
    expect(await screen.findByText('Mathematics')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change' })).not.toBeInTheDocument();
  });

  it('says so when the ticks cannot be loaded, instead of showing an empty profile', async () => {
    api.getSubjectYears.mockRejectedValue(new Error('network'));
    render(<TeacherYearsCard dossier={dossier} canManage role="admin" onSaved={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded');
    expect(screen.queryByRole('button', { name: 'Change' })).not.toBeInTheDocument();
  });
});
