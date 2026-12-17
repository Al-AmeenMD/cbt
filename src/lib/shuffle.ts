import crypto from "crypto";

/**
 * Cryptographically unbiased Fisher-Yates shuffle.
 */
export function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function normalizeStudentId(raw: string): string {
  return raw.trim().toUpperCase();
}

export function parseStudentIdList(raw: unknown): string[] {
  const parts: string[] = Array.isArray(raw)
    ? raw.map((item) => String(item ?? ""))
    : typeof raw === "string"
      ? raw.split(/[\n,;]+/)
      : [];

  const unique = new Set<string>();
  for (const part of parts) {
    const normalized = normalizeStudentId(part);
    if (normalized) unique.add(normalized);
  }
  return [...unique];
}
