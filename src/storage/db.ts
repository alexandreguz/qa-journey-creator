/** The browser database (IndexedDB). Every schema change gets a new version and an upgrade step. */
import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { FileFormat, JourneysFile } from "../domain";

export const DB_NAME = "qa-journey-creator";
export const DB_VERSION = 1;

export interface ProjectRecord {
  /** Random UUID; not the file's `project` id, which the user can change. */
  id: string;
  /** Display name: the file's title, else its project id, else the file name. */
  name: string;
  /** Name of the file on disk, or null when the project was never saved to a file. */
  fileName: string | null;
  format: FileFormat;
  /** The current content. May be an invalid draft: read it through `normalize` / `validate`. */
  file: JourneysFile;
  /** The text as last read from or written to disk ("" when never saved). */
  sourceText: string;
  schemaLine: string | null;
  hasComments: boolean;
  /** Chromium only: lets Save write the original file in place. */
  fileHandle?: FileSystemFileHandle;
  /** Chromium only: the project folder, to read coverage and test files. */
  linkedDir?: FileSystemDirectoryHandle;
  /** `contentHash` of the text last read from or written to disk; "" when never saved. */
  savedHash: string;
  /** Counts from `validateSync`, refreshed on every write; shown in the project list. */
  errorCount: number;
  warningCount: number;
  createdAt: string;
  updatedAt: string;
}

/** A test run. Its content is defined by Run mode (#3); only the keys are fixed here. */
export interface RunRecord {
  projectId: string;
  runId: string;
  [field: string]: unknown;
}

export interface AppDbSchema extends DBSchema {
  projects: { key: string; value: ProjectRecord; indexes: { updatedAt: string } };
  runs: { key: [string, string]; value: RunRecord; indexes: { projectId: string } };
}

export type AppDb = IDBPDatabase<AppDbSchema>;

export function openAppDb(name = DB_NAME): Promise<AppDb> {
  return openDB<AppDbSchema>(name, DB_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        const projects = db.createObjectStore("projects", { keyPath: "id" });
        projects.createIndex("updatedAt", "updatedAt");
        const runs = db.createObjectStore("runs", { keyPath: ["projectId", "runId"] });
        runs.createIndex("projectId", "projectId");
      }
    },
  });
}

/** Asks the browser not to evict our data under storage pressure. Safe to call repeatedly. */
export async function requestPersistentStorage(
  nav: Navigator | undefined = globalThis.navigator,
): Promise<boolean> {
  try {
    if (!nav?.storage?.persist) return false;
    if (await nav.storage.persisted()) return true;
    return await nav.storage.persist();
  } catch {
    return false;
  }
}
