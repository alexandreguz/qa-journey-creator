import { describe, expect, it } from "vitest";
import { minimalFile } from "./fixtures.test-helpers";
import { nextCaseId, slugify, uniqueCheckId, uniqueCopyId } from "./ids";

const journeyWith = (id: string, caseIds: string[]) => ({
  id,
  title: "t",
  stages: [{ cases: caseIds.map((c) => ({ id: c, title: c, checks: [{ id: "a", text: "x" }] })) }],
});

describe("nextCaseId", () => {
  it("increments the last case id of the journey, keeping the padding", () => {
    expect(nextCaseId(minimalFile({ journeys: [journeyWith("J1", ["CHK-001", "CHK-003"])] }), 0)).toBe(
      "CHK-004",
    );
    expect(nextCaseId(minimalFile({ journeys: [journeyWith("J1", ["J1-009"])] }), 0)).toBe("J1-010");
  });

  it("falls back to <journeyId>-001 when the last id has no number or the journey is empty", () => {
    expect(nextCaseId(minimalFile({ journeys: [journeyWith("J2", ["signup"])] }), 0)).toBe("J2-001");
    expect(nextCaseId(minimalFile({ journeys: [journeyWith("Flow A", [])] }), 0)).toBe("Flow-A-001");
  });

  it("is unique across the file", () => {
    const file = minimalFile({
      journeys: [journeyWith("J1", ["C-001"]), journeyWith("J2", ["C-002", "J1-001"])],
    });
    expect(nextCaseId(file, 0)).toBe("C-003");
  });
});

describe("slugify", () => {
  it("keeps up to 5 lowercase words and only [a-z0-9-]", () => {
    expect(slugify("Pay with `4242`, then see the “Thank you” page!")).toBe("pay-with-4242-then-see");
    expect(slugify("Ação é válida")).toBe("acao-e-valida");
    expect(slugify("{{ORDER_ID}} shows")).toBe("shows");
    expect(slugify("!!!")).toBe("");
  });
});

describe("uniqueCheckId / uniqueCopyId", () => {
  it("adds a numeric suffix when taken", () => {
    expect(uniqueCheckId("Order arrives", [])).toBe("order-arrives");
    expect(uniqueCheckId("Order arrives", ["order-arrives", "order-arrives-2"])).toBe("order-arrives-3");
    expect(uniqueCheckId("!!!", ["check"])).toBe("check-2");
    expect(uniqueCopyId("C-1", ["C-1"])).toBe("C-1-copy");
    expect(uniqueCopyId("C-1", ["C-1-copy"])).toBe("C-1-copy-2");
  });
});
