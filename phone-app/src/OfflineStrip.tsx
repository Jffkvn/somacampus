import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnline } from './usePhoneApp';

/** A clear strip when the phone has no signal. Teachers can still save the register and lesson records. */
export const OfflineStrip: React.FC<{ staff?: boolean; inline?: boolean }> = ({ staff = false, inline = false }) => {
  const online = useOnline();
  if (online) return null;
  return (
    <div
      role="status"
      className={`${inline ? '' : 'sticky top-0 z-40 '}flex items-center justify-center gap-2 bg-warning-tint text-warning-text px-4 py-2 text-sm font-semibold print:hidden`}
    >
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{staff ? 'No signal. Registers and lesson records save on this phone and send later; other saving needs a connection.' : 'No signal. You are seeing what was loaded earlier; saving needs a connection.'}</span>
    </div>
  );
};
