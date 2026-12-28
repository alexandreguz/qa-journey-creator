/**
 * The journeys file format: the single source of truth for types, runtime parsing and the
 * published JSON Schema (`npm run schema`).
 *
 * A journeys file lists the journeys a team runs by hand. A journey follows one record
 * through every layer it touches (web app, API, email, …) in stages, each stage holds
 * cases, and each case lists the checks a tester ticks.
 */
import { z } from "zod";

const ID_CHARS = "Only letters, digits and . _ - are allowed.";

export const linkSchema = z
  .strictObject({
    label: z.string().min(1).describe("Text of the link."),
    url: z.string().min(1).describe("Address of the link."),
  })
  .describe("A link shown in Run mode: an environment, a dashboard, the test plan.");

export const layerObjectSchema = z.strictObject({
  id: z.string().min(1).describe("Id used by checks and journey flows."),
  label: z.string().optional().describe("Display name. Defaults to the id."),
  color: z.string().optional().describe("CSS color of the label. Defaults to a palette color."),
});

export const layerSchema = z
  .union([z.string().min(1), layerObjectSchema])
  .describe("A place where a tester looks to verify a check: web app, API, admin, email, logs…");

export const runFieldSchema = z
  .strictObject({
    key: z
      .string()
      .regex(/^[A-Za-z0-9_-]+$/, { error: "Only letters, digits, _ and - are allowed." })
      .describe("Stable key; run values are stored under it."),
    label: z.string().min(1).describe("Display name."),
  })
  .describe("A run-level field such as tester, date or environment.");

export const variableSchema = z
  .strictObject({
    key: z
      .string()
      .regex(/^[A-Za-z0-9_]+$/, { error: "Only letters, digits and _ are allowed." })
      .describe("Used in text as {{KEY}}."),
    label: z.string().optional().describe("Display name."),
    hint: z.string().optional().describe("Where the tester finds the value."),
  })
  .describe("Run test data: a value produced during the run that later steps need.");

export const refRuleSchema = z.strictObject({
  match: z.string().min(1).describe("Regular expression tested against the ref id."),
  url: z.string().min(1).describe("URL template for matching ids; {id} is replaced by the id."),
});

export const refTypeSchema = z
  .strictObject({
    label: z.string().optional().describe("Display name, such as Test plan or Jira."),
    url: z.string().optional().describe("URL template; {id} is replaced by the ref id."),
    rules: z
      .array(refRuleSchema)
      .optional()
      .describe("Per-id URL templates: the first rule whose `match` regex matches the id wins."),
  })
  .describe("A kind of source id, such as test plan ids or tickets.");

export const coverageSchema = z
  .strictObject({
    refType: z.string().min(1).describe("Ref type whose ids are expected."),
    ids: z.array(z.string()).optional().describe("Expected ids, listed in the file."),
    file: z
      .string()
      .optional()
      .describe("File to read expected ids from, relative to the journeys file's folder."),
    pattern: z
      .string()
      .optional()
      .describe("Regex applied to `file`: the first capture group, or the whole match."),
    except: z.array(z.string()).optional().describe("Ids intentionally left out."),
  })
  .describe("Source ids that some case must reference.");

export const refItemSchema = z.union([
  z.string().min(1),
  z.strictObject({
    id: z.string().min(1),
    url: z.string().optional().describe("Overrides the ref type's URL for this id."),
  }),
]);

export const refValueSchema = z.union([refItemSchema, z.array(refItemSchema)]);

export const testRefSchema = z
  .union([
    z.string().min(1),
    z.strictObject({
      file: z.string().optional().describe("Test file, relative to `testsRoot`."),
      title: z.string().min(1).describe("Test title, or its last part."),
    }),
  ])
  .describe(
    'An automated test covering part of the case: "file › describe › title", "title" or {file, title}.',
  );

export const checkSchema = z
  .strictObject({
    id: z
      .string()
      .regex(/^[A-Za-z0-9._-]+$/, { error: ID_CHARS })
      .describe("Unique within the case. Saved progress is keyed by it."),
    layer: z.string().optional().describe("Layer id where the tester looks."),
    text: z.string().describe("What to verify. Supports `code`, **bold** and {{VAR}}."),
  })
  .describe("One thing to verify.");

export const caseSchema = z
  .strictObject({
    id: z
      .string()
      .regex(/^[A-Za-z0-9._:-]+$/, { error: "Only letters, digits and . _ : - are allowed." })
      .describe("Unique in the file. Saved progress is keyed by it: never reuse it for something else."),
    title: z.string().min(1).describe("What the tester does, in a few words."),
    note: z.string().optional().describe("Preconditions, how to trigger something, known issues."),
    refs: z
      .record(z.string(), refValueSchema)
      .optional()
      .describe("Source ids by ref type: {refType: id | [ids] | [{id, url}]}."),
    tests: z
      .array(testRefSchema)
      .optional()
      .describe("Automated tests covering part of the case (reference only)."),
    checks: z.array(checkSchema).min(1).describe("What to verify, in order."),
  })
  .describe("One scenario to run by hand.");

export const stageSchema = z
  .strictObject({
    title: z.string().optional().describe("The point of the journey, such as Sign up or Payment."),
    cases: z.array(caseSchema),
  })
  .describe("Cases that happen at the same point of the journey.");

export const journeySchema = z
  .strictObject({
    id: z.string().min(1).describe("Short id shown everywhere, such as J1."),
    title: z.string().min(1).describe("What the journey covers, in a few words."),
    goal: z.string().optional().describe("What the journey proves and which record it follows."),
    owner: z.string().optional().describe("Who runs it. Several names separated by commas."),
    flow: z.array(z.string()).optional().describe("Layer ids in the order the record crosses them."),
    vars: z.array(z.string()).optional().describe("Variables the tester needs to note down."),
    stages: z.array(stageSchema),
  })
  .describe("A chain of cases that follows one record through every layer it touches.");

export const journeysFileSchema = z
  .strictObject({
    project: z
      .string()
      .regex(/^[A-Za-z0-9._-]+$/, { error: ID_CHARS })
      .describe("Stable id. Run progress is stored under it, so changing it starts every tester from zero."),
    title: z.string().optional().describe("Page title."),
    instructions: z
      .string()
      .optional()
      .describe("Shown at the top of Run mode. Supports `code`, **bold** and {{VAR}}."),
    links: z.array(linkSchema).optional(),
    layers: z.array(layerSchema).optional(),
    runFields: z
      .array(runFieldSchema)
      .optional()
      .describe("Run-level fields. Default: Tester, Date, Environment, Version / commit, Scope."),
    howOptions: z
      .array(z.string())
      .optional()
      .describe('Choices for "How it was run". Default: Manual, Automated, API / DevTools, Mixed.'),
    variables: z.array(variableSchema).optional(),
    refTypes: z
      .record(z.string(), refTypeSchema)
      .optional()
      .describe("Kinds of source ids, by key (the key is used in case refs)."),
    coverage: z.array(coverageSchema).optional(),
    testsRoot: z
      .string()
      .optional()
      .describe("Folder that tests[].file is relative to, relative to the journeys file's folder."),
    journeys: z.array(journeySchema).min(1).describe("The journeys, in the order testers should run them."),
  })
  .describe("A journeys file for qa-journey-creator.");

export type Link = z.infer<typeof linkSchema>;
export type Layer = z.infer<typeof layerSchema>;
export type RunField = z.infer<typeof runFieldSchema>;
export type Variable = z.infer<typeof variableSchema>;
export type RefRule = z.infer<typeof refRuleSchema>;
export type RefType = z.infer<typeof refTypeSchema>;
export type Coverage = z.infer<typeof coverageSchema>;
export type RefItem = z.infer<typeof refItemSchema>;
export type RefValue = z.infer<typeof refValueSchema>;
export type TestRef = z.infer<typeof testRefSchema>;
export type Check = z.infer<typeof checkSchema>;
export type Case = z.infer<typeof caseSchema>;
export type Stage = z.infer<typeof stageSchema>;
export type Journey = z.infer<typeof journeySchema>;
export type JourneysFile = z.infer<typeof journeysFileSchema>;

/** Top-level keys in the order files are written. */
export const FILE_KEY_ORDER = [
  "project",
  "title",
  "instructions",
  "links",
  "layers",
  "runFields",
  "howOptions",
  "variables",
  "refTypes",
  "coverage",
  "testsRoot",
  "journeys",
] as const;

export const JOURNEY_KEY_ORDER = ["id", "title", "goal", "owner", "flow", "vars", "stages"] as const;
export const STAGE_KEY_ORDER = ["title", "cases"] as const;
export const CASE_KEY_ORDER = ["id", "title", "note", "refs", "tests", "checks"] as const;
export const CHECK_KEY_ORDER = ["id", "layer", "text"] as const;

/** JSON Schema (draft-07, the version editors support best) of the journeys file. */
export function journeysJsonSchema(): Record<string, unknown> {
  return {
    ...z.toJSONSchema(journeysFileSchema, { target: "draft-7" }),
    title: "journeys file",
  };
}
