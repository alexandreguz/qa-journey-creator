import { Badge, Group } from "@mantine/core";
import { plural } from "./format";

export function ProblemsBadge({ errors, warnings }: { errors: number; warnings: number }) {
  if (!errors && !warnings)
    return (
      <Badge color="teal" variant="light">
        No errors
      </Badge>
    );
  return (
    <Group gap={4} wrap="nowrap">
      {errors > 0 && (
        <Badge color="red" variant="light">
          {plural(errors, "error")}
        </Badge>
      )}
      {warnings > 0 && (
        <Badge color="yellow" variant="light">
          {plural(warnings, "warning")}
        </Badge>
      )}
    </Group>
  );
}
