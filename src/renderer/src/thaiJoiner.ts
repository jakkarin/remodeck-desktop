import type { Terminal } from '@xterm/xterm'

const THAI_RUN = /[฀-๿]{2,}/g

/**
 * Ranges of Thai text for xterm's character joiner. The DOM renderer draws a joined range in a
 * single span; without it each cell gets its own span and Thai vowels and tone marks render
 * detached from their consonants. Our xterm patch spreads the span's letter-spacing per grapheme.
 */
export function thaiRanges(text: string): [number, number][] {
  const ranges: [number, number][] = []
  for (const m of text.matchAll(THAI_RUN)) ranges.push([m.index, m.index + m[0].length])
  return ranges
}

/** Registers the Thai joiner on a terminal. Returns a disposer. */
export function attachThaiJoiner(
  term: Pick<Terminal, 'registerCharacterJoiner' | 'deregisterCharacterJoiner'>
): () => void {
  const id = term.registerCharacterJoiner(thaiRanges)
  return () => term.deregisterCharacterJoiner(id)
}
