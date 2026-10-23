import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/lib/authContext';
import type { UserRole } from '@/config/permissions';
import { usePhoneLayout } from './usePhoneLayout';

/**
 * One route, two layouts of the same feature: the phone screen on a phone, the computer
 * page on a computer. With no computer page, the phone screen is shown centred instead.
 */
export const PhoneOr: React.FC<{ phone: React.ReactNode; desktop?: React.ReactNode; onlyFor?: UserRole[] }> = ({ phone, desktop, onlyFor }) => {
  const { role } = useAuth();
  // onlyFor: a shared page whose phone screen suits only some roles (the rest get the full page).
  const onPhone = usePhoneLayout(role) && (!onlyFor || onlyFor.includes(role));
  // "?desktop=1": the full computer page, for the few things the phone screen leaves out.
  const [search] = useSearchParams();
  if (onPhone && !(desktop && search.get('desktop') === '1')) return <>{phone}</>;
  if (desktop) return <>{desktop}</>;
  return <div className="phone-app-on-desktop max-w-xl mx-auto">{phone}</div>;
};
