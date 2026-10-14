/** Library clean-up: a teacher asks with a reason, leadership decides. Nothing is hard-deleted. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ request: vi.fn(), remove: vi.fn(), decide: vi.fn() }));
vi.mock('../modules/teaching/resourceLibraryService', () => ({ resourceLibraryService: {
  requestRemoval: mocks.request, removeResource: mocks.remove, decideRemoval: mocks.decide } }));

import { ResourceRemovalControls } from '../modules/teaching/ResourceRemovalControls';

const changed = vi.fn();
const pending = { id: 'req-1', resourceId: 'res-1', reason: 'Saved twice by mistake', requestedAt: '' };
beforeEach(() => { vi.clearAllMocks(); for (const m of [mocks.request, mocks.remove, mocks.decide]) m.mockResolvedValue(undefined); });

describe('resource removal controls', () => {
  it('a teacher must give a reason, then sends a request rather than removing', async () => {
    render(<ResourceRemovalControls resourceId="res-1" title="Counting" leadership={false} onChanged={changed} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ask to remove' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText('Give a reason first.')).toBeInTheDocument();
    expect(mocks.request).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Reason for removing Counting'), { target: { value: 'Saved twice by mistake' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith('res-1', 'Saved twice by mistake'));
    expect(mocks.remove).not.toHaveBeenCalled();
    await waitFor(() => expect(changed).toHaveBeenCalled());
  });

  it('a teacher sees a pending request with no decision buttons', () => {
    render(<ResourceRemovalControls resourceId="res-1" title="Counting" leadership={false} pending={pending} onChanged={changed} />);
    expect(screen.getByText(/Removal requested: Saved twice by mistake/)).toBeInTheDocument();
    expect(screen.getByText(/Waiting for school leadership/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove from library' })).toBeNull();
  });

  it('leadership decides a pending request either way', async () => {
    const view = render(<ResourceRemovalControls resourceId="res-1" title="Counting" leadership pending={pending} onChanged={changed} />);
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(mocks.decide).toHaveBeenCalledWith('req-1', 'keep'));
    view.unmount();
    render(<ResourceRemovalControls resourceId="res-1" title="Counting" leadership pending={pending} onChanged={changed} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove from library' }));
    await waitFor(() => expect(mocks.decide).toHaveBeenCalledWith('req-1', 'remove'));
  });

  it('leadership removes directly, still with a reason, and a failure is shown', async () => {
    mocks.remove.mockRejectedValue(new Error('The resource could not be removed: denied'));
    render(<ResourceRemovalControls resourceId="res-1" title="Counting" leadership onChanged={changed} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    fireEvent.change(screen.getByLabelText('Reason for removing Counting'), { target: { value: 'Out of date' } });
    fireEvent.click(screen.getByRole('button', { name: 'Remove from library' }));
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith('res-1', 'Out of date'));
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be removed/);
    expect(changed).not.toHaveBeenCalled();
  });
});
