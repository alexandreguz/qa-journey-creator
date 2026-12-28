import Ajv from "ajv";
import { describe, expect, it } from "vitest";
import { demoFile, minimalFile } from "./fixtures.test-helpers";
import { journeysFileSchema, journeysJsonSchema } from "./schema";

describe("journeysFileSchema", () => {
  it("accepts the demo and a minimal file", () => {
    expect(journeysFileSchema.safeParse(demoFile()).success).toBe(true);
    expect(journeysFileSchema.safeParse(minimalFile()).success).toBe(true);
  });

  it("rejects unknown keys with their path", () => {
    const file = minimalFile({ foo: 1 });
    const r = journeysFileSchema.safeParse(file);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]).toMatchObject({ code: "unrecognized_keys", keys: ["foo"], path: [] });
  });

  it("enforces id patterns", () => {
    expect(journeysFileSchema.safeParse(minimalFile({ project: "has space" })).success).toBe(false);
    expect(journeysFileSchema.safeParse(minimalFile({}, { id: "bad id" })).success).toBe(false);
    expect(
      journeysFileSchema.safeParse(minimalFile({}, { checks: [{ id: "a/b", text: "x" }] })).success,
    ).toBe(false);
    expect(journeysFileSchema.safeParse(minimalFile({}, { id: "TC:1.a_b-c" })).success).toBe(true);
  });

  it("requires at least one journey and one check per case", () => {
    expect(journeysFileSchema.safeParse({ project: "p", journeys: [] }).success).toBe(false);
    expect(journeysFileSchema.safeParse(minimalFile({}, { checks: [] })).success).toBe(false);
  });
});

describe("journeysJsonSchema", () => {
  const ajv = new Ajv({ allErrors: true, strict: false });
  const check = ajv.compile(journeysJsonSchema());

  it("is draft-07 and validates the demo", () => {
    expect(journeysJsonSchema().$schema).toBe("http://json-schema.org/draft-07/schema#");
    expect(check(demoFile())).toBe(true);
  });

  it("rejects what the Zod schema rejects", () => {
    expect(check(minimalFile({ foo: 1 }))).toBe(false);
    expect(check(minimalFile({ project: "has space" }))).toBe(false);
  });
});
