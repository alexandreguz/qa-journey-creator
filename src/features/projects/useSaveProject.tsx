import { Button, Group, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { useCallback } from "react";
import { useServices } from "../../app/services";
import {
  contentHash,
  parseJourneysText,
  ParseError,
  serializeJourneys,
  type JourneysFile,
} from "../../domain";
import { suggestedFileName, type ProjectRecord, type SaveResult } from "../../storage";

function confirmDropComments(): Promise<boolean> {
  return new Promise((resolve) => {
    modals.openConfirmModal({
      title: "Comments will be removed",
      children: (
        <Text size="sm">
          This file has comments. Saving keeps only the <code>$schema</code> line; other comments are removed
          and the formatting is normalized.
        </Text>
      ),
      labels: { confirm: "Save anyway", cancel: "Cancel" },
      onConfirm: () => resolve(true),
      onCancel: () => resolve(false),
      onClose: () => resolve(false),
    });
  });
}

type ConflictChoice = "reload" | "overwrite" | "cancel";

function askConflict(fileName: string): Promise<ConflictChoice> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (choice: ConflictChoice) => {
      if (settled) return;
      settled = true;
      modals.closeAll();
      resolve(choice);
    };
    modals.open({
      title: "The file changed on disk",
      onClose: () => done("cancel"),
      children: (
        <Stack>
          <Text size="sm">
            {fileName} was changed by another program since it was opened here. Reload it to use the version
            on disk, or overwrite it with yours.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => done("cancel")}>
              Cancel
            </Button>
            <Button variant="light" onClick={() => done("reload")}>
              Reload from disk
            </Button>
            <Button color="red" onClick={() => done("overwrite")}>
              Overwrite
            </Button>
          </Group>
        </Stack>
      ),
    });
  });
}

/**
 * Saves a project to its file (or a download), handling comments, conflicts and cancelling.
 * Returns the stored record, or null when nothing was saved.
 */
export function useSaveProject() {
  const { projects, files } = useServices();

  return useCallback(
    async (record: ProjectRecord): Promise<ProjectRecord | null> => {
      if (record.hasComments && !(await confirmDropComments())) return null;
      const text = serializeJourneys(record.file, record.format, { schemaLine: record.schemaLine });
      const target = {
        suggestedName: suggestedFileName(record),
        savedHash: record.savedHash,
        ...(record.fileHandle ? { fileHandle: record.fileHandle } : {}),
      };

      let result: SaveResult;
      try {
        result = await files.saveFile(target, text);
        if (result.status === "conflict") {
          const choice = await askConflict(record.fileName ?? target.suggestedName);
          if (choice === "cancel") return null;
          if (choice === "reload") {
            try {
              const parsed = parseJourneysText(result.diskText, record.fileName ?? target.suggestedName);
              const stored = await projects.put({
                ...record,
                file: parsed.file as JourneysFile,
                sourceText: result.diskText,
                schemaLine: parsed.schemaLine,
                hasComments: parsed.hasComments,
                savedHash: contentHash(result.diskText),
              });
              notifications.show({ color: "blue", message: "Reloaded the file from disk." });
              return stored;
            } catch (e) {
              notifications.show({
                color: "red",
                title: "Could not reload",
                message:
                  e instanceof ParseError ? `Line ${e.line}, column ${e.column}: ${e.message}` : String(e),
              });
              return null;
            }
          }
          result = await files.saveFile(target, text, { force: true });
        }
      } catch (e) {
        notifications.show({
          color: "red",
          title: "Could not save",
          message: e instanceof Error ? e.message : String(e),
        });
        return null;
      }
      if (result.status !== "saved" && result.status !== "downloaded") return null;

      const stored = await projects.put({
        ...record,
        fileName: result.fileName,
        sourceText: text,
        savedHash: result.savedHash,
        hasComments: false,
        ...(result.status === "saved" ? { fileHandle: result.handle } : {}),
      });
      const errors = stored.errorCount
        ? ` with ${stored.errorCount} error${stored.errorCount === 1 ? "" : "s"}`
        : "";
      notifications.show({
        color: stored.errorCount ? "yellow" : "teal",
        message:
          result.status === "saved"
            ? `Saved to ${result.fileName}${errors}.`
            : `Downloaded ${result.fileName}${errors}.`,
      });
      return stored;
    },
    [files, projects],
  );
}
