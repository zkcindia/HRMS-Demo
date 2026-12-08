import React from 'react';

export const ZKC_LOGO_SRC =
  '/assets/aistudio/WhatsApp_Image_2025-07-09_at_10.01.48_PM_f5d076f6.jpeg';

export type ZkcLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface ZkcLogoProps {
  size?: ZkcLogoSize;
  surface?: 'dark' | 'light';
  className?: string;
  imgClassName?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<ZkcLogoSize, string> = {
  xs: 'h-6',
  sm: 'h-8',
  md: 'h-11',
  lg: 'h-16',
  xl: 'h-24',
};

const CONTAINER_PADDING: Record<ZkcLogoSize, string> = {
  xs: 'px-1 py-0.5 rounded',
  sm: 'px-1.5 py-0.5 rounded-md',
  md: 'px-2 py-1 rounded-lg',
  lg: 'px-3 py-1.5 rounded-xl',
  xl: 'px-4 py-2 rounded-2xl',
};

/**
 * Official ZKC INDIA corporate logo component.
 * Uses the exact uploaded original logo asset with strict aspect-ratio preservation
 * (object-contain, zero cropping, zero distortion, zero recoloring).
 */
export const ZkcLogo: React.FC<ZkcLogoProps> = ({
  size = 'sm',
  surface = 'light',
  className = '',
  imgClassName = '',
  alt = 'ZKC INDIA Official Logo',
}) => {
  const surfaceClasses =
    surface === 'dark'
      ? 'bg-white shadow-sm ring-1 ring-white/15'
      : 'bg-white border border-slate-200/80 dark:border-slate-700/60 shadow-xs';

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none ${surfaceClasses} ${CONTAINER_PADDING[size]} ${className}`}
    >
      <img
        src={ZKC_LOGO_SRC}
        alt={alt}
        loading="eager"
        decoding="async"
        className={`${SIZE_CLASSES[size]} w-auto max-w-full object-contain block ${imgClassName}`}
      />
    </span>
  );
};
