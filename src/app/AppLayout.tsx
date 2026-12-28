import {
  ActionIcon,
  Anchor,
  AppShell,
  Badge,
  Group,
  Text,
  Title,
  Tooltip,
  useComputedColorScheme,
  useMantineColorScheme,
} from "@mantine/core";
import { IconBrandGithub, IconMoon, IconSun } from "@tabler/icons-react";
import { Link, Outlet } from "react-router";
import { useHeaderProject } from "./header";

const REPO_URL = "https://github.com/alexandreguz/qa-journey-creator";

function ThemeToggle() {
  const { setColorScheme } = useMantineColorScheme();
  const scheme = useComputedColorScheme("light");
  const next = scheme === "dark" ? "light" : "dark";
  return (
    <Tooltip label={`Switch to ${next} theme`}>
      <ActionIcon
        variant="subtle"
        size="lg"
        aria-label={`Switch to ${next} theme`}
        onClick={() => setColorScheme(next)}
      >
        {scheme === "dark" ? <IconSun size={20} /> : <IconMoon size={20} />}
      </ActionIcon>
    </Tooltip>
  );
}

export function AppLayout() {
  const project = useHeaderProject();
  return (
    <AppShell header={{ height: 56 }} padding="md">
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
            <Anchor component={Link} to="/" underline="never" c="inherit">
              <Title order={1} size="h4">
                QA Journey Creator
              </Title>
            </Anchor>
            {project && (
              <>
                <Text c="dimmed" aria-hidden>
                  /
                </Text>
                <Text fw={600} truncate="end">
                  {project.name}
                </Text>
                <Badge variant="light" color={project.inPlace ? "teal" : "gray"} visibleFrom="sm">
                  {project.storage}
                </Badge>
              </>
            )}
          </Group>
          <Group gap="xs" wrap="nowrap">
            <ThemeToggle />
            <Tooltip label="Source code on GitHub">
              <ActionIcon
                component="a"
                href={REPO_URL}
                target="_blank"
                rel="noreferrer"
                variant="subtle"
                size="lg"
                aria-label="Source code on GitHub"
              >
                <IconBrandGithub size={20} />
              </ActionIcon>
            </Tooltip>
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}
