import { Alert, Button, Code, Container, Group, Stack, Text } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { isRouteErrorResponse, useRouteError } from "react-router";

function details(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}\n${error.stack ?? ""}`;
  if (isRouteErrorResponse(error)) return `${error.status} ${error.statusText}`;
  return String(error);
}

export function ErrorView({ error }: { error: unknown }) {
  const text = details(error);
  return (
    <Container size="sm" py="xl">
      <Alert color="red" icon={<IconAlertTriangle />} title="Something went wrong">
        <Stack gap="sm">
          <Text size="sm">
            Your projects are safe: they are kept in this browser. Reload the page to continue.
          </Text>
          <Code block>{text.split("\n").slice(0, 6).join("\n")}</Code>
          <Group>
            <Button onClick={() => window.location.reload()}>Reload</Button>
            <Button variant="default" onClick={() => void navigator.clipboard?.writeText(text)}>
              Copy details
            </Button>
          </Group>
        </Stack>
      </Alert>
    </Container>
  );
}

/** For errors thrown while rendering a route. */
export function RouteError() {
  return <ErrorView error={useRouteError()} />;
}

/** For errors outside the router (providers, layout). */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  override state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  override render() {
    return this.state.error ? <ErrorView error={this.state.error} /> : this.props.children;
  }
}
