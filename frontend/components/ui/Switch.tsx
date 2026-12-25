'use client';

import * as SwitchPrimitive from '@radix-ui/react-switch';
import * as React from 'react';

const Switch = React.forwardRef<
    React.ElementRef<typeof SwitchPrimitive.Root>,
    React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>
>(({className = '', ...props}, ref) => (
    <SwitchPrimitive.Root
        ref={ref}
        className={`relative h-6 w-11 shrink-0 rounded-full border border-hairline bg-surface-strong transition-colors
      data-[state=checked]:border-primary data-[state=checked]:bg-primary
      dark:border-white/20 dark:bg-white/15 dark:data-[state=checked]:border-lime dark:data-[state=checked]:bg-lime
      before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-['']
      focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary
      focus-visible:ring-offset-2
      disabled:cursor-not-allowed disabled:opacity-50
      ${className}`}
        {...props}
    >
        <SwitchPrimitive.Thumb
            className="block h-4 w-4 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px] dark:data-[state=checked]:bg-ink"
        />
    </SwitchPrimitive.Root>
));

Switch.displayName = SwitchPrimitive.Root.displayName;

export {Switch};