import React from 'react';
import { cn } from '../../utils/cn';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'card' | 'secondary' | 'subtle';
  interactive?: boolean;
}

export const Card: React.FC<CardProps> = ({
  variant = 'card',
  interactive = false,
  className,
  children,
  ...props
}) => {
  const variantClasses = {
    card: 'bg-surface-card border border-surface-border/70 shadow-card',
    secondary: 'bg-surface-secondary border border-surface-border',
    subtle: 'bg-surface-secondary/60 border border-surface-border/70',
  }[variant];

  return (
    <div
      className={cn(
        'rounded-card transition-colors duration-150',
        variantClasses,
        interactive && 'hover:border-accent-primary/45 hover:bg-surface-hover/25',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};
