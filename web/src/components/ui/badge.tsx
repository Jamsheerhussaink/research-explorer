import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground font-mono uppercase tracking-wider text-[10px] font-bold",
        secondary: "border-transparent bg-secondary text-secondary-foreground hover:bg-accent",
        outline: "border-border text-foreground font-mono uppercase tracking-wider text-[10px]",
        muted: "border-border/70 bg-muted/60 text-muted-foreground font-mono uppercase tracking-wider text-[10px]",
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
