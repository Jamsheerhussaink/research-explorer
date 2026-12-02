import * as React from "react";
import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(
  ({ className, ...props }, ref) => (
    <textarea
      className={cn(
        "flex min-h-[84px] w-full rounded-[6px] border border-hb-line bg-hb-field px-3 py-2 text-[13px] text-hb-ink leading-relaxed transition-colors placeholder:text-hb-dim focus-visible:outline-none focus-visible:border-hb-hot disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      ref={ref}
      {...props}
    />
  )
);
Textarea.displayName = "Textarea";

export { Textarea };
