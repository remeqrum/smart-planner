import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSqliteClient } from "../../dev/sqliteClient";
import { autoBackups } from "../lib/desktop";
import { todayDate } from "../lib/time";
import { autoBackupStatus, backUpToday } from "./autoBackup";
import { parseBackup } from "./backup";
import { projectsRepository } from "./colorListRepository";
import { setDbClient } from "./db";

const copies = new Map<string, Blob>();

beforeEach(() => {
  setDbClient(createSqliteClient());
  copies.clear();
  vi.restoreAllMocks();
  vi.spyOn(autoBackups, "status").mockImplementation(async () => ({ folder: "D:\\Copies", dates: [...copies.keys()] }));
  vi.spyOn(autoBackups, "save").mockImplementation(async (date, content) => void copies.set(date, content));
});

describe("automatic copies", () => {
  it("saves one copy a day that can be restored", async () => {
    await projectsRepository.create({ name: "Home", color: "#22c55e" });
    await backUpToday();
    await projectsRepository.create({ name: "Later", color: "#22c55e" });
    await backUpToday();
    expect(autoBackups.save).toHaveBeenCalledTimes(1);
    const backup = parseBackup(await copies.get(todayDate())!.text());
    expect(backup.tables.projects!.map((p) => p.name)).toEqual(["Home"]);
  });

  it("remembers a failure until a copy is saved", async () => {
    vi.mocked(autoBackups.save).mockRejectedValueOnce(new Error("no such folder"));
    await expect(backUpToday()).rejects.toThrow("no such folder");
    expect((await autoBackupStatus()).error).toContain("no such folder");
    await backUpToday();
    expect(await autoBackupStatus()).toEqual({ folder: "D:\\Copies", dates: [todayDate()], error: null });
  });
});
