import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OfflineStrip } from '../src/OfflineStrip';
import { InstallCard } from '../src/InstallCard';
import { UpdatePrompt } from '../src/UpdatePrompt';

const setOnline = (online: boolean) => {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => online });
  window.dispatchEvent(new Event(online ? 'online' : 'offline'));
};

const setPhone = ({ touch, iphone }: { touch: boolean; iphone: boolean }) => {
  window.matchMedia = vi.fn((query: string) => ({
    matches: query === '(pointer: coarse)' ? touch : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
  Object.defineProperty(window.navigator, 'userAgent', {
    configurable: true,
    get: () => (iphone ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' : 'Mozilla/5.0 (Linux; Android 14; SM-A145F)'),
  });
};

describe('no-signal strip', () => {
  afterEach(() => setOnline(true));

  it('appears when the signal goes and disappears when it comes back', () => {
    render(<OfflineStrip />);
    expect(screen.queryByRole('status')).toBeNull();
    act(() => setOnline(false));
    expect(screen.getByRole('status')).toHaveTextContent('No signal. You are seeing what was loaded earlier; saving needs a connection.');
    act(() => setOnline(true));
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('install card', () => {
  beforeEach(() => window.localStorage.clear());

  it('is not shown on a computer', () => {
    setPhone({ touch: false, iphone: false });
    const { container } = render(<InstallCard />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the three iPhone steps on an iPhone', () => {
    setPhone({ touch: true, iphone: true });
    render(<InstallCard />);
    expect(screen.getByText('Add SomaCampus to your home screen')).toBeInTheDocument();
    expect(screen.getByText(/Add to Home Screen/)).toBeInTheDocument();
    expect(screen.getByText(/Open SomaCampus from the new icon/)).toBeInTheDocument();
  });

  it('on an Android phone without the browser offer, Install shows the menu steps', () => {
    setPhone({ touch: true, iphone: false });
    render(<InstallCard />);
    fireEvent.click(screen.getByRole('button', { name: /Install/ }));
    expect(screen.getByText(/Install app/)).toBeInTheDocument();
  });

  it('"Not now" hides it and remembers that on this phone', () => {
    setPhone({ touch: true, iphone: false });
    const first = render(<InstallCard />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Not now' })[0]);
    expect(first.container).toBeEmptyDOMElement();
    first.unmount();
    const second = render(<InstallCard />);
    expect(second.container).toBeEmptyDOMElement();
  });
});

describe('new version prompt', () => {
  it('stays hidden until a new version has downloaded', () => {
    const { container } = render(<UpdatePrompt />);
    expect(container).toBeEmptyDOMElement();
  });
});
