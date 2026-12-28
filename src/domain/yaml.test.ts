import { parse } from "yaml";
import { describe, expect, it } from "vitest";
import { DEFAULT_SCHEMA_LINE } from "./defaults";
import { demoText } from "./fixtures.test-helpers";
import { canonicalOrder, ParseError, parseJourneysText, serializeJourneys } from "./yaml";

describe("parseJourneysText", () => {
  it("parses the demo, keeps the schema line and sees its other comments", () => {
    const r = parseJourneysText(demoText, "demo.yaml");
    expect(r.format).toBe("yaml");
    expect(r.schemaLine).toMatch(/^# yaml-language-server: \$schema=https:/);
    expect(r.hasComments).toBe(true);
    expect((r.file as { project: string }).project).toBe("demo-shop");
  });

  it("tells comments from # inside strings", () => {
    expect(parseJourneysText('project: p\nurl: "x#{id}"\n', "a.yml").hasComments).toBe(false);
    expect(parseJourneysText("project: p # note\n", "a.yml").hasComments).toBe(true);
    expect(parseJourneysText("project: p\nlist:\n  # inside\n  - a\n", "a.yml").hasComments).toBe(true);
    expect(parseJourneysText(`${DEFAULT_SCHEMA_LINE}\nproject: p\n`, "a.yaml")).toMatchObject({
      hasComments: false,
      schemaLine: DEFAULT_SCHEMA_LINE,
    });
  });

  it("throws ParseError with line and column for YAML and JSON", () => {
    const yamlErr = (() => {
      try {
        parseJourneysText("project: p\njourneys: [\n  a: b: c\n", "x.yaml");
      } catch (e) {
        return e;
      }
    })();
    expect(yamlErr).toBeInstanceOf(ParseError);
    expect((yamlErr as ParseError).line).toBeGreaterThan(1);

    const dup = () => parseJourneysText("project: a\nproject: b\n", "x.yaml");
    expect(dup).toThrow(ParseError);

    try {
      parseJourneysText('{\n  "project": "p",\n  oops\n}', "x.json");
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ParseError);
      expect((e as ParseError).line).toBe(3);
      expect((e as ParseError).message).toMatch(/^Invalid JSON/);
    }
  });

  it("reads JSON by extension", () => {
    expect(parseJourneysText('{"project":"p"}', "x.JSON")).toEqual({
      file: { project: "p" },
      format: "json",
      schemaLine: null,
      hasComments: false,
    });
  });
});

describe("serializeJourneys", () => {
  it("round-trips the demo to the same content", () => {
    const { file, schemaLine } = parseJourneysText(demoText, "demo.yaml");
    const out = serializeJourneys(file as Record<string, unknown>, "yaml", { schemaLine });
    expect(out.split("\n")[0]).toBe(schemaLine);
    expect(parse(out)).toEqual(file);
    expect(parseJourneysText(out, "demo.yaml").file).toEqual(file);
  });

  it("adds the default schema line and orders keys", () => {
    const out = serializeJourneys(
      {
        journeys: [
          {
            stages: [{ cases: [{ checks: [{ text: "t", id: "a" }], title: "c", id: "C" }] }],
            title: "J",
            id: "J1",
          },
        ],
        project: "p",
        extra: 1,
      },
      "yaml",
      { schemaLine: null },
    );
    const lines = out.split("\n");
    expect(lines[0]).toBe(DEFAULT_SCHEMA_LINE);
    expect(lines[1]).toBe("project: p");
    expect(lines[2]).toBe("journeys:");
    expect(out).toMatch(/- id: J1\n\s+title: J\n\s+stages:/);
    expect(out).toMatch(/- id: a\n\s+text: t/);
    expect(out.trimEnd().endsWith("extra: 1")).toBe(true);
  });

  it("writes JSON with 2 spaces and a trailing newline, without undefined values", () => {
    expect(
      serializeJourneys({ title: undefined, project: "p" } as Record<string, unknown>, "json", {
        schemaLine: null,
      }),
    ).toBe('{\n  "project": "p"\n}\n');
  });

  it("canonicalOrder keeps non-object items as they are", () => {
    expect(canonicalOrder({ journeys: [1, { title: "t", id: "x" }] })).toEqual({
      journeys: [1, { id: "x", title: "t" }],
    });
  });
});
