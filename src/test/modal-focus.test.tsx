import { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Modal } from '../components/ui/Modal';

/** A form in a dialog, written the way pages usually write it: a new onClose on every render. */
function TitleForm() {
  const [title, setTitle] = useState('');
  const [open, setOpen] = useState(true);
  return (
    <Modal isOpen={open} onClose={() => setOpen(false)} title="New term plan">
      <label>Plan title<input aria-label="Plan title" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label>Notes<textarea aria-label="Notes" /></label>
    </Modal>
  );
}

describe('dialogs keep the cursor where the teacher is typing', () => {
  it('starts in the first field and stays there while typing letter by letter', async () => {
    render(<TitleForm />);
    const input = await screen.findByLabelText('Plan title');
    expect(document.activeElement).toBe(input);
    let typed = '';
    for (const letter of 'Year 3 Science') {
      typed += letter;
      await act(async () => { fireEvent.change(input, { target: { value: typed } }); });
      expect(document.activeElement).toBe(input);
    }
    expect((input as HTMLInputElement).value).toBe('Year 3 Science');
  });

  it('still closes with Escape', async () => {
    render(<TitleForm />);
    await screen.findByLabelText('Plan title');
    await act(async () => { fireEvent.keyDown(document, { key: 'Escape' }); });
    await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
    expect(screen.queryByLabelText('Plan title')).toBeNull();
  });
});
