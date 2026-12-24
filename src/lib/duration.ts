const pad = (n: number) => String(n).padStart(2, "0");

/** "0:45", "12:30" or "1:05:00". */
export function formatDuration(seconds: number): string {
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** Reads "1:30", "1:05:00" or a plain number in `unit` seconds. Null for an empty text, undefined for a wrong one. */
export function parseDuration(text: string, unit: 1 | 60): number | null | undefined {
  const clean = text.trim().replace(",", ".");
  if (clean === "") return null;
  if (/^\d+(\.\d+)?$/.test(clean)) return Math.round(Number(clean) * unit);
  const parts = /^(?:(\d+):)?(\d{1,3}):(\d{1,2})$/.exec(clean);
  if (!parts || Number(parts[3]) > 59) return undefined;
  return Number(parts[1] ?? 0) * 3600 + Number(parts[2]) * 60 + Number(parts[3]);
}

/** Reads a number written with a dot or a comma. Null for an empty text, undefined for a wrong one. */
export function parseDecimal(text: string): number | null | undefined {
  const clean = text.trim().replace(",", ".");
  if (clean === "") return null;
  return /^(\d+\.?\d*|\.\d+)$/.test(clean) ? Number(clean) : undefined;
}
