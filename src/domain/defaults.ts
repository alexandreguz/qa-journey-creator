/** Defaults shared by normalization, serialization and new projects. */

export const SCHEMA_URL = "https://alexandreguz.github.io/qa-journey-creator/schema/journeys.schema.json";

/** First line written to YAML files so editors (VS Code + YAML extension) offer autocomplete. */
export const DEFAULT_SCHEMA_LINE = `# yaml-language-server: $schema=${SCHEMA_URL}`;

export const DEFAULT_RUN_FIELDS: readonly { key: string; label: string }[] = [
  { key: "tester", label: "Tester" },
  { key: "date", label: "Date" },
  { key: "env", label: "Environment" },
  { key: "version", label: "Version / commit" },
  { key: "scope", label: "Scope / reason for the run" },
];

export const DEFAULT_HOW_OPTIONS: readonly string[] = ["Manual", "Automated", "API / DevTools", "Mixed"];

/**
 * Layer colors used when a layer has none. Every color keeps a contrast ratio of at least
 * 4.5:1 with white text (WCAG AA), which `misc.test.ts` checks.
 */
export const PALETTE: readonly string[] = [
  "#1d5fa8",
  "#6b3fb0",
  "#0b7377",
  "#b4380a",
  "#a32a5c",
  "#356b1b",
  "#7a5f12",
  "#4f5862",
];

/** Default regex for ids read from a coverage file: `ABC-123`, `TC-PAY-001`, … */
export const DEFAULT_COVERAGE_PATTERN = "[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+";

/** Turns a display name into a valid `project` id. */
export function projectIdFromName(name: string): string {
  const id = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
  return id || "project";
}

/** The file a new project starts from. */
export function skeletonFile(name: string) {
  return {
    project: projectIdFromName(name),
    title: name.trim() || "New project",
    journeys: [{ id: "J1", title: "First journey", stages: [{ title: "Stage 1", cases: [] }] }],
  };
}
