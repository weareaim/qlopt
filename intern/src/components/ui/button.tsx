import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-control)] text-[14px] font-semibold transition-[color,background-color,border-color,transform] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-on-accent hover:bg-primary-hover active:bg-primary-hover",
        secondary:
          "border border-line-strong bg-surface text-primary hover:border-primary/40 hover:bg-primary-tint/60",
        ghost: "text-foreground hover:bg-primary-tint/60",
        quiet: "font-medium text-muted hover:bg-primary-tint/40 hover:text-foreground",
        danger: "border border-bad/30 bg-surface text-bad hover:bg-bad-tint",
      },
      size: {
        sm: "h-9 px-3 text-[13.5px]",
        md: "h-10 px-4",
        lg: "h-12 px-5 text-[15px]",
        icon: "size-10",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    // A button only submits a form when it says so (type="submit"); others never send a form by accident.
    const type = asChild ? props.type : (props.type ?? "button");
    return (
      <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} type={type} />
    );
  },
);
Button.displayName = "Button";

export { buttonVariants };
