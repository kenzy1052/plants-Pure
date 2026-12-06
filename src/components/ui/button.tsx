import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group/btn relative inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full font-sans font-semibold tracking-[0.005em] transition-[background-color,color,border-color,transform,box-shadow] duration-[var(--duration-standard)] ease-[var(--ease-standard)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary",
        pepper: "bg-btn-red text-white hover:bg-btn-red-hover active:bg-btn-red-active focus-visible:ring-btn-red",
        lime: "bg-sage-strong text-forest hover:bg-sage",
        sage: "bg-sage text-forest hover:bg-sage-strong",
        // Secondary action: understated outline, clearly distinct from the filled primary.
        outline:
          "border border-input bg-transparent text-foreground hover:border-foreground hover:bg-hover active:bg-pressed",
        glass: "border border-border bg-surface/80 text-foreground hover:bg-surface",
        inverse: "bg-paper text-ink hover:bg-night hover:text-night-foreground",
        secondary:
          "border border-input bg-transparent text-foreground hover:border-foreground hover:bg-hover active:bg-pressed",
        ghost: "text-foreground hover:bg-hover active:bg-pressed",
        // Editorial text action: no surface, underline draws on hover.
        text: "h-auto min-h-0 rounded-none px-0 py-1 text-foreground link-line hover:text-brand active:scale-100",
        destructive: "bg-destructive text-destructive-foreground hover:opacity-90",
        link: "rounded-none px-0 text-foreground link-line hover:bg-transparent",
      },
      size: {
        default: "h-11 px-6 text-[0.9375rem]",
        sm: "h-9 px-4 text-sm",
        lg: "h-14 px-8 text-base",
        icon: "h-11 w-11",
        "icon-sm": "h-9 w-9",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
