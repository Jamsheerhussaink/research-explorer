import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] text-[13px] font-normal transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hb-hot disabled:pointer-events-none disabled:opacity-45",
  {
    variants: {
      variant: {
        default: "bg-hb-ink text-hb-bg hover:bg-hb-hot hover:text-hb-bg",
        outline: "bg-hb-raise text-hb-ink hover:bg-hb-line border border-hb-line/80",
        secondary: "bg-hb-raise text-hb-ink hover:bg-hb-line",
        ghost: "text-hb-dim hover:text-hb-ink hover:bg-hb-raise",
        link: "text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot hover:decoration-hb-hot text-[13px] p-0 h-auto",
      },
      size: {
        default: "h-8 px-3.5",
        sm: "h-7 px-2.5 text-[12px]",
        lg: "h-9 px-4 text-[13px]",
        icon: "h-8 w-8 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
