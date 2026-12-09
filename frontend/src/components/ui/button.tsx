import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nexora-brightBlue disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'nexora-cta-btn px-5 py-2.5 text-white',
        cyan: 'bg-nexora-blue/20 text-nexora-brightBlue border border-nexora-blue/45 hover:bg-nexora-blue/30 hover:border-nexora-brightBlue/60 px-4 py-2.5',
        glass:
          'bg-[#0D265C]/65 text-white border border-blue-400/35 hover:border-blue-300/60 hover:bg-[#13357D]/75 px-4 py-2.5 shadow-[0_8px_24px_-10px_rgba(37,99,235,0.45)]',
        outline:
          'bg-[#040B1D]/85 text-white border border-blue-300/25 hover:border-blue-300/50 hover:bg-[#091636] px-4 py-2.5',
        ghost:
          'text-nexora-textSecondary hover:text-white hover:bg-blue-500/10 px-3.5 py-2',
        danger:
          'bg-rose-500/15 text-rose-200 border border-rose-500/40 hover:bg-rose-500/25 px-4 py-2.5',
      },
      size: {
        default: 'h-10',
        sm: 'h-8 px-3.5 text-xs',
        lg: 'h-11 px-6 text-sm',
        icon: 'h-9 w-9 p-0',
      },
    },
    defaultVariants: {
      variant: 'outline',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';
