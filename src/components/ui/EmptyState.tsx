import React from 'react';
import { cn } from '../../utils/cn';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actions?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actions,
  className,
}) => {
  return (
    <div className={cn('py-12 px-6 text-center max-w-md mx-auto space-y-3', className)}>
      <div className="w-12 h-12 rounded-full bg-pastel-aqua text-pastel-on-aqua flex items-center justify-center mx-auto">
        {icon}
      </div>
      <h3 className="text-base font-bold text-content-primary">{title}</h3>
      <p className="text-xs text-content-muted leading-relaxed">{description}</p>
      {actions && <div className="pt-2 flex flex-wrap justify-center gap-2.5">{actions}</div>}
    </div>
  );
};
