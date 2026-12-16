/**
 * canonical.ts
 *
 * Produces a deterministic UTF-8 JSON string from any object by recursively
 * sorting all object keys. Arrays preserve their order (sorting array elements
 * would change semantics). This is the ONLY serialisation that must be used
 * before hashing or signing — never use JSON.stringify directly on a payload.
 */

/**
 * Recursively sort object keys and return a canonical JSON string.
 * Arrays keep element order. Primitives pass through unchanged.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }

  const obj = value as Record<string, unknown>;
  return Object.keys(obj)
    .sort()
    .reduce<Record<string, unknown>>((acc, key) => {
      acc[key] = sortKeys(obj[key]);
      return acc;
    }, {});
}
