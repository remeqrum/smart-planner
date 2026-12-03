/** Fields every stored record has. */
export interface BaseRecord {
  id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export function newId(): string {
  return crypto.randomUUID();
}

/** Current time as a UTC ISO 8601 string. */
export function nowUtc(): string {
  return new Date().toISOString();
}
