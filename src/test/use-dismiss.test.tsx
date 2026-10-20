import { useRef, useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useDismiss } from '../lib/useDismiss';

const Menu = () => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), ref);
  return (
    <div>
      <p>Somewhere else on the page</p>
      <div ref={ref}>
        <button onClick={() => setOpen(!open)}>Account</button>
        {open && <a href="#x">Sign out</a>}
      </div>
    </div>
  );
};

describe('menus close the standard way', () => {
  it('closes when you tap anywhere outside it', () => {
    render(<Menu />);
    fireEvent.click(screen.getByText('Account'));
    expect(screen.getByText('Sign out')).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByText('Somewhere else on the page'));
    expect(screen.queryByText('Sign out')).toBeNull();
  });

  it('stays open when you tap inside it', () => {
    render(<Menu />);
    fireEvent.click(screen.getByText('Account'));
    fireEvent.pointerDown(screen.getByText('Sign out'));
    expect(screen.getByText('Sign out')).toBeInTheDocument();
  });

  it('closes with Escape', () => {
    render(<Menu />);
    fireEvent.click(screen.getByText('Account'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText('Sign out')).toBeNull();
  });

  it('the same button still opens and closes it', () => {
    render(<Menu />);
    const button = screen.getByText('Account');
    fireEvent.pointerDown(button);
    fireEvent.click(button);
    expect(screen.getByText('Sign out')).toBeInTheDocument();
    fireEvent.pointerDown(button);
    fireEvent.click(button);
    expect(screen.queryByText('Sign out')).toBeNull();
  });
});
