import type { NutritionProfile, TargetValues } from "../lib/nutrition";
import type { Target } from "../lib/nutritionStats";
import { notifyChange } from "./changes";
import { getDb, type DbStatement } from "./db";
import { newId, nowUtc } from "./records";
import { putRow, setDeleted } from "./statements";

/** There is only one profile. */
const PROFILE_ID = "0b0d7000-0000-4000-8000-000000000001";
const VALUES = ["calories", "protein", "fat", "carbs", "fiber", "sugar", "salt", "water"] as const;

export interface StoredProfile extends NutritionProfile {
  /** When a suggested target was declined the last time. */
  declinedDate: string | null;
}

async function run(...statements: DbStatement[]): Promise<void> {
  const db = await getDb();
  await db.transaction(statements);
  notifyChange("nutritionTargets");
}

export const targetsRepository = {
  /** The height is the last one measured. The profile's own is used while there are no measurements of it. */
  async getProfile(): Promise<StoredProfile | null> {
    const db = await getDb();
    const rows = await db.select<StoredProfile>(
      `SELECT sex, birth_date AS birthDate, activity, goal, pace, declined_date AS declinedDate,
        COALESCE((SELECT value FROM body_measurements WHERE type = 'height' AND deleted_at IS NULL ORDER BY date DESC LIMIT 1), height) AS height
        FROM nutrition_profile WHERE id = $1 AND deleted_at IS NULL`,
      [PROFILE_ID],
    );
    return rows[0] ?? null;
  },

  async saveProfile(p: NutritionProfile): Promise<void> {
    await run(putRow("nutrition_profile", { id: PROFILE_ID, sex: p.sex, birth_date: p.birthDate, height: p.height, activity: p.activity, goal: p.goal, pace: p.pace }));
  },

  /** The next suggestion comes later. Null takes it back. */
  async setDeclined(date: string | null): Promise<void> {
    await run({ sql: "UPDATE nutrition_profile SET declined_date = $1, updated_at = $2 WHERE id = $3", params: [date, nowUtc(), PROFILE_ID] });
  },

  /** All targets, the oldest first. */
  async listTargets(): Promise<Target[]> {
    const db = await getDb();
    return db.select<Target>(`SELECT id, start_date AS startDate, ${VALUES.join(", ")}, source FROM nutrition_targets WHERE deleted_at IS NULL ORDER BY start_date`);
  },

  /** A target from a day on. Another one of the same day is replaced. */
  async saveTarget(startDate: string, values: TargetValues, source: Target["source"]): Promise<void> {
    const now = nowUtc();
    const columns = ["id", "start_date", ...VALUES, "source", "created_at", "updated_at"];
    await run({
      sql: `INSERT INTO nutrition_targets (${columns.join(", ")}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(", ")})
        ON CONFLICT (start_date) DO UPDATE SET ${[...VALUES, "source", "updated_at"].map((c) => `${c} = excluded.${c}`).join(", ")}, deleted_at = NULL`,
      params: [newId(), startDate, ...VALUES.map((v) => values[v]), source, now, now],
    });
  },

  removeTarget: (id: string) => run(setDeleted("nutrition_targets", [id], true)),
  restoreTarget: (id: string) => run(setDeleted("nutrition_targets", [id], false)),
};
