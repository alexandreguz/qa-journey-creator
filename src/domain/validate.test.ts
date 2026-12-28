import { describe, expect, it } from "vitest";
import { demoFile, minimalFile } from "./fixtures.test-helpers";
import { ISSUE_CODES, type Issue, type IssueCode } from "./issues";
import { coverageIdsFromText, validate, validateSync, type ValidationContext } from "./validate";

const codes = (issues: Issue[]) => issues.map((i) => i.code);
const find = (issues: Issue[], code: IssueCode) => issues.find((i) => i.code === code);

/** One check per file shape, keyed by the issue it must produce. Every code is covered here or below. */
const syncCases: [IssueCode, Record<string, unknown>, Partial<Issue>][] = [
  ["schema.required", { journeys: minimalFile().journeys }, { path: ["project"], level: "error" }],
  ["schema.unknownField", minimalFile({ foo: 1 }), { path: [] }],
  ["schema.invalidType", minimalFile({ title: 5 }), { path: ["title"] }],
  [
    "schema.tooSmall",
    minimalFile({}, { checks: [] }),
    { path: ["journeys", 0, "stages", 0, "cases", 0, "checks"], caseId: "C-001" },
  ],
  [
    "schema.invalidFormat",
    minimalFile({}, { id: "bad id" }),
    { path: ["journeys", 0, "stages", 0, "cases", 0, "id"] },
  ],
  ["schema.invalid", minimalFile({ layers: [5] }), { path: ["layers", 0] }],
  [
    "journey.duplicateId",
    {
      project: "p",
      journeys: [minimalFile().journeys, minimalFile({}, { id: "C-002" }).journeys].flat() as unknown[],
    },
    { path: ["journeys", 1, "id"], journeyId: "J1" },
  ],
  [
    "journey.unknownFlowLayer",
    minimalFile({ journeys: [{ id: "J1", title: "t", flow: ["x"], stages: [] }] }),
    { path: ["journeys", 0, "flow", 0] },
  ],
  [
    "journey.unknownVar",
    minimalFile({ journeys: [{ id: "J1", title: "t", vars: ["X"], stages: [] }] }),
    { path: ["journeys", 0, "vars", 0] },
  ],
  [
    "journey.noStages",
    minimalFile({ journeys: [{ id: "J1", title: "t", stages: [] }] }),
    { level: "warning", path: ["journeys", 0, "stages"] },
  ],
  [
    "case.duplicateId",
    minimalFile({
      journeys: [
        {
          id: "J1",
          title: "t",
          stages: [
            { cases: [0, 1].map(() => ({ id: "C-1", title: "c", checks: [{ id: "a", text: "x" }] })) },
          ],
        },
      ],
    }),
    { path: ["journeys", 0, "stages", 0, "cases", 1, "id"], caseId: "C-1" },
  ],
  [
    "check.duplicateId",
    minimalFile(
      {},
      {
        checks: [
          { id: "a", text: "x" },
          { id: "a", text: "y" },
        ],
      },
    ),
    { path: ["journeys", 0, "stages", 0, "cases", 0, "checks", 1, "id"], caseId: "C-001", checkId: "a" },
  ],
  [
    "check.missingText",
    minimalFile({}, { checks: [{ id: "a", text: "  " }] }),
    { path: ["journeys", 0, "stages", 0, "cases", 0, "checks", 0, "text"], checkId: "a" },
  ],
  [
    "check.unknownLayer",
    minimalFile({}, { checks: [{ id: "a", layer: "nope", text: "x" }] }),
    { path: ["journeys", 0, "stages", 0, "cases", 0, "checks", 0, "layer"] },
  ],
  [
    "text.unknownVar",
    minimalFile({}, { note: "Use {{MISSING}}" }),
    { path: ["journeys", 0, "stages", 0, "cases", 0, "note"] },
  ],
  [
    "variable.unused",
    minimalFile({ variables: [{ key: "UNUSED" }] }),
    { level: "warning", path: ["variables", 0, "key"] },
  ],
  [
    "ref.unknownType",
    minimalFile({}, { refs: { wiki: "W-1" } }),
    { level: "warning", path: ["journeys", 0, "stages", 0, "cases", 0, "refs", "wiki"] },
  ],
  [
    "refType.badRule",
    minimalFile({ refTypes: { p: { rules: [{ match: "(", url: "u" }] } } }),
    { path: ["refTypes", "p", "rules", 0, "match"] },
  ],
];

describe("validateSync", () => {
  it("finds no problem in the demo", () => {
    expect(validateSync(demoFile())).toEqual([]);
  });

  it.each(syncCases)("reports %s", (code, file, expected) => {
    const issue = find(validateSync(file), code);
    expect(issue, `expected ${code} in ${JSON.stringify(codes(validateSync(file)))}`).toBeDefined();
    expect(issue).toMatchObject({ level: "error", ...expected });
    expect(issue?.message).toMatch(/\S.*\.$|:/);
  });

  it("checks {{VAR}} in instructions, goals and check text, and counts journey vars as use", () => {
    const file = minimalFile({
      instructions: "{{A}}",
      variables: [{ key: "B" }],
      journeys: [
        {
          id: "J1",
          title: "t",
          goal: "{{C}}",
          vars: ["B"],
          stages: [{ cases: [{ id: "x", title: "x", checks: [{ id: "a", text: "{{D}}" }] }] }],
        },
      ],
    });
    const issues = validateSync(file);
    expect(issues.filter((i) => i.code === "text.unknownVar").map((i) => i.path.at(-1))).toEqual([
      "instructions",
      "goal",
      "text",
    ]);
    expect(codes(issues)).not.toContain("variable.unused");
  });

  it("does not report a missing check text twice when the field is absent", () => {
    const issues = validateSync(minimalFile({}, { checks: [{ id: "a" }] }));
    expect(codes(issues)).toContain("schema.required");
    expect(codes(issues)).not.toContain("check.missingText");
  });

  it("handles input that is not an object", () => {
    expect(validateSync(null)).toEqual([expect.objectContaining({ code: "schema.invalidType", path: [] })]);
    expect(validateSync([1])).toHaveLength(1);
  });
});

describe("validate (with files)", () => {
  const files = (map: Record<string, string>): ValidationContext => ({
    readCoverageFile: async (p) => map[p] ?? null,
    readTestFile: async (p) => map[p] ?? null,
  });
  const withCoverage = (coverage: unknown[], refs: Record<string, unknown> = { plan: "TC-1" }) =>
    minimalFile({ refTypes: { plan: {} }, coverage }, { refs });

  it("reports gaps from listed ids, honoring except", async () => {
    const issues = await validate(
      withCoverage([{ refType: "plan", ids: ["TC-1", "TC-2", "TC-3"], except: ["TC-3"] }]),
    );
    expect(issues.filter((i) => i.code === "coverage.gap")).toEqual([
      expect.objectContaining({ refId: "TC-2", refType: "plan", context: null, path: ["coverage", 0] }),
    ]);
  });

  it("reads ids from a file with the capture group or the whole match, with context", async () => {
    const plan = "# Plan\n| TC-1 | Sign up |\n| TC-2 | Pay with a card |\nsee [[TC-9]]";
    const whole = await validate(
      withCoverage([{ refType: "plan", file: "plan.md", pattern: "TC-\\d" }]),
      files({ "plan.md": plan }),
    );
    expect(whole.filter((i) => i.code === "coverage.gap").map((i) => [i.refId, i.context])).toEqual([
      ["TC-2", "| TC-2 | Pay with a card |"],
      ["TC-9", "see [[TC-9]]"],
    ]);
    const group = await validate(
      withCoverage([{ refType: "plan", file: "plan.md", pattern: "\\[\\[(TC-\\d)\\]\\]" }]),
      files({ "plan.md": plan }),
    );
    expect(group.filter((i) => i.code === "coverage.gap").map((i) => i.refId)).toEqual(["TC-9"]);
  });

  it("degrades to a warning when the coverage file is unavailable", async () => {
    const file = withCoverage([{ refType: "plan", file: "plan.md" }]);
    expect(find(await validate(file), "coverage.fileUnavailable")?.level).toBe("warning");
    expect(find(await validate(file, files({})), "coverage.fileUnavailable")).toBeDefined();
    const throwing: ValidationContext = { readCoverageFile: () => Promise.reject(new Error("denied")) };
    expect(find(await validate(file, throwing), "coverage.fileUnavailable")).toBeDefined();
  });

  it("reports unknown coverage ref types and bad patterns", async () => {
    const issues = await validate(
      withCoverage([
        { refType: "nope", ids: [] },
        { refType: "plan", file: "f", pattern: "(" },
      ]),
    );
    expect(find(issues, "coverage.unknownRefType")?.path).toEqual(["coverage", 0, "refType"]);
    expect(find(issues, "coverage.badPattern")?.path).toEqual(["coverage", 1, "pattern"]);
  });

  it("checks test files only when they can be read", async () => {
    const file = minimalFile(
      { testsRoot: "e2e" },
      {
        tests: [
          "checkout.spec.ts › checkout › pays @smoke",
          { file: "missing.ts", title: "x" },
          "no file title",
          "../../out.ts › t",
        ],
      },
    );
    expect(codes(await validate(file))).not.toContain("test.fileNotFound");
    const issues = await validate(file, files({ "e2e/checkout.spec.ts": 'test("pays", () => {})' }));
    expect(issues.filter((i) => i.code === "test.fileNotFound").map((i) => i.path.at(-1))).toEqual([1, 3]);
    expect(codes(issues)).not.toContain("test.titleNotFound");
    expect(find(issues, "test.fileNotFound")).toMatchObject({ caseId: "C-001", journeyId: "J1" });
  });

  it("warns when a test title is not in its file", async () => {
    const issues = await validate(
      minimalFile({}, { tests: ["a.ts › other"] }),
      files({ "a.ts": "nothing here" }),
    );
    expect(find(issues, "test.titleNotFound")?.level).toBe("warning");
  });

  it("covers every issue code across the tests", () => {
    const covered = new Set<IssueCode>([
      ...syncCases.map(([c]) => c),
      "coverage.unknownRefType",
      "coverage.gap",
      "coverage.fileUnavailable",
      "coverage.badPattern",
      "test.fileNotFound",
      "test.titleNotFound",
    ]);
    expect(ISSUE_CODES.filter((c) => !covered.has(c))).toEqual([]);
  });
});

describe("coverageIdsFromText", () => {
  it("uses the default pattern and keeps the first line of each id", () => {
    expect([...coverageIdsFromText("ABC-1 one\nABC-1 again\nTC-PAY-002 two", "")]).toEqual([
      ["ABC-1", "ABC-1 one"],
      ["TC-PAY-002", "TC-PAY-002 two"],
    ]);
  });
});
