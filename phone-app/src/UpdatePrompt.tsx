import React from 'react';
import { RefreshCw } from 'lucide-react';
import { applyUpdate } from './pwa';
import { useUpdateReady } from './usePhoneApp';

/** "A new version is ready": shown when an update has downloaded, so no one stays on an old version. */
export const UpdatePrompt: React.FC = () => {
  const ready = useUpdateReady();
  if (!ready) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-4 z-50 mx-auto max-w-md flex items-center gap-3 rounded-2xl bg-ink text-white px-4 py-3 shadow-xl print:hidden"
      style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
    >
      <RefreshCw className="w-5 h-5 shrink-0" aria-hidden="true" />
      <span className="flex-1 text-sm font-semibold">A new version of SomaCampus is ready.</span>
      <button
        type="button"
        onClick={applyUpdate}
        className="min-h-11 rounded-xl bg-white text-ink px-4 text-sm font-bold"
      >
        Refresh
      </button>
    </div>
  );
};
