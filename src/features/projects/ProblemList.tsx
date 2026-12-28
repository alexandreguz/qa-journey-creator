import { Badge, Group, List, Stack, Text, ThemeIcon, VisuallyHidden } from "@mantine/core";
import { IconAlertTriangle, IconCircleCheck, IconCircleX } from "@tabler/icons-react";
import { issueLocation, type Issue } from "../../domain";

export function ProblemList({ issues }: { issues: readonly Issue[] }) {
  if (!issues.length)
    return (
      <Group gap="xs">
        <ThemeIcon color="teal" variant="light" radius="xl" size="sm">
          <IconCircleCheck size={14} />
        </ThemeIcon>
        <Text size="sm">No problems</Text>
      </Group>
    );
  const sorted = [...issues].sort((a, b) => (a.level === b.level ? 0 : a.level === "error" ? -1 : 1));
  return (
    <List spacing="xs" listStyleType="none" aria-label="Problems">
      {sorted.map((i, n) => (
        <List.Item
          key={`${i.code}-${i.path.join(".")}-${i.refId ?? ""}-${n}`}
          icon={
            <ThemeIcon color={i.level === "error" ? "red" : "yellow"} variant="light" radius="xl" size="sm">
              {i.level === "error" ? <IconCircleX size={14} /> : <IconAlertTriangle size={14} />}
            </ThemeIcon>
          }
        >
          <Stack gap={0}>
            <Text size="sm">
              <VisuallyHidden>{i.level === "error" ? "Error: " : "Warning: "}</VisuallyHidden>
              {i.message}
            </Text>
            <Group gap="xs">
              <Text size="xs" c="dimmed">
                {issueLocation(i)}
              </Text>
              {i.context && (
                <Badge variant="outline" color="gray" size="xs" tt="none" maw={360} title={i.context}>
                  {i.context}
                </Badge>
              )}
            </Group>
          </Stack>
        </List.Item>
      ))}
    </List>
  );
}
