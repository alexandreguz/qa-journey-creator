import { describe, expect, it } from "vitest";
import { PALETTE, projectIdFromName, skeletonFile } from "./defaults";
import { countIssues } from "./issues";
import { findVars, paragraphs, tokenizeInline } from "./text";
import { canonicalJson, contentHash, joinRelative, safeRegExp } from "./util";
import { validateSync } from "./validate";

/** WCAG relative luminance contrast between a hex color and white. */
function contrastWithWhite(hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = ch.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const [r = 0, g = 0, b = 0] = lin;
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (l + 0.05);
}

describe("defaults", () => {
  it("has 8 palette colors readable with white text (AA)", () => {
    expect(PALETTE).toHaveLength(8);
    for (const c of PALETTE) expect(contrastWithWhite(c), c).toBeGreaterThanOrEqual(4.5);
  });

  it("makes project ids and a valid skeleton", () => {
    expect(projectIdFromName("  Loja Ação 2! ")).toBe("loja-acao-2");
    expect(projectIdFromName("!!!")).toBe("project");
    const file = skeletonFile("My Shop");
    expect(file.project).toBe("my-shop");
    // The skeleton has no cases yet: valid apart from nothing.
    expect(validateSync(file)).toEqual([]);
  });
});

describe("text", () => {
  it("finds vars", () => {
    expect(findVars("{{A}} and {{B_2}} and {{A}} {{bad-key}}")).toEqual(["A", "B_2", "A"]);
    expect(findVars(undefined)).toEqual([]);
  });

  it("tokenizes inline markup without HTML", () => {
    expect(tokenizeInline("Run `GET /x` as **admin** for {{ID}} <b>")).toEqual([
      { type: "text", value: "Run " },
      { type: "code", value: "GET /x" },
      { type: "text", value: " as " },
      { type: "bold", value: "admin" },
      { type: "text", value: " for " },
      { type: "var", key: "ID" },
      { type: "text", value: " <b>" },
    ]);
    expect(tokenizeInline("")).toEqual([]);
  });

  it("splits paragraphs on blank lines", () => {
    expect(paragraphs("a\nb\n\n  \nc")).toEqual(["a\nb", "c"]);
  });
});

describe("util", () => {
  it("joins relative paths and refuses to leave the root", () => {
    expect(joinRelative(".", "a/b.md")).toBe("a/b.md");
    expect(joinRelative("e2e", "../tests/x.ts")).toBe("tests/x.ts");
    expect(joinRelative("e2e", "./x\\y.ts")).toBe("e2e/x/y.ts");
    expect(joinRelative(".", "../x")).toBeNull();
    expect(joinRelative(".", "/etc/passwd")).toBeNull();
    expect(joinRelative(".", "C:\\x")).toBeNull();
  });

  it("hashes and orders deterministically", () => {
    expect(contentHash("a")).toHaveLength(16);
    expect(contentHash("a")).not.toBe(contentHash("b"));
    expect(canonicalJson({ b: 1, a: [{ d: 1, c: 2 }] })).toBe('{"a":[{"c":2,"d":1}],"b":1}');
    expect(safeRegExp("(")).toBeNull();
  });

  it("counts issues", () => {
    expect(
      countIssues(
        validateSync({
          project: "p",
          journeys: [{ id: "J", title: "t", stages: [] }],
          variables: [{ key: "X" }],
        }),
      ),
    ).toEqual({
      errors: 0,
      warnings: 2,
    });
  });
});

describe("issueLocation", () => {
  it("prefers ids, then the section", async () => {
    const { issueLocation } = await import("./issues");
    expect(issueLocation({ path: [], journeyId: "J1", caseId: "C-1", checkId: "pay" })).toBe(
      "J1 › C-1 › check pay",
    );
    expect(issueLocation({ path: ["journeys", 0, "id"], journeyId: "J1" })).toBe("J1");
    expect(issueLocation({ path: ["coverage", 0, "file"] })).toBe("Coverage 1");
    expect(issueLocation({ path: ["refTypes", "plan", "rules"] })).toBe("Ref types › plan");
    expect(issueLocation({ path: ["project"] })).toBe("Project");
    expect(issueLocation({ path: ["weird"] })).toBe("weird");
    expect(issueLocation({ path: [] })).toBe("File");
  });
});
