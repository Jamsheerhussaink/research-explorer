import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary/10 text-primary font-medium tracking-wide text-[10.5px] uppercase",
        secondary: "border-transparent bg-secondary text-secondary-foreground hover:bg-accent",
        outline: "border-border bg-transparent text-muted-foreground font-medium tracking-wide text-[10.5px] uppercase",
        muted: "border-transparent bg-muted text-muted-foreground font-medium tracking-wide text-[10.5px] uppercase",
      },
    },
    defaultVariants: {
      variant: "secondary",
    },
  }
);

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
