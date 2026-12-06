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

export type Osc52Options = {
  /** Checked for each copy; when false the copy is dropped and onBlocked is called. */
  allow?: () => boolean
  onCopied?: (text: string) => void
  onBlocked?: () => void
}

/**
 * Lets programs in the terminal (Claude Code, opencode, tmux, vim over SSH) copy to the local
 * clipboard with OSC 52, which xterm.js ignores without a handler. Write only: read requests are
 * never answered. `copy` should not need window focus (the app uses Electron's main-process
 * clipboard). Returns a disposer.
 */
export function attachOsc52(
  term: { parser: Pick<Terminal['parser'], 'registerOscHandler'> },
  copy: (text: string) => void,
  opts: Osc52Options = {}
): () => void {
  const handler: IDisposable = term.parser.registerOscHandler(52, (data) => {
    const text = parseOsc52(data)
    if (!text) return true
    if (opts.allow && !opts.allow()) {
      opts.onBlocked?.()
      return true
    }
    copy(text)
    opts.onCopied?.(text)
    return true
  })
  return () => handler.dispose()
}

const LINE_BREAK = /\r\n|[\r\n\u2028\u2029]/g
const HIDDEN = /[\p{Cc}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu

/** Runs of one character at least this long are shown as `c×n`. */
const MIN_RUN = 10

/**
 * Shortens runs of one character, such as a TUI's ─── rule line picked up by a mouse selection.
 * Space runs show as ␣×n, so padding cannot push the rest of the text past the cut. Each
 * shortened run is one item, so the cut never separates it from its count.
 */
function collapseRuns(chars: string[]): string[] {
  const out: string[] = []
  for (let i = 0; i < chars.length;) {
    let end = i + 1
    while (end < chars.length && chars[end] === chars[i]) end++
    const n = end - i
    if (n >= MIN_RUN) out.push(`${chars[i] === ' ' ? '␣' : chars[i]}×${n}`)
    else out.push(...chars.slice(i, end))
    i = end
  }
  return out
}

/**
 * One-line preview of copied text for the copy notice, so the user sees what a program put on
 * the clipboard before pasting it. Line breaks show as ⏎ (pasted into a shell, a line break runs
 * the command); control and bidi characters, which could hide or reorder text, show as U+FFFD;
 * long runs of one character are shortened. Text longer than `max` items is cut, with its full
 * length added.
 */
export function copyPreview(text: string, max = 80): string {
  const shown = collapseRuns(
    Array.from(text.replace(LINE_BREAK, '⏎').replace(/\t/g, ' ').replace(HIDDEN, '\ufffd'))
  )
  if (shown.length <= max) return shown.join('')
  return `${shown.slice(0, max - 1).join('')}… (${Array.from(text).length} characters)`
}

/** How long after the user's last key or click in a terminal it may copy. */
export const OSC52_INPUT_WINDOW_MS = 5000

/**
 * Allows OSC 52 only while the window is focused and shortly after the user pressed a key or a
 * mouse button in `el`, so a program on the remote host cannot silently replace the clipboard
 * (e.g. swap in a command just before the user pastes it into a local shell). Claude Code's
 * /copy and its mouse selection both follow user input. DOM events are used rather than xterm's
 * onData, which also fires for automatic replies that the remote can trigger (e.g. DA queries).
 */
export function createOsc52InputGate(
  el: HTMLElement,
  opts: { windowMs?: number; now?: () => number; hasFocus?: () => boolean } = {}
): { allow: () => boolean; dispose: () => void } {
  const windowMs = opts.windowMs ?? OSC52_INPUT_WINDOW_MS
  const now = opts.now ?? Date.now
  const hasFocus = opts.hasFocus ?? (() => document.hasFocus())
  let last = -Infinity
  const mark = (): void => {
    last = now()
  }
  const events = ['keydown', 'mousedown', 'mouseup'] as const
  for (const e of events) el.addEventListener(e, mark, true)
  return {
    allow: () => hasFocus() && now() - last <= windowMs,
    dispose: () => {
      for (const e of events) el.removeEventListener(e, mark, true)
    }
  }
}
