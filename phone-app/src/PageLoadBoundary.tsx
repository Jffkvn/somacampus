import React, { Suspense } from 'react';
import { LoadingState } from '@/components/ui/LoadingState';

interface State {
  failed: boolean;
}

/**
 * Pages download when first opened. Without signal, a page never opened before cannot
 * download; say so plainly instead of showing a blank screen.
 */
class PageLoadError extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    console.error('SomaCampus: a page could not open.', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="max-w-md mx-auto mt-10 rounded-2xl border border-line bg-white p-6 text-center space-y-3">
        <p className="text-lg font-semibold text-ink">This page could not open</p>
        <p className="text-sm text-text-muted">
          {navigator.onLine
            ? 'Something went wrong while opening it. Try again.'
            : 'There is no signal. Pages you have not opened before need a connection the first time.'}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-11 rounded-xl bg-primary text-white px-5 text-sm font-bold"
        >
          Try again
        </button>
      </div>
    );
  }
}

export const PageLoadBoundary: React.FC<{ children: React.ReactNode; resetKey: string; fallback?: React.ReactNode }> = ({ children, resetKey, fallback }) => (
  <PageLoadError key={resetKey}>
    <Suspense fallback={fallback ?? <LoadingState label="Opening..." />}>{children}</Suspense>
  </PageLoadError>
);
