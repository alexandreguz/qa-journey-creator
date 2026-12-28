/** Text helpers: `{{VAR}}` placeholders and the inline markup used in instructions and checks. */

const VAR_RE = /\{\{([A-Za-z0-9_]+)\}\}/g;

/** Keys of every `{{KEY}}` in the text, in order, with repeats. */
export function findVars(text: string | undefined): string[] {
  if (!text) return [];
  return Array.from(text.matchAll(VAR_RE), (m) => m[1] ?? "");
}

export type InlineToken =
  | { type: "text"; value: string }
  | { type: "code"; value: string }
  | { type: "bold"; value: string }
  | { type: "var"; key: string };

const INLINE_RE = /`([^`]+)`|\*\*([^*]+)\*\*|\{\{([A-Za-z0-9_]+)\}\}/g;

/**
 * Splits text into plain, `code`, **bold** and {{VAR}} tokens. Renderers turn tokens into
 * elements, so user text is never injected as HTML.
 */
export function tokenizeInline(text: string): InlineToken[] {
  const out: InlineToken[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE_RE)) {
    const at = m.index;
    if (at > last) out.push({ type: "text", value: text.slice(last, at) });
    if (m[1] !== undefined) out.push({ type: "code", value: m[1] });
    else if (m[2] !== undefined) out.push({ type: "bold", value: m[2] });
    else out.push({ type: "var", key: m[3] ?? "" });
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ type: "text", value: text.slice(last) });
  return out;
}

/** Paragraphs split on blank lines. */
export function paragraphs(text: string | undefined): string[] {
  return (text ?? "")
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}
