/**
 * Stable 32-bit FNV-1a hash.
 *
 * The upstream TypeDuck implementations use language-specific hashes for
 * SQLite lookup keys.  Swift's Hasher is randomly seeded, so this port uses a
 * deterministic hash for both database generation and runtime queries.
 *
 * Keep this file in sync with tools/build_database.py.
 */

const FNV_OFFSET: number = 0x811C9DC5;
const FNV_PRIME: number = 0x01000193;

export function stableHash(text: string): number {
  let hash: number = FNV_OFFSET;
  for (let i = 0; i < text.length; i++) {
    hash = hash ^ text.charCodeAt(i);
    // 32-bit FNV multiplication. Math.imul is exact for 32-bit operands.
    hash = Math.imul(hash, FNV_PRIME);
  }
  // Convert to an unsigned 32-bit integer.
  return hash >>> 0;
}
