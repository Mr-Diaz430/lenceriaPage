import type { ReactNode } from "react";

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-dashed border-line bg-white/50 px-6 py-14 text-center">
      <p className="font-display text-2xl text-ink">{title}</p>
      {description ? <p className="mx-auto mt-2 max-w-sm text-sm text-ink-soft">{description}</p> : null}
      {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
    </div>
  );
}
