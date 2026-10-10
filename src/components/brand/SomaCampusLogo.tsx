import React from 'react';

export interface SomaCampusLogoProps {
  variant?: 'full' | 'icon' | 'badge' | 'tagline' | 'stacked' | 'wordmark';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  theme?: 'light' | 'dark';
  className?: string;
  alt?: string;
}

const heightMap = {
  sm: 28,
  md: 36,
  lg: 48,
  xl: 64,
};

const aspectRatios: Record<string, number> = {
  badge: 120 / 120, // 1.0
  icon: 120 / 120,  // 1.0
  full: 559.07 / 120, // ~4.659 (horizontal lockup, no tagline)
  tagline: 520.08 / 120, // ~4.334 (horizontal lockup with "Teach. Manage. Grow.")
  stacked: 358.49 / 232.5, // ~1.542 (stacked lockup with tagline)
  wordmark: 411.07 / 63, // ~6.525
};

export const SomaCampusLogo: React.FC<SomaCampusLogoProps> = ({
  variant = 'full',
  size = 'md',
  theme = 'light',
  className = '',
  alt,
}) => {
  const isDark = theme === 'dark';
  const height = heightMap[size] || 36;
  const ratio = aspectRatios[variant] || aspectRatios.full;
  const width = Math.round(height * ratio);

  let assetPath = '';
  let defaultAlt = 'SomaCampus';

  if (variant === 'icon' || variant === 'badge') {
    assetPath = isDark
      ? '/brand/somacampus/svg/badge/somacampus_badge_reversed.svg'
      : '/brand/somacampus/svg/badge/somacampus_badge_color.svg';
    defaultAlt = 'SomaCampus Owl Badge';
  } else if (variant === 'tagline') {
    assetPath = isDark
      ? '/brand/somacampus/svg/lockups/somacampus_horizontal_tagline_reversed.svg'
      : '/brand/somacampus/svg/lockups/somacampus_horizontal_tagline_color.svg';
    defaultAlt = 'SomaCampus — Teach. Manage. Grow.';
  } else if (variant === 'stacked') {
    assetPath = isDark
      ? '/brand/somacampus/svg/lockups/somacampus_stacked_tagline_reversed.svg'
      : '/brand/somacampus/svg/lockups/somacampus_stacked_tagline_color.svg';
    defaultAlt = 'SomaCampus — Teach. Manage. Grow.';
  } else if (variant === 'wordmark') {
    assetPath = isDark
      ? '/brand/somacampus/svg/lockups/somacampus_wordmark_reversed.svg'
      : '/brand/somacampus/svg/lockups/somacampus_wordmark_color.svg';
    defaultAlt = 'SomaCampus Wordmark';
  } else {
    // Default 'full': Horizontal lockup without tagline (best for tight sidebars and headers)
    assetPath = isDark
      ? '/brand/somacampus/svg/lockups/somacampus_horizontal_reversed.svg'
      : '/brand/somacampus/svg/lockups/somacampus_horizontal_color.svg';
    defaultAlt = 'SomaCampus';
  }

  return (
    <div className={`inline-flex items-center select-none ${className}`}>
      <img
        src={assetPath}
        alt={alt || defaultAlt}
        height={height}
        width={width}
        style={{ height: `${height}px`, width: `${width}px` }}
        className="object-contain shrink-0"
        loading="eager"
        decoding="async"
      />
    </div>
  );
};
