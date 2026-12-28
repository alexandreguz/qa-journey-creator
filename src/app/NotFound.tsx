import { Button, Container, Stack, Text, Title } from "@mantine/core";
import { Link } from "react-router";

export function NotFound() {
  return (
    <Container size="sm" py="xl">
      <Stack align="flex-start">
        <Title order={2}>Page not found</Title>
        <Text>This link does not match any page.</Text>
        <Button component={Link} to="/">
          Go to your projects
        </Button>
      </Stack>
    </Container>
  );
}
