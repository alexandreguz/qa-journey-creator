/**
 * Opening and saving files. Chromium browsers read and write files in place with the File
 * System Access API; other browsers use a file input to open and a download to save.
 */
import { contentHash, joinRelative, type ValidationContext } from "../domain";

export interface OpenedFile {
  name: string;
  text: string;
  handle?: FileSystemFileHandle;
}

export interface SaveTarget {
  suggestedName: string;
  fileHandle?: FileSystemFileHandle;
  /** Hash of the text last read from or written to disk; "" when never saved. */
  savedHash: string;
}

export type SaveResult =
  | { status: "saved"; fileName: string; handle: FileSystemFileHandle; savedHash: string }
  | { status: "downloaded"; fileName: string; savedHash: string }
  | { status: "conflict"; diskText: string }
  | { status: "cancelled" };

export interface FileAccess {
  /** True when files can be opened and saved in place (Chromium). */
  readonly canSaveInPlace: boolean;
  /** True when a project folder can be linked to read coverage and test files (Chromium). */
  readonly canLinkFolder: boolean;
  openFile(): Promise<OpenedFile | null>;
  /** With `force`, a file changed on disk is overwritten instead of returning a conflict. */
  saveFile(target: SaveTarget, text: string, opts?: { force?: boolean }): Promise<SaveResult>;
  /** Chromium only; null when cancelled or unsupported. */
  linkFolder(): Promise<FileSystemDirectoryHandle | null>;
}

const JOURNEY_TYPES: FilePickerAcceptType[] = [
  {
    description: "Journeys file",
    accept: { "application/yaml": [".yaml", ".yml"], "application/json": [".json"] },
  },
];

const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

async function ensurePermission(handle: FileSystemHandle, mode: "read" | "readwrite"): Promise<boolean> {
  if (!handle.queryPermission) return true;
  if ((await handle.queryPermission({ mode })) === "granted") return true;
  return (await handle.requestPermission?.({ mode })) === "granted";
}

/** Starts a download of `text` named `fileName`. */
export function downloadText(
  fileName: string,
  text: string,
  type = "text/plain",
  doc: Document = document,
): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = doc.createElement("a");
  a.href = url;
  a.download = fileName;
  doc.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function pickWithInput(doc: Document): Promise<OpenedFile | null> {
  return new Promise((resolve) => {
    const input = doc.createElement("input");
    input.type = "file";
    input.accept = ".yaml,.yml,.json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      file.text().then(
        (text) => resolve({ name: file.name, text }),
        () => resolve(null),
      );
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

export function createBrowserFileAccess(win: Window = window): FileAccess {
  const canSaveInPlace =
    typeof win.showOpenFilePicker === "function" && typeof win.showSaveFilePicker === "function";

  return {
    canSaveInPlace,
    canLinkFolder: typeof win.showDirectoryPicker === "function",

    async openFile() {
      if (!win.showOpenFilePicker) return pickWithInput(win.document);
      try {
        const [handle] = await win.showOpenFilePicker({ types: JOURNEY_TYPES, id: "journeys" });
        if (!handle) return null;
        const file = await handle.getFile();
        return { name: file.name, text: await file.text(), handle };
      } catch (e) {
        if (isAbort(e)) return null;
        throw e;
      }
    },

    async saveFile(target, text, opts = {}) {
      const savedHash = contentHash(text);
      if (!canSaveInPlace || !win.showSaveFilePicker) {
        downloadText(target.suggestedName, text, "text/yaml", win.document);
        return { status: "downloaded", fileName: target.suggestedName, savedHash };
      }
      try {
        let handle = target.fileHandle;
        if (handle) {
          if (!(await ensurePermission(handle, "readwrite"))) return { status: "cancelled" };
          const diskText = await (await handle.getFile()).text().catch(() => null);
          if (
            !opts.force &&
            diskText !== null &&
            target.savedHash &&
            contentHash(diskText) !== target.savedHash
          )
            return { status: "conflict", diskText };
        } else {
          handle = await win.showSaveFilePicker({
            suggestedName: target.suggestedName,
            types: JOURNEY_TYPES,
            id: "journeys",
          });
        }
        const writable = await handle.createWritable();
        await writable.write(text);
        await writable.close();
        return { status: "saved", fileName: handle.name, handle, savedHash };
      } catch (e) {
        if (isAbort(e)) return { status: "cancelled" };
        throw e;
      }
    },

    async linkFolder() {
      if (!win.showDirectoryPicker) return null;
      try {
        return await win.showDirectoryPicker({ id: "project", mode: "read" });
      } catch (e) {
        if (isAbort(e)) return null;
        throw e;
      }
    },
  };
}

/** Text of a file inside `dir`; null when missing, unreadable, or outside the folder. */
export async function readRelative(dir: FileSystemDirectoryHandle, relPath: string): Promise<string | null> {
  const path = joinRelative(".", relPath);
  if (!path) return null;
  const parts = path.split("/");
  const name = parts.pop();
  if (!name) return null;
  try {
    let current = dir;
    for (const part of parts) current = await current.getDirectoryHandle(part);
    return await (await (await current.getFileHandle(name)).getFile()).text();
  } catch {
    return null;
  }
}

/** True when `dir` can be read now. Never prompts; browsers may drop the permission between visits. */
export async function canReadFolder(dir: FileSystemDirectoryHandle): Promise<boolean> {
  return !dir.queryPermission || (await dir.queryPermission({ mode: "read" })) === "granted";
}

/** Asks to read a folder linked in an earlier visit. Call it from a click: browsers require one. */
export function requestFolderAccess(dir: FileSystemDirectoryHandle): Promise<boolean> {
  return ensurePermission(dir, "read");
}

/**
 * Reads coverage and test files from the linked project folder, without asking for permission.
 * Empty when the folder cannot be read, so its files are not reported as missing.
 */
export async function folderValidationContext(
  dir: FileSystemDirectoryHandle | undefined,
): Promise<ValidationContext> {
  if (!dir || !(await canReadFolder(dir))) return {};
  const read = (rel: string) => readRelative(dir, rel);
  return { readCoverageFile: read, readTestFile: read };
}
