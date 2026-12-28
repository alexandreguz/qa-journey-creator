/** Small helpers for reading untrusted, possibly half-filled data without throwing. */

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function asArray(v: unknown): unknown[] {
  if (v === undefined || v === null) return [];
  return Array.isArray(v) ? v : [v];
}

export function str(v: unknown): string {
  return typeof v === "string" ? v : typeof v === "number" ? String(v) : "";
}

export function strList(v: unknown): string[] {
  return asArray(v).map(str).filter(Boolean);
}

/** Compiles a user-provided regex; null when it is invalid. */
export function safeRegExp(source: string, flags?: string): RegExp | null {
  try {
    return new RegExp(source, flags);
  } catch {
    return null;
  }
}

/** JSON with sorted object keys, so equal values always give the same text. */
export function canonicalJson(v: unknown): string {
  return JSON.stringify(v, (_k, value: unknown) =>
    isRecord(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((k) => [k, value[k]]),
        )
      : value,
  );
}

/** 64-bit FNV-1a (two 32-bit passes with different offsets), as 16 hex chars. Not cryptographic. */
export function contentHash(text: string): string {
  const pass = (seed: number) => {
    let h = seed >>> 0;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, "0");
  };
  return pass(0x811c9dc5) + pass(0x050c5d1f);
}

/**
 * Joins a relative path onto a base folder path, both with "/" separators.
 * Returns null when the result would leave the root (too many "..") or `rel` is absolute.
 */
export function joinRelative(base: string, rel: string): string | null {
  if (rel.startsWith("/") || /^[A-Za-z]:[\\/]/.test(rel)) return null;
  const parts: string[] = [];
  for (const seg of `${base}/${rel}`.replace(/\\/g, "/").split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      if (!parts.length) return null;
      parts.pop();
    } else parts.push(seg);
  }
  return parts.join("/");
}
