import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone = "gold" | "rose" | "ink" | "muted";

const TONES: Record<BadgeTone, string> = {
  gold: "bg-gold-soft/50 text-ink",
  rose: "bg-blush text-rose-deep",
  ink: "bg-ink text-bone",
  muted: "bg-cream text-ink-soft",
};

export function Badge({
  children,
  tone = "muted",
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-3 py-1 text-[0.625rem] tracking-[0.16em] uppercase",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
