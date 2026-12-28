import type { ProjectRecord } from "../../storage";

/** Where Save puts the project, shown in the header. */
export function storageLabel(
  record: Pick<ProjectRecord, "fileHandle" | "fileName">,
  canSaveInPlace: boolean,
): string {
  if (record.fileHandle) return `Saving to file: ${record.fileName ?? "file"}`;
  return canSaveInPlace ? "Browser only: Save picks a file" : "Browser only: use Save to download";
}
