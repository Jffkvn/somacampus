import React from 'react';
import { useAuth } from '@/lib/authContext';
import { usePhoneLayout } from './usePhoneLayout';

/**
 * One route, two layouts of the same feature: the phone screen on a phone, the computer
 * page on a computer. With no computer page, the phone screen is shown centred instead.
 */
export const PhoneOr: React.FC<{ phone: React.ReactNode; desktop?: React.ReactNode }> = ({ phone, desktop }) => {
  const { role } = useAuth();
  const onPhone = usePhoneLayout(role);
  if (onPhone) return <>{phone}</>;
  if (desktop) return <>{desktop}</>;
  return <div className="phone-app-on-desktop max-w-xl mx-auto">{phone}</div>;
};
