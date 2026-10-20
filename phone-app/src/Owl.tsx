import React from 'react';

/** The SomaCampus owl as the friendly mascot (blinking eyes, twinkling spark). */
export const Owl: React.FC<{ size?: number; mood?: 'normal' | 'happy'; className?: string }> = ({
  size = 96,
  mood = 'normal',
  className,
}) => (
  <svg className={className} width={size} height={size} viewBox="8 6 104 108" aria-hidden="true">
    <ellipse cx="27" cy="74" rx="9" ry="17" fill="#B9E6D8" stroke="#0F6B6B" strokeWidth="3" />
    <ellipse cx="93" cy="74" rx="9" ry="17" fill="#B9E6D8" stroke="#0F6B6B" strokeWidth="3" />
    <path d="M33 42 L38 19 L55 33 Z M87 42 L82 19 L65 33 Z" fill="#FFFFFF" stroke="#0F6B6B" strokeWidth="3" strokeLinejoin="round" />
    <ellipse cx="60" cy="68" rx="34" ry="36" fill="#FFFFFF" stroke="#0F6B6B" strokeWidth="3" />
    <circle cx="48" cy="58" r="11" fill="#DDF3EC" />
    <circle cx="72" cy="58" r="11" fill="#DDF3EC" />
    {mood === 'happy' ? (
      <path d="M42 60 Q48 52 54 60 M66 60 Q72 52 78 60" stroke="#14323B" strokeWidth="4" fill="none" strokeLinecap="round" />
    ) : (
      <g className="phone-owl-eye">
        <circle cx="49" cy="59" r="4.5" fill="#14323B" />
        <circle cx="71" cy="59" r="4.5" fill="#14323B" />
      </g>
    )}
    <path d="M55 69 L65 69 L60 78 Z" fill="#FFC83D" />
    <path d="M60 99 C56 94 50 93 46 94 L46 84 C50 83 56 84 60 89 C64 84 70 83 74 84 L74 94 C70 93 64 94 60 99 Z" fill="#F26B3A" />
    <path className="phone-owl-spark" d="M100 11 L102.7 17.3 L109 20 L102.7 22.7 L100 29 L97.3 22.7 L91 20 L97.3 17.3 Z" fill="#FFC83D" />
  </svg>
);
