/**
 * Validation of a journeys file.
 *
 * - `validateSync`: the schema plus structural rules (unique ids, declared layers and
 *   variables, …). Cheap enough to run on every keystroke.
 * - `validate`: adds the rules that read other files (coverage ids, automated test files)
 *   through a `ValidationContext`. When a file cannot be read the result degrades to a
 *   warning; validation never throws.
 */
import type { z } from "zod";
import { DEFAULT_COVERAGE_PATTERN } from "./defaults";
import type { Issue, IssueCode, IssuePath } from "./issues";
import { normalize, type NormalizedSpec } from "./normalize";
import { journeysFileSchema } from "./schema";
import { findVars } from "./text";
import { asArray, isRecord, joinRelative, safeRegExp, str } from "./util";

export interface ValidationContext {
  /** Text of a file relative to the journeys file's folder; null when it cannot be read. */
  readCoverageFile?(relPath: string): Promise<string | null>;
  /** Text of a file relative to the journeys file's folder; null when it does not exist. */
  readTestFile?(relPath: string): Promise<string | null>;
}

const CONTEXT_MAX = 200;

/** The raw value at a path into the file, or undefined. */
function rawAt(file: unknown, path: IssuePath): unknown {
  let node: unknown = file;
  for (const seg of path)
    node = Array.isArray(node) ? node[Number(seg)] : isRecord(node) ? node[String(seg)] : undefined;
  return node;
}

/** Journey, case and check ids found along a path into the file. */
function idsAt(file: unknown, path: IssuePath): Pick<Issue, "journeyId" | "caseId" | "checkId"> {
  const out: Pick<Issue, "journeyId" | "caseId" | "checkId"> = {};
  let node: unknown = file;
  for (let i = 0; i < path.length; i++) {
    const seg = path[i];
    if (seg === undefined) break;
    node = Array.isArray(node) ? node[Number(seg)] : isRecord(node) ? node[String(seg)] : undefined;
    const parent = path[i - 1];
    const id = isRecord(node) ? str(node.id) : "";
    if (!id || typeof seg !== "number") continue;
    if (parent === "journeys") out.journeyId = id;
    else if (parent === "cases") out.caseId = id;
    else if (parent === "checks") out.checkId = id;
  }
  return out;
}

function schemaIssue(file: unknown, zi: z.core.$ZodIssue): Issue {
  const path = zi.path.map((p) => (typeof p === "symbol" ? String(p) : p));
  const field = String(path[path.length - 1] ?? "file");
  let code: IssueCode = "schema.invalid";
  let message = zi.message;
  switch (zi.code) {
    case "invalid_type":
      if (zi.input === undefined) {
        code = "schema.required";
        message = `"${field}" is required.`;
      } else {
        code = "schema.invalidType";
        message = `"${field}" must be ${zi.expected === "record" ? "an object" : `a ${zi.expected}`}.`;
      }
      break;
    case "unrecognized_keys":
      code = "schema.unknownField";
      message = `Unknown field${zi.keys.length > 1 ? "s" : ""}: ${zi.keys.map((k) => `"${k}"`).join(", ")}.`;
      break;
    case "too_small":
      code = "schema.tooSmall";
      message =
        zi.origin === "array"
          ? `"${field}" needs at least ${String(zi.minimum)} item${Number(zi.minimum) === 1 ? "" : "s"}.`
          : `"${field}" cannot be empty.`;
      break;
    case "invalid_format":
      code = "schema.invalidFormat";
      message = `"${field}": ${zi.message}`;
      break;
    case "invalid_union":
      message = `"${field}" has an invalid value.`;
      break;
  }
  return { level: "error", code, message, path, ...idsAt(file, path) };
}

function structuralIssues(file: Record<string, unknown>, spec: NormalizedSpec): Issue[] {
  const issues: Issue[] = [];
  const add = (level: Issue["level"], code: IssueCode, message: string, path: IssuePath) =>
    issues.push({ level, code, message, path, ...idsAt(file, path) });

  const layerIds = new Set(spec.layers.map((l) => l.id));
  const varKeys = new Set(spec.variables.map((v) => v.key));
  const usedVars = new Set<string>();
  const checkVars = (text: string, path: IssuePath) => {
    for (const key of new Set(findVars(text))) {
      usedVars.add(key);
      if (!varKeys.has(key))
        add("error", "text.unknownVar", `{{${key}}} is not declared in variables.`, path);
    }
  };

  checkVars(spec.instructions, ["instructions"]);

  for (const [key, conf] of Object.entries(isRecord(file.refTypes) ? file.refTypes : {})) {
    asArray(isRecord(conf) ? conf.rules : undefined).forEach((r, i) => {
      const match = isRecord(r) ? str(r.match) : "";
      if (match && !safeRegExp(match))
        add(
          "error",
          "refType.badRule",
          `Rule ${i + 1} of ref type "${key}" is not a valid regular expression.`,
          ["refTypes", key, "rules", i, "match"],
        );
    });
  }

  const journeyIds = new Set<string>();
  const caseIds = new Set<string>();
  spec.journeys.forEach((j, ji) => {
    const jp: IssuePath = ["journeys", ji];
    if (j.id) {
      if (journeyIds.has(j.id))
        add("error", "journey.duplicateId", `Journey id "${j.id}" is used twice.`, [...jp, "id"]);
      journeyIds.add(j.id);
    }
    j.flow.forEach((l, k) => {
      if (!layerIds.has(l))
        add("error", "journey.unknownFlowLayer", `Flow layer "${l}" is not declared in layers.`, [
          ...jp,
          "flow",
          k,
        ]);
    });
    j.vars.forEach((v, k) => {
      usedVars.add(v);
      if (!varKeys.has(v))
        add("error", "journey.unknownVar", `Variable "${v}" is not declared in variables.`, [
          ...jp,
          "vars",
          k,
        ]);
    });
    checkVars(j.goal, [...jp, "goal"]);
    if (!j.stages.length)
      add("warning", "journey.noStages", `Journey "${j.id || ji + 1}" has no stages.`, [...jp, "stages"]);

    j.stages.forEach((s, si) =>
      s.cases.forEach((c, ci) => {
        const cp: IssuePath = [...jp, "stages", si, "cases", ci];
        if (c.id) {
          if (caseIds.has(c.id))
            add("error", "case.duplicateId", `Case id "${c.id}" is used twice.`, [...cp, "id"]);
          caseIds.add(c.id);
        }
        checkVars(c.note, [...cp, "note"]);
        for (const type of Object.keys(c.refs)) {
          if (!spec.refTypes[type])
            add("warning", "ref.unknownType", `Ref type "${type}" is not declared in refTypes.`, [
              ...cp,
              "refs",
              type,
            ]);
        }
        const checkIds = new Set<string>();
        c.checks.forEach((ch, k) => {
          const kp: IssuePath = [...cp, "checks", k];
          if (ch.id) {
            if (checkIds.has(ch.id))
              add("error", "check.duplicateId", `Check id "${ch.id}" is used twice in case "${c.id}".`, [
                ...kp,
                "id",
              ]);
            checkIds.add(ch.id);
          }
          // An absent text is a schema error already; only flag a text that is there but blank.
          const rawText = rawAt(file, [...kp, "text"]);
          if (typeof rawText === "string" && !rawText.trim())
            add("error", "check.missingText", "The check has no text.", [...kp, "text"]);
          if (ch.layer && !layerIds.has(ch.layer))
            add("error", "check.unknownLayer", `Layer "${ch.layer}" is not declared in layers.`, [
              ...kp,
              "layer",
            ]);
          checkVars(ch.text, [...kp, "text"]);
        });
      }),
    );
  });

  spec.variables.forEach((v, i) => {
    if (!usedVars.has(v.key))
      add("warning", "variable.unused", `Variable "${v.key}" is never used.`, ["variables", i, "key"]);
  });
  return issues;
}

/** The schema and structural rules. Synchronous and cheap. */
export function validateSync(file: unknown): Issue[] {
  if (!isRecord(file))
    return [
      {
        level: "error",
        code: "schema.invalidType",
        message: "The file must contain an object of fields.",
        path: [],
      },
    ];
  const parsed = journeysFileSchema.safeParse(file, { reportInput: true });
  const issues = parsed.success ? [] : parsed.error.issues.map((zi) => schemaIssue(file, zi));
  return [...issues, ...structuralIssues(file, normalize(file))];
}

/** Ids expected by a coverage entry, and the first line each one appears on. */
export function coverageIdsFromText(text: string, pattern: string): Map<string, string> {
  const re = safeRegExp(pattern || DEFAULT_COVERAGE_PATTERN, "g");
  const found = new Map<string, string>();
  if (!re) return found;
  for (const line of text.split(/\r?\n/)) {
    re.lastIndex = 0;
    for (const m of line.matchAll(re)) {
      const id = m[1] ?? m[0];
      if (id && !found.has(id)) found.set(id, line.trim().slice(0, CONTEXT_MAX));
    }
  }
  return found;
}

async function coverageIssues(spec: NormalizedSpec, ctx: ValidationContext): Promise<Issue[]> {
  const issues: Issue[] = [];
  const referenced = new Map<string, Set<string>>();
  for (const c of spec.cases)
    for (const [type, refs] of Object.entries(c.refs)) {
      const set = referenced.get(type) ?? new Set<string>();
      refs.forEach((r) => set.add(r.id));
      referenced.set(type, set);
    }

  for (const [i, cov] of spec.coverage.entries()) {
    const path: IssuePath = ["coverage", i];
    if (!spec.refTypes[cov.refType]) {
      issues.push({
        level: "error",
        code: "coverage.unknownRefType",
        message: `Coverage ref type "${cov.refType}" is not declared in refTypes.`,
        path: [...path, "refType"],
      });
    }
    if (cov.pattern && !safeRegExp(cov.pattern)) {
      issues.push({
        level: "error",
        code: "coverage.badPattern",
        message: "The coverage pattern is not a valid regular expression.",
        path: [...path, "pattern"],
      });
      continue;
    }
    const expected = new Map<string, string | null>(cov.ids.map((id) => [id, null]));
    if (cov.file) {
      const text = ctx.readCoverageFile ? await ctx.readCoverageFile(cov.file).catch(() => null) : null;
      if (text === null) {
        issues.push({
          level: "warning",
          code: "coverage.fileUnavailable",
          message: `Coverage file "${cov.file}" is not available: link the project folder to check it.`,
          path: [...path, "file"],
        });
      } else {
        for (const [id, line] of coverageIdsFromText(text, cov.pattern))
          if (!expected.has(id)) expected.set(id, line);
      }
    }
    const except = new Set(cov.except);
    const have = referenced.get(cov.refType) ?? new Set<string>();
    for (const [id, context] of expected) {
      if (except.has(id) || have.has(id)) continue;
      issues.push({
        level: "error",
        code: "coverage.gap",
        message: `${cov.refType} ${id} is not referenced by any case.`,
        path,
        refType: cov.refType,
        refId: id,
        context,
      });
    }
  }
  return issues;
}

async function testIssues(spec: NormalizedSpec, ctx: ValidationContext): Promise<Issue[]> {
  const read = ctx.readTestFile;
  if (!read) return [];
  const issues: Issue[] = [];
  const cache = new Map<string, Promise<string | null>>();
  for (const c of spec.cases) {
    for (const [k, t] of c.tests.entries()) {
      if (!t.file) continue;
      const path: IssuePath = [
        "journeys",
        c.journeyIndex,
        "stages",
        c.stageIndex,
        "cases",
        c.caseIndex,
        "tests",
        k,
      ];
      const ids = { journeyId: c.journeyId, caseId: c.id };
      const rel = joinRelative(spec.testsRoot || ".", t.file);
      if (rel === null) {
        issues.push({
          level: "error",
          code: "test.fileNotFound",
          message: `Test file "${t.file}" is outside the project folder.`,
          path,
          ...ids,
        });
        continue;
      }
      if (!cache.has(rel))
        cache.set(
          rel,
          read(rel).catch(() => null),
        );
      const text = await cache.get(rel);
      if (text === null || text === undefined) {
        issues.push({
          level: "error",
          code: "test.fileNotFound",
          message: `Test file "${t.file}" was not found.`,
          path,
          ...ids,
        });
        continue;
      }
      const leaf = t.title.split(" › ").pop() ?? t.title;
      // Titles built at runtime often keep their @tags apart from the text: try without them too.
      const bare = leaf.replace(/@[A-Za-z0-9_.:-]+\s*/g, "").trim();
      if (!text.includes(leaf) && !(bare && text.includes(bare))) {
        issues.push({
          level: "warning",
          code: "test.titleNotFound",
          message: `Test "${leaf}" was not found in "${t.file}".`,
          path,
          ...ids,
        });
      }
    }
  }
  return issues;
}

/** Every rule, including the ones that read coverage and test files through `ctx`. */
export async function validate(file: unknown, ctx: ValidationContext = {}): Promise<Issue[]> {
  const issues = validateSync(file);
  if (!isRecord(file)) return issues;
  const spec = normalize(file);
  const [coverage, tests] = await Promise.all([coverageIssues(spec, ctx), testIssues(spec, ctx)]);
  return [...issues, ...coverage, ...tests];
}
