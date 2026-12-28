import React from 'react';
import { ChildProfile } from '../types/dashboard';

interface ChildAvatarProps {
  child?: ChildProfile | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ChildAvatarProps['size']>, { img: string; text: string }> = {
  xs: { img: 'w-4 h-4', text: 'text-xs' },
  sm: { img: 'w-5 h-5', text: 'text-sm' },
  md: { img: 'w-7 h-7', text: 'text-xl' },
  lg: { img: 'w-11 h-11', text: 'text-2xl' },
};

export const ChildAvatar: React.FC<ChildAvatarProps> = ({
  child,
  size = 'sm',
  className = '',
}) => {
  if (!child) return null;
  const sz = SIZE_CLASSES[size];

  if (child.avatarUrl) {
    return (
      <img
        src={child.avatarUrl}
        alt={child.name}
        className={`${sz.img} rounded-full object-contain bg-white/90 shrink-0 ${className}`}
      />
    );
  }

  return (
    <span className={`${sz.text} leading-none shrink-0 ${className}`}>
      {child.emoji}
    </span>
  );
};
