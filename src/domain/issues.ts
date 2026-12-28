/** Validation problems, with stable codes and exact locations in the file. */

export const ISSUE_CODES = [
  "schema.required",
  "schema.unknownField",
  "schema.invalidType",
  "schema.tooSmall",
  "schema.invalidFormat",
  "schema.invalid",
  "journey.duplicateId",
  "journey.unknownFlowLayer",
  "journey.unknownVar",
  "journey.noStages",
  "case.duplicateId",
  "check.duplicateId",
  "check.missingText",
  "check.unknownLayer",
  "text.unknownVar",
  "variable.unused",
  "ref.unknownType",
  "refType.badRule",
  "coverage.unknownRefType",
  "coverage.gap",
  "coverage.fileUnavailable",
  "coverage.badPattern",
  "test.fileNotFound",
  "test.titleNotFound",
] as const;

export type IssueCode = (typeof ISSUE_CODES)[number];
export type IssueLevel = "error" | "warning";
export type IssuePath = (string | number)[];

export interface Issue {
  level: IssueLevel;
  code: IssueCode;
  /** One English sentence. */
  message: string;
  /** Location in the journeys file, e.g. ["journeys", 1, "stages", 0, "cases", 2, "checks", 0, "layer"]. */
  path: IssuePath;
  journeyId?: string;
  caseId?: string;
  checkId?: string;
  /** coverage.gap only. */
  refType?: string;
  refId?: string;
  /** coverage.gap only: the first line of the coverage file that contains the id, or null. */
  context?: string | null;
}

export function countIssues(issues: readonly Issue[]): { errors: number; warnings: number } {
  let errors = 0;
  for (const i of issues) if (i.level === "error") errors++;
  return { errors, warnings: issues.length - errors };
}

const SECTION_LABELS: Record<string, string> = {
  project: "Project",
  title: "Project",
  instructions: "Instructions",
  links: "Links",
  layers: "Layers",
  runFields: "Run fields",
  howOptions: "How options",
  variables: "Variables",
  refTypes: "Ref types",
  coverage: "Coverage",
  testsRoot: "Advanced",
  journeys: "Journeys",
};

/** Where an issue is, for people: "J1 › CHK-003 › check pay", "Coverage 1", "Ref types › plan". */
export function issueLocation(issue: Pick<Issue, "path" | "journeyId" | "caseId" | "checkId">): string {
  const ids = [issue.journeyId, issue.caseId, issue.checkId && `check ${issue.checkId}`].filter(Boolean);
  if (ids.length) return ids.join(" › ");
  const [head, next] = issue.path;
  if (head === undefined) return "File";
  const section = SECTION_LABELS[String(head)] ?? String(head);
  if (typeof next === "number") return `${section} ${next + 1}`;
  return next === undefined ? section : `${section} › ${next}`;
}
