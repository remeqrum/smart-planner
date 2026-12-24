import { notifyChange } from "./changes";
import { getDb } from "./db";
import { newId, nowUtc } from "./records";
import { putRow, setDeleted } from "./statements";

/** Weight in kg, the rest in cm. */
export const BODY_TYPES = ["weight", "height", "neck", "chest", "waist", "hips", "biceps", "thigh", "calf"] as const;
export type BodyType = (typeof BODY_TYPES)[number];

/** A measurement the user added. Its values are in cm, like the other girths. */
export interface MeasurementType {
  id: string;
  name: string;
}

export interface Measurement {
  id: string;
  /** A BodyType or the id of a MeasurementType. */
  type: string;
  date: string;
  value: number;
}

export interface ProgressPhoto {
  id: string;
  date: string;
  /** Name of the stored file. */
  name: string;
  size: number;
  note: string;
}

async function setRowDeleted(table: "measurement_types" | "body_measurements" | "progress_photos", id: string, deleted: boolean): Promise<void> {
  const db = await getDb();
  const { sql, params } = setDeleted(table, [id], deleted);
  await db.execute(sql, params);
  notifyChange("body");
}

export const bodyRepository = {
  async listTypes(): Promise<MeasurementType[]> {
    const db = await getDb();
    return db.select<MeasurementType>("SELECT id, name FROM measurement_types WHERE deleted_at IS NULL ORDER BY sort_order, created_at");
  },

  async saveType(type: MeasurementType): Promise<void> {
    const db = await getDb();
    const { sql, params } = putRow("measurement_types", { id: type.id, name: type.name.trim() });
    await db.execute(sql, params);
    notifyChange("body");
  },

  /** Its values stay and come back with it. */
  removeType: (id: string) => setRowDeleted("measurement_types", id, true),
  restoreType: (id: string) => setRowDeleted("measurement_types", id, false),

  /** All values, the oldest first. */
  async listMeasurements(): Promise<Measurement[]> {
    const db = await getDb();
    return db.select<Measurement>("SELECT id, type, date, value FROM body_measurements WHERE deleted_at IS NULL ORDER BY date");
  },

  /** Stores the values of one day. There is one value per type and day: a new one replaces it. */
  async saveMeasurements(date: string, values: { type: string; value: number }[]): Promise<void> {
    if (values.length === 0) return;
    const db = await getDb();
    const now = nowUtc();
    await db.transaction(
      values.map(({ type, value }) => ({
        sql: `INSERT INTO body_measurements (id, type, date, value, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6)
          ON CONFLICT (type, date) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, deleted_at = NULL`,
        params: [newId(), type, date, value, now, now],
      })),
    );
    notifyChange("body");
  },

  removeMeasurement: (id: string) => setRowDeleted("body_measurements", id, true),
  restoreMeasurement: (id: string) => setRowDeleted("body_measurements", id, false),

  /** The newest first. */
  async listPhotos(): Promise<ProgressPhoto[]> {
    const db = await getDb();
    return db.select<ProgressPhoto>("SELECT id, date, name, size, note FROM progress_photos WHERE deleted_at IS NULL ORDER BY date DESC, created_at DESC");
  },

  /** `storeFile` copies the picture into the app folder and returns the name it got there. */
  async addPhoto(file: File, details: { date: string; note: string }, storeFile: (id: string, file: File) => Promise<string>): Promise<void> {
    const id = newId();
    const name = await storeFile(id, file);
    await this.savePhoto({ id, name, size: file.size, ...details });
  },

  async savePhoto(photo: ProgressPhoto): Promise<void> {
    const db = await getDb();
    const { sql, params } = putRow("progress_photos", { id: photo.id, date: photo.date, name: photo.name, size: photo.size, note: photo.note.trim() });
    await db.execute(sql, params);
    notifyChange("body");
  },

  removePhoto: (id: string) => setRowDeleted("progress_photos", id, true),
  restorePhoto: (id: string) => setRowDeleted("progress_photos", id, false),
};
