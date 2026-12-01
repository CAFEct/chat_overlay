export const USER_COLOR_COUNT = 9;

/**
 * Deterministic FNV-1a hash -> stable palette index (0-8).
 * Same authorId/name always yields the same color, across reloads.
 */
export function userColorIndex(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) % USER_COLOR_COUNT;
}

/** CSS variable reference for the user's palette color. */
export function userColorVar(key: string): string {
  return `var(--user-${userColorIndex(key)})`;
}
