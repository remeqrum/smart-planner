export function EmptyState({ text }: { text: string }) {
  return (
    <p className="rounded-clay border-2 border-dashed border-line-soft bg-canvas/50 px-4 py-3 text-sm text-ink-muted">
      {text}
    </p>
  );
}
