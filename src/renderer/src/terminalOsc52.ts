import type { IDisposable, Terminal } from '@xterm/xterm'

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/

/**
 * Text to copy from an OSC 52 payload (`<targets>;<base64>`), or null when there is nothing to
 * write: a clipboard read request (`?`), which is never answered so remote programs cannot read the
 * local clipboard; an empty payload; or invalid base64. The data is UTF-8.
 */
export function parseOsc52(data: string): string | null {
  const sep = data.indexOf(';')
  if (sep < 0) return null
  const payload = data.slice(sep + 1).replace(/\s/g, '')
  if (!payload || payload === '?' || !BASE64.test(payload)) return null
  try {
    const bytes = Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))
    return new TextDecoder().decode(bytes)
  } catch {
    return null
  }
}

/**
 * Lets programs in the terminal (Claude Code, opencode, tmux, vim over SSH) copy to the local
 * clipboard with OSC 52, which xterm.js ignores without a handler. Write only: read requests are
 * never answered. `copy` should not need window focus (the app uses Electron's main-process
 * clipboard), since a remote program may copy while the window is in the background.
 * Returns a disposer.
 */
export function attachOsc52(
  term: { parser: Pick<Terminal['parser'], 'registerOscHandler'> },
  copy: (text: string) => void
): () => void {
  const handler: IDisposable = term.parser.registerOscHandler(52, (data) => {
    const text = parseOsc52(data)
    if (text) copy(text)
    return true
  })
  return () => handler.dispose()
}
