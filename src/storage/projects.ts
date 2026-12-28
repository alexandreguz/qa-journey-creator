/** Projects kept in the browser: creating them from files or from scratch, and storing them. */
import {
  contentHash,
  countIssues,
  parseJourneysText,
  skeletonFile,
  validateSync,
  type JourneysFile,
} from "../domain";
import type { AppDb, ProjectRecord } from "./db";

export class ProjectRepository {
  private readonly db: Promise<AppDb>;
  private readonly now: () => Date;

  constructor(db: Promise<AppDb>, now: () => Date = () => new Date()) {
    this.db = db;
    this.now = now;
  }

  /** Most recently changed first. */
  async list(): Promise<ProjectRecord[]> {
    const all = await (await this.db).getAllFromIndex("projects", "updatedAt");
    return all.reverse();
  }

  async get(id: string): Promise<ProjectRecord | undefined> {
    return (await this.db).get("projects", id);
  }

  /** Stores the project, refreshing `updatedAt` and its problem counts. Returns what was stored. */
  async put(record: ProjectRecord): Promise<ProjectRecord> {
    const { errors, warnings } = countIssues(validateSync(record.file));
    const stored: ProjectRecord = {
      ...record,
      name: displayName(record.file, record.fileName),
      errorCount: errors,
      warningCount: warnings,
      updatedAt: this.now().toISOString(),
    };
    await (await this.db).put("projects", stored);
    return stored;
  }

  async delete(id: string): Promise<void> {
    await (await this.db).delete("projects", id);
    const db = await this.db;
    const tx = db.transaction("runs", "readwrite");
    for (const key of await tx.store.index("projectId").getAllKeys(id)) await tx.store.delete(key);
    await tx.done;
  }
}

/** Title, else project id, else file name, else "Untitled". */
export function displayName(file: unknown, fileName: string | null): string {
  const f = (typeof file === "object" && file !== null ? file : {}) as Record<string, unknown>;
  const pick = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : "");
  return pick(f.title) || pick(f.project) || fileName || "Untitled";
}

const newId = () => globalThis.crypto.randomUUID();

/** A project for a file just read from disk or a URL. Throws `ParseError` when the text is not valid YAML/JSON. */
export function projectFromText(
  text: string,
  fileName: string,
  handle?: FileSystemFileHandle,
): ProjectRecord {
  const parsed = parseJourneysText(text, fileName);
  const now = new Date().toISOString();
  return {
    id: newId(),
    name: displayName(parsed.file, fileName),
    fileName,
    format: parsed.format,
    file: parsed.file as JourneysFile,
    sourceText: text,
    schemaLine: parsed.schemaLine,
    hasComments: parsed.hasComments,
    ...(handle ? { fileHandle: handle } : {}),
    savedHash: contentHash(text),
    errorCount: 0,
    warningCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

/** A new project from the skeleton file; it has no file on disk until it is saved. */
export function blankProject(name: string): ProjectRecord {
  const now = new Date().toISOString();
  return {
    id: newId(),
    name: name.trim() || "New project",
    fileName: null,
    format: "yaml",
    file: skeletonFile(name) as JourneysFile,
    sourceText: "",
    schemaLine: null,
    hasComments: false,
    savedHash: "",
    errorCount: 0,
    warningCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

/** File name suggested when a project is saved for the first time. */
export function suggestedFileName(record: Pick<ProjectRecord, "fileName" | "file" | "format">): string {
  if (record.fileName) return record.fileName;
  const project = (record.file as { project?: unknown }).project;
  const base = typeof project === "string" && project ? project : "journeys";
  return `${base}.${record.format === "json" ? "json" : "yaml"}`;
}

export interface Autosaver<T> {
  /** Saves `value` after `delayMs` without further calls; later calls replace earlier values. */
  schedule(value: T): void;
  /** Saves a pending value now. */
  flush(): Promise<void>;
  /** Drops a pending value. */
  cancel(): void;
}

export function createAutosaver<T>(save: (value: T) => Promise<unknown>, delayMs = 500): Autosaver<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: { value: T } | undefined;
  let inFlight: Promise<unknown> = Promise.resolve();

  const run = () => {
    timer = undefined;
    if (!pending) return inFlight;
    const { value } = pending;
    pending = undefined;
    // Writes go one after the other, so an older value never lands after a newer one.
    inFlight = inFlight.then(() => save(value)).catch((e: unknown) => console.error("Autosave failed", e));
    return inFlight;
  };

  return {
    schedule(value) {
      pending = { value };
      if (timer) clearTimeout(timer);
      timer = setTimeout(run, delayMs);
    },
    async flush() {
      if (timer) clearTimeout(timer);
      await run();
    },
    cancel() {
      if (timer) clearTimeout(timer);
      timer = undefined;
      pending = undefined;
    },
  };
}
