export const THAI_TERMINAL_FONT = 'Tlwg Typewriter Thai'

/**
 * Loads the bundled Thai terminal font (see assets/thai-mono.css). Its unicode-range makes the
 * browser fetch it only once Thai text is drawn, but xterm measures and caches glyph widths on
 * first use, so a late load would leave Thai measured with the fallback font. Resolves when both
 * weights are loaded, on failure, or after `timeoutMs`, so startup never waits on it for long.
 */
export function loadThaiTerminalFont(
  fonts: Pick<FontFaceSet, 'load'> | undefined = globalThis.document?.fonts,
  timeoutMs = 1000
): Promise<void> {
  if (!fonts) return Promise.resolve()
  const load = Promise.all(
    [400, 700].map((weight) => fonts.load(`${weight} 16px "${THAI_TERMINAL_FONT}"`, 'ก'))
  ).then(
    () => undefined,
    () => undefined
  )
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, timeoutMs))
  return Promise.race([load, timeout])
}
