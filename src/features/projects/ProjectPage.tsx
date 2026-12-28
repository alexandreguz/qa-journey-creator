import {
  Alert,
  Button,
  Card,
  Container,
  Group,
  Kbd,
  Loader,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useHotkeys } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import { IconDeviceFloppy, IconFolderSymlink, IconInfoCircle, IconPlayerPlay } from "@tabler/icons-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { useShowProjectInHeader } from "../../app/header";
import { useServices } from "../../app/services";
import { countIssues, normalize, validate, type Issue } from "../../domain";
import {
  canReadFolder,
  folderValidationContext,
  requestFolderAccess,
  type ProjectRecord,
} from "../../storage";
import { ProblemList } from "./ProblemList";
import { ProblemsBadge } from "./ProblemsBadge";
import { storageLabel } from "./storageLabel";
import { useSaveProject } from "./useSaveProject";

const SAVE_KEYS =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘S" : "Ctrl+S";

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card withBorder padding="sm">
      <Text size="xl" fw={700}>
        {value}
      </Text>
      <Text size="sm" c="dimmed">
        {label}
      </Text>
    </Card>
  );
}

/**
 * The project screen. Until the form editor lands, it shows the project, its problems, and
 * the file actions (save, link folder).
 */
export function ProjectPage() {
  const { projectId = "" } = useParams();
  const { projects, files } = useServices();
  const save = useSaveProject();
  const [record, setRecord] = useState<ProjectRecord | null | undefined>(undefined);
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const [saving, setSaving] = useState(false);
  /** True when a folder is linked but the browser no longer lets us read it. */
  const [folderLocked, setFolderLocked] = useState(false);

  useEffect(() => {
    let live = true;
    void projects.get(projectId).then((r) => live && setRecord(r ?? null));
    return () => {
      live = false;
    };
  }, [projects, projectId]);

  useEffect(() => {
    if (!record) return;
    let live = true;
    const dir = record.linkedDir;
    void (async () => {
      const locked = dir ? !(await canReadFolder(dir)) : false;
      const found = await validate(record.file, await folderValidationContext(dir));
      if (!live) return;
      setFolderLocked(locked);
      setIssues(found);
    })();
    return () => {
      live = false;
    };
    // `folderLocked` turns false when access is granted again: check the files then.
  }, [record, folderLocked]);

  const stats = useMemo(() => {
    if (!record) return null;
    const spec = normalize(record.file);
    return {
      journeys: spec.journeys.length,
      cases: spec.cases.length,
      checks: spec.cases.reduce((n, c) => n + c.checks.length, 0),
    };
  }, [record]);

  useShowProjectInHeader(
    record
      ? {
          name: record.name,
          storage: storageLabel(record, files.canSaveInPlace),
          inPlace: Boolean(record.fileHandle),
        }
      : null,
  );

  const onSave = async () => {
    if (!record || saving) return;
    setSaving(true);
    const stored = await save(record);
    if (stored) setRecord(stored);
    setSaving(false);
  };
  // An empty ignore list: Save also works while typing in a field.
  useHotkeys([["mod+S", () => void onSave()]], []);

  const linkFolder = async () => {
    if (!record) return;
    const dir = await files.linkFolder();
    if (!dir) return;
    setRecord(await projects.put({ ...record, linkedDir: dir }));
    notifications.show({
      color: "teal",
      message: `Linked folder “${dir.name}”. Coverage and test files are now checked.`,
    });
  };

  const unlockFolder = async () => {
    if (!record?.linkedDir) return;
    if (await requestFolderAccess(record.linkedDir)) setFolderLocked(false);
    else
      notifications.show({
        color: "yellow",
        message: "The folder was not allowed. Coverage and test files are not checked.",
      });
  };

  if (record === undefined) return <Loader aria-label="Loading project" />;
  if (record === null)
    return (
      <Container size="sm">
        <Alert color="yellow" title="Project not found">
          <Stack gap="xs" align="flex-start">
            <Text size="sm">It may have been deleted, or it was created in another browser.</Text>
            <Button component={Link} to="/" size="xs">
              Go to your projects
            </Button>
          </Stack>
        </Alert>
      </Container>
    );

  const counts = issues ? countIssues(issues) : null;

  return (
    <Container size="lg">
      <Stack gap="lg">
        <Group justify="space-between" align="flex-start">
          <div>
            <Title order={2}>{record.name}</Title>
            <Text c="dimmed" size="sm">
              {record.fileName ?? "Not saved to a file yet"} · {record.format.toUpperCase()}
              {record.linkedDir ? ` · folder “${record.linkedDir.name}” linked` : ""}
            </Text>
          </div>
          <Group gap="xs">
            {files.canLinkFolder && (
              <Button
                variant="default"
                leftSection={<IconFolderSymlink size={18} />}
                onClick={() => void linkFolder()}
              >
                {record.linkedDir ? "Change folder" : "Link project folder"}
              </Button>
            )}
            <Button
              variant="default"
              leftSection={<IconPlayerPlay size={18} />}
              component={Link}
              to={`/p/${record.id}/run`}
            >
              Run
            </Button>
            <Button
              leftSection={<IconDeviceFloppy size={18} />}
              onClick={() => void onSave()}
              loading={saving}
              rightSection={<Kbd size="xs">{SAVE_KEYS}</Kbd>}
            >
              {files.canSaveInPlace ? "Save" : "Save (download)"}
            </Button>
          </Group>
        </Group>

        <Alert variant="light" icon={<IconInfoCircle />}>
          Editing journeys with forms is coming next. For now you can review the project and its problems, and
          save the file.
        </Alert>

        {folderLocked && record.linkedDir && (
          <Alert color="yellow" title="The linked folder needs your permission">
            <Stack gap="xs" align="flex-start">
              <Text size="sm">
                The browser no longer allows reading “{record.linkedDir.name}”. Allow it again to check
                coverage and test files.
              </Text>
              <Button size="xs" variant="default" onClick={() => void unlockFolder()}>
                Allow access
              </Button>
            </Stack>
          </Alert>
        )}

        {stats && (
          <SimpleGrid cols={{ base: 1, xs: 3 }}>
            <Stat label="Journeys" value={stats.journeys} />
            <Stat label="Cases" value={stats.cases} />
            <Stat label="Checks" value={stats.checks} />
          </SimpleGrid>
        )}

        <Card withBorder>
          <Group justify="space-between" mb="sm">
            <Title order={3} size="h4">
              Problems
            </Title>
            {counts && <ProblemsBadge errors={counts.errors} warnings={counts.warnings} />}
          </Group>
          {issues ? <ProblemList issues={issues} /> : <Loader size="sm" aria-label="Checking the file" />}
        </Card>
      </Stack>
    </Container>
  );
}
