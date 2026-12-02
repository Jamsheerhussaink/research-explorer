import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-[4px] px-1.5 py-0.5 text-[11px] font-normal transition-colors hb-mono-half",
  {
    variants: {
      variant: {
        default: "border border-hb-hot text-hb-hot bg-transparent",
        secondary: "border border-transparent bg-hb-raise text-hb-ink",
        outline: "border border-hb-line text-hb-dim bg-transparent",
        muted: "border border-transparent bg-hb-raise/80 text-hb-dim",
      },
    },
    defaultVariants: {
      variant: "outline",
    },
  }
);

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
