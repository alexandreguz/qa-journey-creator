import { Button, Container, Stack, Text, Title } from "@mantine/core";
import { Link, useParams } from "react-router";

/** Run mode arrives in its own change; this keeps the route and its links working meanwhile. */
export function RunPlaceholderPage() {
  const { projectId = "" } = useParams();
  return (
    <Container size="sm">
      <Stack align="flex-start">
        <Title order={2}>Run mode</Title>
        <Text>Running journeys in the app, and exporting a checklist for testers, is coming soon.</Text>
        <Button component={Link} to={`/p/${projectId}/edit`} variant="default">
          Back to the project
        </Button>
      </Stack>
    </Container>
  );
}
