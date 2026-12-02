import React from 'react';

type BadgeVariant = 'success' | 'warning' | 'danger' | 'neutral' | 'admin';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
  showDot?: boolean;
}

// Status is carried by the word and a coloured hairline/dot, not a pastel fill.
// Colours follow docs/design/DESIGN_DIRECTION.md (ok / warn / bad / Rotary blue).
const variants: Record<BadgeVariant, string> = {
  success: 'text-[#1F6B4A] border-[#1F6B4A]/40 dark:text-[#6FCB9F] dark:border-[#6FCB9F]/40',
  warning: 'text-[#8A5A00] border-[#8A5A00]/40 dark:text-[#E5B25D] dark:border-[#E5B25D]/40',
  danger: 'text-[#A3202E] border-[#A3202E]/40 dark:text-[#F08A94] dark:border-[#F08A94]/40',
  neutral: 'text-[#44506A] border-[#101D34]/20 dark:text-[#B6BDCB] dark:border-[#EDE7D8]/20',
  admin: 'text-[#17458F] border-[#17458F]/40 dark:text-[#8DB4F0] dark:border-[#8DB4F0]/40',
};

const dotColors: Record<BadgeVariant, string> = {
  success: 'bg-[#1F6B4A] dark:bg-[#6FCB9F]',
  warning: 'bg-[#8A5A00] dark:bg-[#E5B25D]',
  danger: 'bg-[#A3202E] dark:bg-[#F08A94]',
  neutral: 'bg-[#44506A] dark:bg-[#B6BDCB]',
  admin: 'bg-[#17458F] dark:bg-[#8DB4F0]',
};

export function Badge({ children, variant = 'neutral', className = '', showDot = false }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border bg-transparent text-xs font-semibold transition-colors ${variants[variant]} ${className}`}
    >
      {showDot && (
        <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${dotColors[variant]}`}></span>
      )}
      {children}
    </span>
  );
}
