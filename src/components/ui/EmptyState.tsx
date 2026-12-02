import React from 'react';
import { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  actionIcon?: LucideIcon;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  actionIcon: ActionIcon,
  className = '',
}) => {
  return (
    <div className={`px-6 py-10 sm:px-10 sm:py-12 text-center flex flex-col items-center justify-center rounded-[6px] border border-dashed border-[#101D34]/20 dark:border-[#EDE7D8]/20 bg-transparent font-anthropic ${className}`}>
      <Icon size={28} aria-hidden="true" className="stroke-[1.5] text-[#44506A] dark:text-[#B6BDCB] mb-4" />

      <h3 className="text-lg sm:text-xl font-semibold font-anthropicSerif text-[#101D34] dark:text-[#EDE7D8] mb-1.5">
        {title}
      </h3>

      <p className="text-sm text-[#44506A] dark:text-[#B6BDCB] max-w-md mx-auto leading-relaxed mb-5">
        {description}
      </p>

      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="btn-civic-primary px-4 py-2.5 text-xs font-title font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer"
        >
          {ActionIcon && <ActionIcon size={14} />}
          {actionLabel}
        </button>
      )}
    </div>
  );
};
