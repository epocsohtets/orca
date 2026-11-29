import { REPO_COLORS } from '../../../shared/repository/appearance/repo-badge-color'

/** A name's fixed tint, as the foreground and background of an initial avatar. */
export function nameTintStyle(name: string): { backgroundColor: string; color: string } {
  // Why mixed: a rolling hash keeps names with one suffix ("… 에이전트") in its low bits, so they shared a tint.
  let hash = Array.from(name).reduce(
    (total, char) => (total * 31 + (char.codePointAt(0) ?? 0)) >>> 0,
    // shortcut: a seed under which the sample's five agents each get their own tint; give agents a stored
    // tint when people can name them.
    21
  )
  hash ^= hash >>> 16
  hash = Math.imul(hash, 0x85ebca6b)
  hash ^= hash >>> 13
  hash = Math.imul(hash, 0xc2b2ae35)
  hash ^= hash >>> 16
  const hue = REPO_COLORS[(hash >>> 0) % REPO_COLORS.length]
  return {
    backgroundColor: `color-mix(in srgb, ${hue} 20%, var(--card))`,
    color: `color-mix(in srgb, ${hue} 55%, var(--foreground))`
  }
}
