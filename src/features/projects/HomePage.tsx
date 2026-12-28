import {
  ActionIcon,
  Alert,
  Anchor,
  Button,
  Card,
  Container,
  Group,
  Loader,
  Modal,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
  VisuallyHidden,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import {
  IconAlertCircle,
  IconFileImport,
  IconFolderOpen,
  IconLink,
  IconPlus,
  IconSparkles,
  IconTrash,
} from "@tabler/icons-react";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import demoText from "../../../examples/demo-shop.yaml?raw";
import { useServices } from "../../app/services";
import { ParseError } from "../../domain";
import { blankProject, projectFromText, type ProjectRecord } from "../../storage";
import { timeAgo } from "./format";
import { ProblemsBadge } from "./ProblemsBadge";

function fileNameFromUrl(url: string): string {
  try {
    const last = new URL(url).pathname.split("/").filter(Boolean).pop() ?? "";
    return /\.(ya?ml|json)$/i.test(last) ? decodeURIComponent(last) : "journeys.yaml";
  } catch {
    return "journeys.yaml";
  }
}

function describeOpenError(name: string, e: unknown): string {
  if (e instanceof ParseError) return `${name}, line ${e.line}, column ${e.column}: ${e.message}`;
  return `${name}: ${e instanceof Error ? e.message : String(e)}`;
}

function ActionCard(props: {
  icon: ReactNode;
  title: string;
  text: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <Card
      withBorder
      padding="md"
      component="button"
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      style={{ textAlign: "left", cursor: "pointer" }}
    >
      <Group gap="sm" wrap="nowrap" align="flex-start">
        {props.icon}
        <div>
          <Text fw={600}>{props.title}</Text>
          <Text size="sm" c="dimmed">
            {props.text}
          </Text>
        </div>
      </Group>
    </Card>
  );
}

function NewProjectModal({
  opened,
  onClose,
  onCreate,
}: {
  opened: boolean;
  onClose: () => void;
  onCreate: (name: string) => void;
}) {
  const [name, setName] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) onCreate(name.trim());
  };
  return (
    <Modal opened={opened} onClose={onClose} title="New project">
      <form onSubmit={submit}>
        <Stack>
          <TextInput
            label="Project name"
            description="For example: Shop — staging E2E"
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            required
            data-autofocus
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim()}>
              Create
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

function ImportUrlModal({
  opened,
  onClose,
  onImport,
}: {
  opened: boolean;
  onClose: () => void;
  onImport: (url: string) => Promise<string | null>;
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(await onImport(url.trim()));
    setBusy(false);
  };
  return (
    <Modal opened={opened} onClose={onClose} title="Import from URL">
      <form onSubmit={(e) => void submit(e)}>
        <Stack>
          <TextInput
            label="File URL"
            description="A public link to the raw YAML or JSON file, such as a GitHub “Raw” link."
            placeholder="https://raw.githubusercontent.com/…/journeys.yaml"
            value={url}
            onChange={(e) => setUrl(e.currentTarget.value)}
            error={error}
            required
            data-autofocus
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={busy} disabled={!url.trim()}>
              Import
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

export function HomePage() {
  const { projects, files, fetchText } = useServices();
  const navigate = useNavigate();
  const [list, setList] = useState<ProjectRecord[] | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"new" | "url" | null>(null);

  const refresh = useCallback(async () => setList(await projects.list()), [projects]);
  useEffect(() => {
    let live = true;
    void projects.list().then((l) => live && setList(l));
    return () => {
      live = false;
    };
  }, [projects]);

  const addAndOpen = async (record: ProjectRecord) => {
    const stored = await projects.put(record);
    navigate(`/p/${stored.id}/edit`);
  };

  /** Creates a project from file text; shows a parse error instead of throwing. Returns the error, if any. */
  const importText = async (
    text: string,
    name: string,
    handle?: FileSystemFileHandle,
  ): Promise<string | null> => {
    try {
      const record = projectFromText(text, name, handle);
      setOpenError(null);
      await addAndOpen(record);
      return null;
    } catch (e) {
      const message = describeOpenError(name, e);
      setOpenError(message);
      return message;
    }
  };

  const openFile = async () => {
    try {
      const f = await files.openFile();
      if (f) await importText(f.text, f.name, f.handle);
    } catch (e) {
      setOpenError(describeOpenError("The file", e));
    }
  };

  const importUrl = async (url: string): Promise<string | null> => {
    try {
      const text = await fetchText(url);
      const error = await importText(text, fileNameFromUrl(url));
      if (!error) setDialog(null);
      return error;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  };

  const confirmDelete = (p: ProjectRecord) =>
    modals.openConfirmModal({
      title: `Delete “${p.name}”?`,
      children: (
        <Text size="sm">
          This removes the project and its runs from this browser. Files on your disk are not touched.
        </Text>
      ),
      labels: { confirm: "Delete", cancel: "Cancel" },
      confirmProps: { color: "red" },
      onConfirm: () => void projects.delete(p.id).then(refresh),
    });

  return (
    <Container size="lg">
      <Stack gap="lg">
        <div>
          <Title order={2}>Your projects</Title>
          <Text c="dimmed">
            Create test journeys, check them as you write, and run them. Projects are kept in this browser.{" "}
            {files.canSaveInPlace
              ? "Your browser can also save them back to the original file."
              : "Use Save to download the file."}
          </Text>
        </div>

        <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }}>
          <ActionCard
            icon={<IconPlus />}
            title="New project"
            text="Start from an empty journey"
            onClick={() => setDialog("new")}
          />
          <ActionCard
            icon={<IconFolderOpen />}
            title="Open file"
            text="A journeys .yaml or .json file"
            onClick={() => void openFile()}
          />
          <ActionCard
            icon={<IconLink />}
            title="Import from URL"
            text="A public link to a file"
            onClick={() => setDialog("url")}
          />
          <ActionCard
            icon={<IconSparkles />}
            title="Open example"
            text="A small demo shop"
            onClick={() => void importText(demoText, "demo-shop.yaml")}
          />
        </SimpleGrid>

        {openError && (
          <Alert
            color="red"
            icon={<IconAlertCircle />}
            title="This file could not be opened"
            withCloseButton
            onClose={() => setOpenError(null)}
            closeButtonLabel="Dismiss"
          >
            {openError}
          </Alert>
        )}

        <section aria-labelledby="recent-title">
          <Title order={3} size="h4" id="recent-title" mb="xs">
            Recent projects
          </Title>
          {list === null ? (
            <Loader size="sm" aria-label="Loading projects" />
          ) : list.length === 0 ? (
            <Card withBorder padding="xl">
              <Stack align="center" gap="xs">
                <IconFileImport size={32} aria-hidden />
                <Text fw={600}>No projects yet</Text>
                <Text size="sm" c="dimmed">
                  Create one, open a file, or try the example.
                </Text>
              </Stack>
            </Card>
          ) : (
            <Table.ScrollContainer minWidth={560}>
              <Table verticalSpacing="sm" highlightOnHover>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Project</Table.Th>
                    <Table.Th>File</Table.Th>
                    <Table.Th>Changed</Table.Th>
                    <Table.Th>Problems</Table.Th>
                    <Table.Th>
                      <VisuallyHidden>Actions</VisuallyHidden>
                    </Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {list.map((p) => (
                    <Table.Tr key={p.id}>
                      <Table.Td>
                        <Anchor component={Link} to={`/p/${p.id}/edit`} fw={600}>
                          {p.name}
                        </Anchor>
                      </Table.Td>
                      <Table.Td>
                        <Text size="sm" c={p.fileName ? undefined : "dimmed"}>
                          {p.fileName ?? "Not saved to a file"}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Text size="sm" title={new Date(p.updatedAt).toLocaleString()}>
                          {timeAgo(p.updatedAt)}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <ProblemsBadge errors={p.errorCount} warnings={p.warningCount} />
                      </Table.Td>
                      <Table.Td>
                        <Tooltip label="Delete">
                          <ActionIcon
                            variant="subtle"
                            color="red"
                            aria-label={`Delete ${p.name}`}
                            onClick={() => confirmDelete(p)}
                          >
                            <IconTrash size={18} />
                          </ActionIcon>
                        </Tooltip>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          )}
        </section>
      </Stack>

      <NewProjectModal
        opened={dialog === "new"}
        onClose={() => setDialog(null)}
        onCreate={(name) => void addAndOpen(blankProject(name))}
      />
      <ImportUrlModal opened={dialog === "url"} onClose={() => setDialog(null)} onImport={importUrl} />
    </Container>
  );
}
