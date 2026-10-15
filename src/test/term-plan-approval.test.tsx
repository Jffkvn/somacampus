/**
 * Term plans: a teacher drafts under their own staff identity for a class and
 * subject they teach; nothing is invented; only leadership can approve.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  role: 'teacher', employeeId: 'emp-me' as string | null,
  schemes: vi.fn(), create: vi.fn(), unit: vi.fn(), sequence: vi.fn(), decide: vi.fn(), term: vi.fn(),
  choices: vi.fn(), curriculum: vi.fn(), stages: vi.fn(),
}));
vi.mock('@/lib/authContext', () => ({ useAuth: () => ({ schoolId: 'school-1', role: mocks.role, user: { id: 'user-1' } }) }));
vi.mock('../modules/auth/identity', () => ({ resolveMyEmployeeId: vi.fn(async () => mocks.employeeId) }));
vi.mock('../modules/planning/academicPlanningService', () => ({ academicPlanningService: {
  getSchemesOfWork: mocks.schemes, createSchemeOfWork: mocks.create, createMediumTermPlan: mocks.unit,
  createTeachingSequence: mocks.sequence, decideSchemeOfWork: mocks.decide, getCurrentTerm: mocks.term,
} }));
vi.mock('../modules/curriculum/teachingCurriculumService', () => ({ teachingCurriculumService: {
  getTeachingChoices: mocks.choices, getTeachingCurriculum: mocks.curriculum,
} }));
vi.mock('../modules/curriculum/curriculumService', () => ({ curriculumService: { getStages: mocks.stages } }));

import { SchemesOfWorkPage } from '../modules/planning/SchemesOfWorkPage';

const draft = { id: 'plan-1', schoolId: 'school-1', academicYearId: 'year-1', termId: 'term-1', classId: 'class-3', subjectId: 'sci',
  stageId: 'stage-3', createdByEmployeeId: 'emp-me', title: 'Year 3 Science, Term 1', status: 'draft' as const, createdAt: '', updatedAt: '' };
const show = () => render(<MemoryRouter><SchemesOfWorkPage /></MemoryRouter>);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.role = 'teacher'; mocks.employeeId = 'emp-me';
  mocks.schemes.mockResolvedValue([draft]);
  mocks.choices.mockResolvedValue([{ classId: 'class-3', className: 'Year 3 Blue', stageLevel: '3', subjectId: 'sci', subjectName: 'Science' }]);
  mocks.term.mockResolvedValue({ termId: 'term-1', academicYearId: 'year-1', name: 'Term 1' });
  mocks.curriculum.mockResolvedValue({ versionId: 'v1', stageNumber: 3 });
  mocks.stages.mockResolvedValue([{ id: 'stage-3', stageNumber: 3 }, { id: 'stage-5', stageNumber: 5 }]);
  mocks.create.mockImplementation(async (input) => ({ ...draft, id: 'plan-2', title: input.title }));
  mocks.decide.mockResolvedValue(undefined);
});

describe('term plan drafting and approval', () => {
  it('saves a teacher draft with their own identity, real term and class year, and invents no unit', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: /New term plan/i }));
    fireEvent.change(screen.getByPlaceholderText(/Year 3 Science, Term 1/), { target: { value: 'Science plan' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({
      schoolId: 'school-1', termId: 'term-1', academicYearId: 'year-1', classId: 'class-3', subjectId: 'sci',
      stageId: 'stage-3', createdByEmployeeId: 'emp-me', title: 'Science plan',
    }));
    expect(mocks.unit).not.toHaveBeenCalled();
    expect(mocks.sequence).not.toHaveBeenCalled();
  });

  it('does not save when no school term covers today', async () => {
    mocks.term.mockRejectedValue(new Error('No school term covers today.'));
    show();
    fireEvent.click(await screen.findByRole('button', { name: /New term plan/i }));
    fireEvent.change(screen.getByPlaceholderText(/Year 3 Science, Term 1/), { target: { value: 'Science plan' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText(/No school term covers today/)).toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('shows a teacher the draft status and the returned note, with no approval controls', async () => {
    mocks.schemes.mockResolvedValue([{ ...draft, reviewNote: 'Add the assessment weeks' }]);
    show();
    expect(await screen.findByText('Draft · awaiting approval')).toBeInTheDocument();
    expect(screen.getByText(/Add the assessment weeks/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Approve plan/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Return with a note/i })).toBeNull();
  });

  it('a teacher with no class or subject cannot start a plan', async () => {
    mocks.choices.mockResolvedValue([]); mocks.schemes.mockResolvedValue([]);
    show();
    expect(await screen.findByText(/No class or subject is assigned to you yet/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /New term plan/i })).toBeNull();
  });

  it('leadership approves through the server decision, and a return needs a note', async () => {
    mocks.role = 'principal';
    show();
    fireEvent.click(await screen.findByRole('button', { name: /Return with a note/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Return to teacher' }));
    expect(await screen.findByText(/Add a note so the teacher knows/)).toBeInTheDocument();
    expect(mocks.decide).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    // Cancelling the return also clears its message.
    expect(screen.queryByText(/Add a note so the teacher knows/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Approve plan/i }));
    await waitFor(() => expect(mocks.decide).toHaveBeenCalledWith('plan-1', 'approve', undefined));
  });
});
