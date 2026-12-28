import demoText from "../../examples/demo-shop.yaml?raw";
import { parseJourneysText } from "./yaml";

export { demoText };

export function demoFile(): Record<string, unknown> {
  return structuredClone(parseJourneysText(demoText, "demo-shop.yaml").file) as Record<string, unknown>;
}

/** The smallest valid file, with optional overrides of the top level and of its first case. */
export function minimalFile(
  top: Record<string, unknown> = {},
  firstCase: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    project: "p",
    journeys: [
      {
        id: "J1",
        title: "Journey",
        stages: [
          {
            title: "S",
            cases: [{ id: "C-001", title: "Case", checks: [{ id: "a", text: "Check" }], ...firstCase }],
          },
        ],
      },
    ],
    ...top,
  };
}
