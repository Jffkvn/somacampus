import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
const mocks = vi.hoisted(() => ({ generate: vi.fn(), save: vi.fn(), choices: vi.fn(), curriculum: vi.fn(), subjects: vi.fn(), stage: vi.fn(), resources: vi.fn(), print: vi.fn(), pending: vi.fn(async () => ({})), requestRemoval: vi.fn(async () => undefined), removeResource: vi.fn(async () => undefined), decideRemoval: vi.fn(async () => undefined) }));
const auth = vi.hoisted(() => ({ schoolId: 'school', fullName: 'Sarah', role: 'teacher', user: { id: 'teacher-auth' } }));
vi.mock('../lib/authContext', () => ({ useAuth: () => auth }));
vi.mock('../modules/auth/identity', () => ({ resolveMyEmployeeId: async () => 'teacher' }));
vi.mock('../lib/useSchoolIdentity', () => ({ useSchoolIdentity: () => ({ schoolId: 'school', name: 'Grace School', code: 'GS', status: 'verified', error: null }) }));
vi.mock('../modules/curriculum/teachingCurriculumService', async (original) => {
  const actual = await original<typeof import('../modules/curriculum/teachingCurriculumService')>();
  return { ...actual, teachingCurriculumService: { getTeachingChoices: mocks.choices, getTeachingCurriculum: mocks.curriculum, getCurriculumSubjects: mocks.subjects, getCurriculumStage: mocks.stage } };
});
vi.mock('../modules/teaching/resourceLibraryService', () => ({ resourceLibraryService: { getResources: mocks.resources, getPendingRemovals: mocks.pending, requestRemoval: mocks.requestRemoval, removeResource: mocks.removeResource, decideRemoval: mocks.decideRemoval } }));
vi.mock('../modules/teaching/worksheetService', async (original) => ({ ...await original<typeof import('../modules/teaching/worksheetService')>(), worksheetService: { generate: mocks.generate, save: mocks.save } }));
vi.mock('../modules/teaching/worksheetDomain', async (original) => ({ ...await original<typeof import('../modules/teaching/worksheetDomain')>(), printWorksheet: mocks.print }));
import { WorksheetsPage } from '../modules/teaching/WorksheetsPage';
import { CurriculumExplorerPage } from '../modules/curriculum/CurriculumExplorerPage';
import { worksheetPrintHtml, serializeWorksheet, restoreWorksheet } from '../modules/teaching/worksheetDomain';
import { classYearNumber } from '../modules/curriculum/teachingCurriculumService';
const draft = { title: 'Plants', instructions: 'Read each question.', questions: Array.from({ length: 5 }, (_, i) => ({ prompt: `Plant question ${i + 1}`, answerLines: 2 })), teacherNotes: 'Teacher-only answer guide' };
beforeEach(() => {
  vi.clearAllMocks(); auth.schoolId = 'school'; auth.role = 'teacher'; auth.user = { id: 'teacher-auth' };
  mocks.choices.mockResolvedValue([{ classId: 'year2', className: 'Year 2 Blue', stageLevel: 'Year 2', subjectId: 'science', subjectName: 'Science' }]);
  mocks.resources.mockResolvedValue([]); mocks.generate.mockResolvedValue(draft);
  mocks.save.mockResolvedValue({ id: 'saved', title: 'Plants', stageLevel: 'Year 2', subject: 'Science', author: 'Sarah', tags: [] });
  mocks.curriculum.mockResolvedValue({ frameworkName: 'School Cambridge Primary', versionCode: '1', versionId: 'version', subjectName: 'Science', stageNumber: 2, objectives: [{ id: 'obj', code: '2S.1', title: 'Growing plants', description: 'Explore how plants grow.', isAuthoritative: false, provenanceSource: 'demo' }] });
});
afterEach(cleanup);
const open = () => render(<MemoryRouter><WorksheetsPage /></MemoryRouter>);
async function generate() {
  open(); await waitFor(() => expect(screen.getByLabelText('Teaching level')).toHaveValue('Year 2'));
  fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'Plants' } });
  fireEvent.click(screen.getByRole('button', { name: 'Prepare worksheet' }));
  await screen.findByRole('button', { name: 'Edit question 1' });
}
describe('teacher worksheet workflow', () => {
  it('defaults to the teacher actual class and subject and requests that context', async () => {
    await generate();
    expect(mocks.generate).toHaveBeenCalledWith(expect.objectContaining({ schoolId: 'school', teacherId: 'teacher', classId: 'year2', subjectId: 'science', level: 'Year 2', subject: 'Science', topic: 'Plants' }));
  });
  it('shows provider errors without a fabricated worksheet or enabled print', async () => {
    mocks.generate.mockRejectedValue(new Error('Provider unavailable'));
    open(); await waitFor(() => expect(screen.getByLabelText('Teaching level')).toHaveValue('Year 2'));
    fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'Plants' } }); fireEvent.click(screen.getByRole('button', { name: 'Prepare worksheet' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Provider unavailable');
    expect(screen.queryByRole('button', { name: 'Edit question 1' })).not.toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Print worksheet' })).not.toBeInTheDocument();
  });
  it('requires review, revokes approval after editing, and saves the edited content', async () => {
    await generate();
    expect(screen.getByRole('button', { name: 'Save to resource library' })).toBeDisabled();
    fireEvent.click(screen.getByLabelText('I have reviewed this worksheet'));
    fireEvent.click(screen.getByRole('button', { name: 'Edit question 1' }));
    fireEvent.change(screen.getByLabelText('Question 1'), { target: { value: 'Name a root vegetable.' } });
    expect(screen.getByLabelText('I have reviewed this worksheet')).not.toBeChecked();
    fireEvent.click(screen.getByLabelText('I have reviewed this worksheet')); fireEvent.click(screen.getByRole('button', { name: 'Save to resource library' }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith('school', 'Sarah', expect.objectContaining({ level: 'Year 2' }), expect.objectContaining({ questions: expect.arrayContaining([expect.objectContaining({ prompt: 'Name a root vegetable.' })]) }), true));
  });
  it('prints with the school name and the class, and starting over clears the unsaved draft', async () => {
    await generate();
    fireEvent.click(screen.getByLabelText('I have reviewed this worksheet'));
    fireEvent.click(screen.getByRole('button', { name: 'Print worksheet' }));
    expect(mocks.print).toHaveBeenCalledWith(expect.anything(), 'Year 2', { schoolName: 'Grace School', className: expect.stringMatching(/\S/) }, expect.any(Object));
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    expect(screen.queryByRole('button', { name: 'Edit question 1' })).not.toBeInTheDocument();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it('saves one copy per reviewed version: the button locks until the worksheet changes', async () => {
    await generate();
    fireEvent.click(screen.getByLabelText('I have reviewed this worksheet'));
    fireEvent.click(screen.getByRole('button', { name: 'Save to resource library' }));
    const saved = await screen.findByRole('button', { name: 'Saved' });
    expect(saved).toBeDisabled();
    fireEvent.click(saved);
    expect(mocks.save).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Edit question 1' }));
    fireEvent.change(screen.getByLabelText('Question 1'), { target: { value: 'A changed question.' } });
    expect(screen.getByRole('button', { name: 'Save to resource library' })).toBeInTheDocument();
  });
  it('kindergarten has no AI: the teacher uploads a worksheet she has or writes her own', async () => {
    open(); await waitFor(() => expect(screen.getByLabelText('Teaching level')).toHaveValue('Year 2'));
    fireEvent.change(screen.getByLabelText('Teaching level'), { target: { value: 'Kindergarten' } });
    expect(screen.queryByRole('button', { name: 'Prepare worksheet' })).toBeNull();
    expect(screen.getByLabelText('Worksheet file')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add to library' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Write my own instead' }));
    expect(await screen.findByRole('button', { name: 'Edit question 1' })).toBeInTheDocument();
    expect(mocks.generate).not.toHaveBeenCalled();
  });
  it('sends the whole form: pictures wanted, kinds of question, note, title and learning goal', async () => {
    open(); await waitFor(() => expect(screen.getByLabelText('Teaching level')).toHaveValue('Year 2'));
    fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'Plants' } });
    await waitFor(() => expect(screen.getByLabelText('Learning goal')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Learning goal'), { target: { value: 'obj' } });
    fireEvent.change(screen.getByLabelText('Questions with a picture'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Label the diagram' }));
    fireEvent.change(screen.getByLabelText('Anything else'), { target: { value: 'Use maize and beans' } });
    fireEvent.change(screen.getByLabelText('Title on the sheet'), { target: { value: 'Our plants' } });
    fireEvent.click(screen.getByRole('button', { name: 'Prepare worksheet' }));
    await screen.findByTitle('Worksheet preview');
    expect(mocks.generate).toHaveBeenCalledWith(expect.objectContaining({ figureCount: 2, questionKinds: ['short', 'choices', 'label'],
      note: 'Use maize and beans', title: 'Our plants', objective: '2S.1 Growing plants' }));
  });
  it('blocks approval until a picture the worksheet needs has been added', async () => {
    mocks.generate.mockResolvedValue({ ...draft, questions: [{ prompt: 'Label the plant.', answerLines: 2, answer: 'label', labelCount: 4, imageNeeded: 'Diagram of a flowering plant' }, ...draft.questions.slice(1)] });
    await generate();
    expect(screen.getByLabelText('I have reviewed this worksheet')).toBeDisabled();
    expect(screen.getByText(/Add your picture for question 1/)).toBeInTheDocument();
  });
  it('edits on the sheet: click a question to change it; add, move and remove questions', async () => {
    await generate();
    fireEvent.click(screen.getByRole('button', { name: /Question 2 on the sheet/ }));
    fireEvent.change(screen.getByLabelText('Question 2'), { target: { value: 'Name two seeds.' } });
    expect(screen.getByRole('button', { name: /Question 2 on the sheet/ })).toHaveTextContent('Name two seeds.');
    fireEvent.click(screen.getByRole('button', { name: 'Move question 2 up' }));
    expect(screen.getByRole('button', { name: /Question 1 on the sheet/ })).toHaveTextContent('Name two seeds.');
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[4]);
    expect(screen.queryByRole('button', { name: /Question 5 on the sheet/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add a question' }));
    expect(screen.getByLabelText('Question 5')).toHaveValue('');
    expect(screen.getByLabelText('I have reviewed this worksheet')).toBeDisabled();
  });
  it('redoes one question with AI and keeps the others', async () => {
    await generate();
    mocks.generate.mockResolvedValueOnce({ title: 'x', instructions: 'x', questions: [{ prompt: 'Which part of a plant takes in water?', answerLines: 2, answer: 'choices', choices: ['root', 'leaf', 'flower'] }], teacherNotes: 'root' });
    fireEvent.click(screen.getAllByRole('button', { name: /Redo with AI/ })[2]);
    await waitFor(() => expect(screen.getByRole('button', { name: /Question 3 on the sheet/ })).toHaveTextContent('Which part of a plant takes in water?'));
    expect(mocks.generate).toHaveBeenLastCalledWith(expect.objectContaining({ questionCount: 1, figureCount: 0, questionKinds: ['short'], note: expect.stringContaining('Plant question 3') }));
    expect(screen.getByRole('button', { name: /Question 1 on the sheet/ })).toHaveTextContent('Plant question 1');
  });
  it('shows a draft that missed the requested counts with a note instead of failing', async () => {
    mocks.generate.mockResolvedValue({ ...draft, questions: draft.questions.slice(0, 4) });
    open(); await waitFor(() => expect(screen.getByLabelText('Teaching level')).toHaveValue('Year 2'));
    fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'Plants' } });
    fireEvent.change(screen.getByLabelText('Questions with a picture'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Prepare worksheet' }));
    expect(await screen.findByText(/You asked for 5 questions; this draft has 4\..*You asked for 1 with a picture or diagram; this draft has 0/)).toBeInTheDocument();
  });
  it('reopening a saved worksheet keeps the teacher\'s class, so it prints with the class name', async () => {
    const { serializeWorksheet: ser } = await import('../modules/teaching/worksheetDomain');
    mocks.resources.mockResolvedValue([{ id: 'r1', title: 'Plants', stageLevel: 'Year 2', subject: 'Science', author: 'Sarah', tags: ['topic-worksheet'],
      contentText: ser(draft, { level: 'Year 2', subject: 'Science', topic: 'Plants' }) }]);
    open(); fireEvent.click(await screen.findByRole('button', { name: 'Open and reuse' }));
    await screen.findByRole('button', { name: 'Edit question 1' });
    expect(screen.getByLabelText('Class and subject')).toHaveValue('year2:science');
    expect(screen.queryByLabelText('Class name')).toBeNull();
  });
  it('whole-worksheet controls: one more answer line everywhere, roomier spacing and larger text, kept when saved', async () => {
    mocks.generate.mockResolvedValue({ ...draft, questions: [...draft.questions.slice(0, 4), { prompt: 'Circle one.', answerLines: 2, answer: 'choices', choices: ['a', 'b'] }] });
    await generate();
    fireEvent.click(screen.getByRole('button', { name: 'One more answer line on every question' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit question 1' }));
    expect(screen.getByLabelText('Answer lines 1')).toHaveValue(3);
    fireEvent.change(screen.getByLabelText('Space between questions'), { target: { value: 'roomy' } });
    fireEvent.change(screen.getByLabelText('Text size'), { target: { value: 'large' } });
    expect(screen.getByLabelText('I have reviewed this worksheet')).not.toBeChecked();
    fireEvent.click(screen.getByLabelText('I have reviewed this worksheet'));
    fireEvent.click(screen.getByRole('button', { name: 'Save to resource library' }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalled());
    const saved = mocks.save.mock.calls[0][3];
    expect(saved.layout).toEqual({ spacing: 'roomy', textSize: 'large' });
    expect(saved.questions.slice(0, 4).every((q: { answerLines: number }) => q.answerLines === 3)).toBe(true);
    expect(saved.questions[4].answerLines).toBe(2);
  });
  it('leaves the answer guide out when the teacher does not want one', async () => {
    open(); await waitFor(() => expect(screen.getByLabelText('Teaching level')).toHaveValue('Year 2'));
    fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'Plants' } });
    fireEvent.change(screen.getByLabelText('Answer guide'), { target: { value: 'no' } });
    fireEvent.click(screen.getByRole('button', { name: 'Prepare worksheet' }));
    await screen.findByRole('button', { name: 'Edit question 1' });
    expect(screen.queryByLabelText('Teacher notes')).toBeNull();
  });
  it('prints only escaped pupil content, with no teacher answers or application navigation', () => {
    const html = worksheetPrintHtml({ ...draft, title: '<script>alert(1)</script>', questions: [{ prompt: '<img src=x onerror=alert(1)>', answerLines: 2 }] }, 'Year 2', { schoolName: 'Grace & Sons <School>', className: 'Year 2 Blue' });
    expect(html).toContain('Grace &amp; Sons &lt;School&gt;'); expect(html).toContain('Class: Year 2 Blue');
    expect(() => worksheetPrintHtml(draft, 'Year 2', { schoolName: '', className: 'Year 2 Blue' })).toThrow(/school name/i);
    expect(() => worksheetPrintHtml(draft, 'Year 2', { schoolName: 'Grace School', className: ' ' })).toThrow(/class/i);
    expect(html).toContain('&lt;script&gt;'); expect(html).not.toContain('<script>'); expect(html).not.toContain('<img'); expect(html).not.toContain('Teacher-only answer guide'); expect(html).not.toContain('sidebar');
  });
  it('preserves full edited content and honest topic provenance when reopening', () => {
    const context = { level: 'Kindergarten', subject: 'General learning', topic: 'Counting' };
    const serialized = serializeWorksheet(draft, context);
    expect(serialized).toContain('teacher-entered-topic'); expect(restoreWorksheet(serialized)).toEqual({ context, draft });
    expect(() => restoreWorksheet('ordinary resource text')).toThrow(/not a saved editable worksheet/);
  });
});
describe('school teaching curriculum view', () => {
  const demoStage = { frameworkName: 'School Cambridge Primary', versionCode: '1', subjectName: 'Science', stageNumber: 2, stageNumbers: [1, 2, 3, 4, 5, 6],
    source: null, isOfficial: false, total: 1, document: null,
    groups: [{ code: 'B', name: 'Biology', subStrands: [{ code: 'Bp', name: 'Plants', goals: [{ id: 'obj', code: '2S.1', title: 'Growing plants', description: 'Explore how plants grow.', isAuthoritative: false, metadata: {} }] }] }] };
  it('opens the teacher assigned class and subject with honest demonstration provenance', async () => {
    mocks.subjects.mockResolvedValue([{ subjectId: 'science', subjectName: 'Science' }]);
    mocks.stage.mockResolvedValue(demoStage);
    render(<MemoryRouter><CurriculumExplorerPage /></MemoryRouter>);
    expect(await screen.findByText('Explore how plants grow.')).toBeInTheDocument();
    expect(screen.getByLabelText('Subject')).toHaveValue('science'); expect(screen.getByLabelText('Year')).toHaveValue('2');
    expect(mocks.subjects).toHaveBeenCalledWith('school', 'teacher', false);
    expect(mocks.stage).toHaveBeenCalledWith('school', 'science', 2);
    expect(screen.getByText(/Includes demonstration content, not for official use/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Worksheet' })).toBeInTheDocument();
  });
  it('shows school configuration failure and does not silently choose Cambridge Maths Stage 5', async () => {
    mocks.subjects.mockResolvedValue([{ subjectId: 'science', subjectName: 'Science' }]);
    mocks.stage.mockRejectedValue(new Error('The school has not selected its curriculum yet.'));
    render(<MemoryRouter><CurriculumExplorerPage /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent('The school has not selected its curriculum yet.');
    expect(screen.queryByText('Explore how plants grow.')).not.toBeInTheDocument();
  });
  it('lets leadership browse every subject without teaching links, and names the official source', async () => {
    auth.role = 'principal';
    mocks.subjects.mockResolvedValue([{ subjectId: 'english', subjectName: 'English' }, { subjectId: 'science', subjectName: 'Science' }]);
    mocks.stage.mockResolvedValue({ ...demoStage, subjectName: 'English', stageNumber: 1, isOfficial: true, source: 'Official English framework, version 2.0',
      document: { title: 'Official English framework', storagePath: 'x.pdf' } });
    render(<MemoryRouter><CurriculumExplorerPage /></MemoryRouter>);
    expect(await screen.findByText('Official English framework, version 2.0')).toBeInTheDocument();
    expect(mocks.subjects).toHaveBeenCalledWith('school', 'teacher', true);
    expect(mocks.choices).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Open the official document' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Worksheet' })).not.toBeInTheDocument();
    auth.role = 'teacher';
  });
  it('maps supported school year labels without assuming Kindergarten is a Cambridge stage', () => {
    expect(classYearNumber('Year 2')).toBe(2); expect(classYearNumber('Stage 6')).toBe(6); expect(classYearNumber('Kindergarten')).toBeNull(); expect(classYearNumber('Year 12')).toBeNull();
  });
});

it('lets teachers write a worksheet without AI and blocks approval until every question is filled', async () => {
  open(); await waitFor(() => expect(screen.getByLabelText('Teaching level')).toHaveValue('Year 2'));
  fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'Plants' } });
  fireEvent.click(screen.getByRole('button', { name: 'Write my own instead' }));
  expect(mocks.generate).not.toHaveBeenCalled(); expect(screen.getByLabelText('I have reviewed this worksheet')).toBeDisabled();
  for (let i = 1; i <= 5; i++) { fireEvent.click(screen.getByRole('button', { name: `Edit question ${i}` })); fireEvent.change(screen.getByLabelText(`Question ${i}`), { target: { value: `Explain plant part ${i}.` } }); }
  expect(screen.getByLabelText('I have reviewed this worksheet')).not.toBeDisabled();
});


it('does not show a saved worksheet from the previous school after switching schools', async () => {
  let finishSave!: (value: any) => void;
  mocks.save.mockReturnValue(new Promise((resolve) => { finishSave = resolve; }));
  const view = render(<MemoryRouter><WorksheetsPage /></MemoryRouter>);
  await waitFor(() => expect(screen.getByLabelText('Teaching level')).toHaveValue('Year 2'));
  fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'Plants' } });
  fireEvent.click(screen.getByRole('button', { name: 'Prepare worksheet' })); await screen.findByRole('button', { name: 'Edit question 1' });
  fireEvent.click(screen.getByLabelText('I have reviewed this worksheet')); fireEvent.click(screen.getByRole('button', { name: 'Save to resource library' }));
  auth.schoolId = 'new-school'; view.rerender(<MemoryRouter><WorksheetsPage /></MemoryRouter>);
  await waitFor(() => expect(mocks.choices).toHaveBeenCalledWith('new-school', 'teacher', false));
  await act(async () => { finishSave({ id: 'private-old-school', title: 'Previous school private answers', author: 'Previous staff', stageLevel: 'Year 2', subject: 'Science', tags: [] }); });
  await waitFor(() => expect(screen.queryByText('Previous school private answers')).not.toBeInTheDocument());
  expect(screen.queryByText('Saved to your school resource library.')).not.toBeInTheDocument();
});

it('rejects fractional lengths for manual worksheet creation', async () => {
  open(); await waitFor(() => expect(screen.getByLabelText('Teaching level')).toHaveValue('Year 2'));
  fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'Plants' } });
  fireEvent.change(screen.getByLabelText('Number of questions'), { target: { value: '2.5' } });
  expect(screen.getByRole('button', { name: 'Write my own instead' })).toBeDisabled();
});

it('does not query the staff worksheet library for a parent', async () => {
  auth.role = 'parent'; open();
  expect(screen.getByText('Worksheets are prepared by school teaching staff.')).toBeInTheDocument();
  await waitFor(() => expect(mocks.choices).not.toHaveBeenCalled());
  expect(mocks.resources).not.toHaveBeenCalled();
});
