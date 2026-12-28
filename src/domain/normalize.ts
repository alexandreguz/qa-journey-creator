/**
 * Turns a journeys file (possibly a half-written draft) into a read-only model with defaults
 * filled in and lookup tables built. Never throws: anything malformed is skipped or emptied,
 * and `validate` reports it.
 */
import { DEFAULT_HOW_OPTIONS, DEFAULT_RUN_FIELDS, PALETTE } from "./defaults";
import { asArray, canonicalJson, contentHash, isRecord, safeRegExp, str, strList } from "./util";

export interface NormLayer {
  id: string;
  label: string;
  color: string;
}
export interface NormVariable {
  key: string;
  label: string;
  hint: string;
}
export interface NormRefRule {
  match: string;
  url: string;
}
export interface NormRefType {
  key: string;
  label: string;
  url: string;
  rules: NormRefRule[];
}
export interface NormRef {
  type: string;
  id: string;
  url: string;
}
export interface NormTest {
  file: string;
  title: string;
}
export interface NormCheck {
  id: string;
  layer: string;
  text: string;
}
export interface NormCase {
  id: string;
  title: string;
  note: string;
  refs: Record<string, NormRef[]>;
  tests: NormTest[];
  checks: NormCheck[];
  journeyId: string;
  journeyIndex: number;
  stageIndex: number;
  caseIndex: number;
}
export interface NormStage {
  title: string;
  cases: NormCase[];
}
export interface NormJourney {
  id: string;
  title: string;
  goal: string;
  owner: string;
  flow: string[];
  vars: string[];
  stages: NormStage[];
}
export interface NormCoverage {
  refType: string;
  ids: string[];
  file: string;
  pattern: string;
  except: string[];
}
export interface NormalizedSpec {
  project: string;
  title: string;
  instructions: string;
  links: { label: string; url: string }[];
  layers: NormLayer[];
  runFields: { key: string; label: string }[];
  howOptions: string[];
  variables: NormVariable[];
  refTypes: Record<string, NormRefType>;
  coverage: NormCoverage[];
  testsRoot: string;
  journeys: NormJourney[];
  /** Every case, in run order. */
  cases: NormCase[];
  caseById: Record<string, NormCase>;
  layerById: Record<string, NormLayer>;
  variableByKey: Record<string, NormVariable>;
  /** Stable hash of the file's content; tells whether a run was made against another version. */
  hash: string;
}

/** URL for a ref id: the first matching rule, else the type's template, else "". */
export function resolveRefUrl(refType: NormRefType | undefined, id: string): string {
  if (!refType) return "";
  for (const rule of refType.rules) {
    if (safeRegExp(rule.match)?.test(id)) return rule.url.replaceAll("{id}", id);
  }
  return refType.url ? refType.url.replaceAll("{id}", id) : "";
}

/** "file › describe › title" splits at the first " › "; a plain string is a title. */
export function parseTestRef(t: unknown): NormTest {
  if (isRecord(t)) return { file: str(t.file), title: str(t.title) };
  const s = str(t);
  const i = s.indexOf(" › ");
  return i > 0 ? { file: s.slice(0, i).trim(), title: s.slice(i + 3).trim() } : { file: "", title: s.trim() };
}

function normalizeRefs(raw: unknown, refTypes: Record<string, NormRefType>): Record<string, NormRef[]> {
  const out: Record<string, NormRef[]> = {};
  if (!isRecord(raw)) return out;
  for (const [type, value] of Object.entries(raw)) {
    out[type] = asArray(value)
      .map((item): NormRef | null => {
        const id = isRecord(item) ? str(item.id) : str(item);
        if (!id) return null;
        const override = isRecord(item) ? str(item.url) : "";
        return { type, id, url: override || resolveRefUrl(refTypes[type], id) };
      })
      .filter((r): r is NormRef => r !== null);
  }
  return out;
}

export function normalize(file: unknown): NormalizedSpec {
  const f = isRecord(file) ? file : {};

  const layers = asArray(f.layers)
    .map((l, i): NormLayer | null => {
      const o = isRecord(l) ? l : { id: l };
      const id = str(o.id);
      if (!id) return null;
      return {
        id,
        label: str(o.label) || id,
        color: str(o.color) || (PALETTE[i % PALETTE.length] ?? "#4f5862"),
      };
    })
    .filter((l): l is NormLayer => l !== null);

  const variables = asArray(f.variables)
    .filter(isRecord)
    .map((v) => ({ key: str(v.key), label: str(v.label) || str(v.key), hint: str(v.hint) }))
    .filter((v) => v.key);

  const refTypes: Record<string, NormRefType> = {};
  if (isRecord(f.refTypes)) {
    for (const [key, conf] of Object.entries(f.refTypes)) {
      const c = isRecord(conf) ? conf : {};
      refTypes[key] = {
        key,
        label: str(c.label) || key,
        url: str(c.url),
        rules: asArray(c.rules)
          .filter(isRecord)
          .map((r) => ({ match: str(r.match), url: str(r.url) })),
      };
    }
  }

  const runFields = Array.isArray(f.runFields)
    ? f.runFields.filter(isRecord).map((r) => ({ key: str(r.key), label: str(r.label) || str(r.key) }))
    : DEFAULT_RUN_FIELDS.map((r) => ({ ...r }));

  const cases: NormCase[] = [];
  const journeys = asArray(f.journeys)
    .map((j) => (isRecord(j) ? j : {}))
    .map((j, journeyIndex): NormJourney => {
      const journeyId = str(j.id);
      return {
        id: journeyId,
        title: str(j.title),
        goal: str(j.goal),
        owner: str(j.owner),
        flow: strList(j.flow),
        vars: strList(j.vars),
        stages: asArray(j.stages).map((s, stageIndex): NormStage => {
          const stage = isRecord(s) ? s : {};
          return {
            title: str(stage.title),
            cases: asArray(stage.cases).map((c, caseIndex): NormCase => {
              const cs = isRecord(c) ? c : {};
              const nc: NormCase = {
                id: str(cs.id),
                title: str(cs.title),
                note: str(cs.note),
                refs: normalizeRefs(cs.refs, refTypes),
                tests: asArray(cs.tests).map(parseTestRef),
                checks: asArray(cs.checks).map((ch) => {
                  const o = isRecord(ch) ? ch : { text: ch };
                  return { id: str(o.id), layer: str(o.layer), text: str(o.text) };
                }),
                journeyId,
                journeyIndex,
                stageIndex,
                caseIndex,
              };
              cases.push(nc);
              return nc;
            }),
          };
        }),
      };
    });

  const caseById: Record<string, NormCase> = {};
  for (const c of cases) if (c.id && !(c.id in caseById)) caseById[c.id] = c;

  return {
    project: str(f.project),
    title: str(f.title) || str(f.project) || "Journeys",
    instructions: str(f.instructions),
    links: asArray(f.links)
      .filter(isRecord)
      .map((l) => ({ label: str(l.label), url: str(l.url) })),
    layers,
    runFields,
    howOptions: Array.isArray(f.howOptions) ? strList(f.howOptions) : [...DEFAULT_HOW_OPTIONS],
    variables,
    refTypes,
    coverage: asArray(f.coverage)
      .filter(isRecord)
      .map((c) => ({
        refType: str(c.refType),
        ids: strList(c.ids),
        file: str(c.file),
        pattern: str(c.pattern),
        except: strList(c.except),
      })),
    testsRoot: str(f.testsRoot),
    journeys,
    cases,
    caseById,
    layerById: Object.fromEntries(layers.map((l) => [l.id, l])),
    variableByKey: Object.fromEntries(variables.map((v) => [v.key, v])),
    hash: contentHash(canonicalJson(file ?? null)),
  };
}
