import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnline } from './usePhoneApp';

/** A clear strip when the phone has no signal. Saving still needs a connection in this version. */
export const OfflineStrip: React.FC = () => {
  const online = useOnline();
  if (online) return null;
  return (
    <div
      role="status"
      className="sticky top-0 z-40 flex items-center justify-center gap-2 bg-warning-tint text-warning-text px-4 py-2 text-sm font-semibold print:hidden"
    >
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>No signal. You are seeing what was loaded earlier; saving needs a connection.</span>
    </div>
  );
};
