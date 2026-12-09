import * as React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'flex h-10 w-full rounded-xl border border-blue-400/25 bg-[#040C22]/90 px-3.5 py-2 text-sm text-white placeholder:text-nexora-textMuted focus-visible:outline-none focus-visible:border-nexora-brightBlue focus-visible:ring-1 focus-visible:ring-nexora-blue disabled:cursor-not-allowed disabled:opacity-50 transition-colors',
      className,
    )}
    {...props}
  />
));
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex min-h-[90px] w-full rounded-xl border border-blue-400/25 bg-[#040C22]/90 px-3.5 py-2.5 text-sm text-white placeholder:text-nexora-textMuted focus-visible:outline-none focus-visible:border-nexora-brightBlue focus-visible:ring-1 focus-visible:ring-nexora-blue disabled:cursor-not-allowed disabled:opacity-50 transition-colors',
      className,
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'flex h-10 w-full rounded-xl border border-blue-400/25 bg-[#050E26] px-3 py-2 text-sm text-white focus-visible:outline-none focus-visible:border-nexora-brightBlue focus-visible:ring-1 focus-visible:ring-nexora-blue disabled:cursor-not-allowed disabled:opacity-50 transition-colors',
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = 'Select';
