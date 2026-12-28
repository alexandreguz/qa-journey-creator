/** Id helpers: suggestions for new cases and checks that stay unique. */
import { normalize } from "./normalize";

/** Lowercase words joined by "-", at most `maxWords` words; only [a-z0-9-]. */
export function slugify(text: string, maxWords = 5): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\{\{[A-Za-z0-9_]+\}\}/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, maxWords)
    .join("-");
}

/** `base`, else `base-2`, `base-3`, … whichever is not taken. */
function firstFree(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

/** Adds `step` to the trailing number of `id`, keeping its zero padding. Null without a trailing number. */
function bump(id: string, step: number): string | null {
  const m = /^(.*?)(\d+)$/.exec(id);
  if (!m) return null;
  const [, prefix = "", digits = ""] = m;
  return prefix + String(Number(digits) + step).padStart(digits.length, "0");
}

/**
 * Suggested id for a new case in a journey: the last case id in that journey plus one
 * (`CHK-003` → `CHK-004`), else `<journeyId>-001`. Always unique in the file.
 */
export function nextCaseId(file: unknown, journeyIndex: number): string {
  const spec = normalize(file);
  const taken = new Set(spec.cases.map((c) => c.id));
  const journey = spec.journeys[journeyIndex];
  const last = journey?.stages
    .flatMap((s) => s.cases)
    .filter((c) => c.id)
    .at(-1)?.id;
  let candidate = last ? bump(last, 1) : null;
  if (!candidate) {
    const prefix = (journey?.id || `J${journeyIndex + 1}`).replace(/[^A-Za-z0-9._:-]+/g, "-");
    candidate = `${prefix}-001`;
  }
  while (taken.has(candidate)) candidate = bump(candidate, 1) ?? `${candidate}-2`;
  return candidate;
}

/** Id for a check from its text, unique among `existing` (the other check ids of the case). */
export function uniqueCheckId(text: string, existing: Iterable<string>): string {
  return firstFree(slugify(text) || "check", new Set(existing));
}

/** Id for a copy: `<id>-copy`, then `<id>-copy-2`, … unique among `existing`. */
export function uniqueCopyId(id: string, existing: Iterable<string>): string {
  return firstFree(`${id}-copy`, new Set(existing));
}
