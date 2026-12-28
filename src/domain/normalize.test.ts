import { describe, expect, it } from "vitest";
import { DEFAULT_HOW_OPTIONS, DEFAULT_RUN_FIELDS, PALETTE } from "./defaults";
import { demoFile, minimalFile } from "./fixtures.test-helpers";
import { normalize, parseTestRef, resolveRefUrl } from "./normalize";

describe("normalize", () => {
  it("fills layer labels and palette colors", () => {
    const spec = normalize(
      minimalFile({ layers: ["ui", { id: "api", label: "API" }, { id: "mail", color: "#000" }] }),
    );
    expect(spec.layers).toEqual([
      { id: "ui", label: "ui", color: PALETTE[0] },
      { id: "api", label: "API", color: PALETTE[1] },
      { id: "mail", label: "mail", color: "#000" },
    ]);
  });

  it("uses default run fields and how options only when absent", () => {
    const spec = normalize(minimalFile());
    expect(spec.runFields).toEqual(DEFAULT_RUN_FIELDS);
    expect(spec.howOptions).toEqual(DEFAULT_HOW_OPTIONS);
    const custom = normalize(minimalFile({ runFields: [{ key: "env", label: "Env" }], howOptions: [] }));
    expect(custom.runFields).toEqual([{ key: "env", label: "Env" }]);
    expect(custom.howOptions).toEqual([]);
  });

  it("expands refs in every form and resolves their URLs", () => {
    const spec = normalize(
      minimalFile(
        {
          refTypes: {
            plan: {
              url: "https://w/#{id}",
              rules: [
                { match: "^TC-MAIL-", url: "https://m/{id}" },
                { match: "^TC-", url: "https://t/{id}" },
              ],
            },
            jira: {},
          },
        },
        {
          refs: {
            plan: ["TC-MAIL-1", { id: "X-1" }, { id: "TC-2", url: "https://own" }],
            jira: "J-1",
            other: "O-1",
          },
        },
      ),
    );
    const c = spec.cases[0];
    expect(c?.refs.plan).toEqual([
      { type: "plan", id: "TC-MAIL-1", url: "https://m/TC-MAIL-1" },
      { type: "plan", id: "X-1", url: "https://w/#X-1" },
      { type: "plan", id: "TC-2", url: "https://own" },
    ]);
    expect(c?.refs.jira).toEqual([{ type: "jira", id: "J-1", url: "" }]);
    expect(c?.refs.other).toEqual([{ type: "other", id: "O-1", url: "" }]);
  });

  it("skips invalid rule regexes when resolving", () => {
    expect(
      resolveRefUrl({ key: "p", label: "p", url: "u/{id}", rules: [{ match: "(", url: "bad" }] }, "A"),
    ).toBe("u/A");
  });

  it("splits test strings at the first ›", () => {
    expect(parseTestRef("a.spec.ts › b › c")).toEqual({ file: "a.spec.ts", title: "b › c" });
    expect(parseTestRef("just a title")).toEqual({ file: "", title: "just a title" });
    expect(parseTestRef({ title: "t" })).toEqual({ file: "", title: "t" });
  });

  it("indexes cases with their position", () => {
    const spec = normalize(demoFile());
    expect(spec.cases.map((c) => c.id)).toEqual([
      "PREP-001",
      "CHK-001",
      "CHK-002",
      "CHK-003",
      "CHK-004",
      "ADM-001",
    ]);
    expect(spec.caseById["CHK-003"]).toMatchObject({
      journeyId: "J1",
      journeyIndex: 1,
      stageIndex: 1,
      caseIndex: 1,
    });
    expect(spec.layerById.api?.label).toBe("API");
    expect(spec.variableByKey.ORDER_ID?.label).toBe("Order id");
  });

  it("has a hash that ignores key order and changes with content", () => {
    expect(normalize({ project: "a", title: "b" }).hash).toBe(normalize({ title: "b", project: "a" }).hash);
    expect(normalize({ project: "a" }).hash).not.toBe(normalize({ project: "b" }).hash);
  });

  it("never throws on partial or malformed input", () => {
    for (const input of [
      undefined,
      null,
      3,
      "x",
      [],
      {},
      { journeys: [{}] },
      { journeys: [{ stages: [{ cases: [{ checks: ["x", 1] }] }] }] },
      { layers: [null, 5] },
    ])
      expect(() => normalize(input)).not.toThrow();
    expect(normalize({}).title).toBe("Journeys");
    expect(
      normalize({ journeys: [{ stages: [{ cases: [{ checks: ["plain"] }] }] }] }).cases[0]?.checks,
    ).toEqual([{ id: "", layer: "", text: "plain" }]);
  });
});
