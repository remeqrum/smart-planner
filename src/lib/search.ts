/** Lowercases and drops accents (ё becomes е, č becomes c), so search does not depend on them. */
export function normalizeForSearch(text: string): string {
  return text
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/** True when every word of the query occurs in one of the texts. */
export function matchesQuery(query: string, ...texts: string[]): boolean {
  const words = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  const haystack = normalizeForSearch(texts.join(" "));
  return words.every((w) => haystack.includes(w));
}
