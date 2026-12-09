/** Lowercases and folds ё to е so search ignores case and that letter. */
export function normalizeForSearch(text: string): string {
  return text.toLocaleLowerCase().replaceAll("ё", "е").trim();
}

/** True when every word of the query occurs in one of the texts. */
export function matchesQuery(query: string, ...texts: string[]): boolean {
  const words = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  const haystack = normalizeForSearch(texts.join(" "));
  return words.every((w) => haystack.includes(w));
}
