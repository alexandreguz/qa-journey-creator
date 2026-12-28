/** Reading and writing journeys files as YAML or JSON. */
import { isNode, parseDocument, stringify, visit } from "yaml";
import { DEFAULT_SCHEMA_LINE } from "./defaults";
import {
  CASE_KEY_ORDER,
  CHECK_KEY_ORDER,
  FILE_KEY_ORDER,
  JOURNEY_KEY_ORDER,
  STAGE_KEY_ORDER,
  type JourneysFile,
} from "./schema";
import { isRecord } from "./util";

export type FileFormat = "yaml" | "json";

export interface ParsedJourneys {
  /** The parsed content. Not validated: pass it to `validate`. */
  file: unknown;
  format: FileFormat;
  /** The first line when it is a `# yaml-language-server: $schema=…` comment, else null. */
  schemaLine: string | null;
  /** True when the YAML has comments other than the schema line (saving drops them). */
  hasComments: boolean;
}

export class ParseError extends Error {
  readonly line: number;
  readonly column: number;
  constructor(message: string, line: number, column: number) {
    super(message);
    this.name = "ParseError";
    this.line = line;
    this.column = column;
  }
}

const SCHEMA_LINE_RE = /^#\s*yaml-language-server:\s*\$schema=\S+/;

export function formatFromFileName(name: string): FileFormat {
  return /\.json$/i.test(name) ? "json" : "yaml";
}

function lineColumnAt(text: string, offset: number): { line: number; column: number } {
  const before = text.slice(0, Math.max(0, offset));
  const lines = before.split("\n");
  return { line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const lc = /line (\d+) column (\d+)/.exec(msg);
    const pos = /position (\d+)/.exec(msg);
    const at = lc
      ? { line: Number(lc[1]), column: Number(lc[2]) }
      : pos
        ? lineColumnAt(text, Number(pos[1]))
        : { line: 1, column: 1 };
    throw new ParseError(
      `Invalid JSON: ${msg.replace(/\s*\(line \d+ column \d+\)/, "")}`,
      at.line,
      at.column,
    );
  }
}

export function parseJourneysText(text: string, fileName: string): ParsedJourneys {
  const format = formatFromFileName(fileName);
  if (format === "json") return { file: parseJson(text), format, schemaLine: null, hasComments: false };

  const doc = parseDocument(text, { uniqueKeys: true, prettyErrors: true });
  const err = doc.errors[0];
  if (err) {
    const pos = err.linePos?.[0];
    const firstLine = err.message.split("\n")[0] ?? err.message;
    throw new ParseError(
      `Invalid YAML: ${firstLine.replace(/ at line \d+, column \d+:?$/, "")}`,
      pos?.line ?? 1,
      pos?.col ?? 1,
    );
  }

  const firstLine = text.split(/\r?\n/, 1)[0]?.trim() ?? "";
  const schemaLine = SCHEMA_LINE_RE.test(firstLine) ? firstLine : null;

  // Collect every comment line; the schema line may sit on the document or on its first node.
  const lines: string[] = [];
  const take = (c: string | null | undefined) =>
    c &&
    lines.push(
      ...c
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
    );
  take(doc.commentBefore);
  take(doc.comment);
  visit(doc, (_key, node) => {
    if (isNode(node)) {
      take(node.commentBefore);
      take(node.comment);
    }
  });
  if (schemaLine) {
    const i = lines.indexOf(schemaLine.replace(/^#\s?/, "").trim());
    if (i >= 0) lines.splice(i, 1);
  }
  const hasComments = lines.length > 0;
  return { file: doc.toJS(), format, schemaLine, hasComments };
}

/** Copy of `value` with known keys first in `order`, then any other keys, without undefined values. */
function ordered(value: Record<string, unknown>, order: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of order) if (value[k] !== undefined) out[k] = value[k];
  for (const [k, v] of Object.entries(value)) if (!(k in out) && v !== undefined) out[k] = v;
  return out;
}

const mapItems = (v: unknown, fn: (item: Record<string, unknown>) => Record<string, unknown>) =>
  Array.isArray(v) ? v.map((item) => (isRecord(item) ? fn(item) : item)) : v;

/** The file with keys in the documented order at every level; values are kept as they are. */
export function canonicalOrder(file: JourneysFile | Record<string, unknown>): Record<string, unknown> {
  const f = ordered(file as Record<string, unknown>, FILE_KEY_ORDER);
  if (f.journeys !== undefined)
    f.journeys = mapItems(f.journeys, (j) => {
      const jo = ordered(j, JOURNEY_KEY_ORDER);
      if (jo.stages !== undefined)
        jo.stages = mapItems(jo.stages, (s) => {
          const so = ordered(s, STAGE_KEY_ORDER);
          if (so.cases !== undefined)
            so.cases = mapItems(so.cases, (c) => {
              const co = ordered(c, CASE_KEY_ORDER);
              if (co.checks !== undefined)
                co.checks = mapItems(co.checks, (ch) => ordered(ch, CHECK_KEY_ORDER));
              return co;
            });
          return so;
        });
      return jo;
    });
  return f;
}

export interface SerializeOptions {
  /** Kept as the first YAML line; the default schema line is written when null. */
  schemaLine: string | null;
}

/**
 * Writes the file. Keys follow the documented order and every value is kept, so parsing
 * the output gives back the same content. YAML comments other than the schema line are not
 * kept.
 */
export function serializeJourneys(
  file: JourneysFile | Record<string, unknown>,
  format: FileFormat,
  opts: SerializeOptions,
): string {
  const value = canonicalOrder(file);
  if (format === "json") return `${JSON.stringify(value, null, 2)}\n`;
  return `${opts.schemaLine ?? DEFAULT_SCHEMA_LINE}\n${stringify(value, { lineWidth: 0 })}`;
}
