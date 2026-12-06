import { describe, it, expect, vi } from 'vitest'
import { attachOsc52, parseOsc52 } from '../../src/renderer/src/terminalOsc52'

const b64 = (s: string): string => btoa(String.fromCharCode(...new TextEncoder().encode(s)))

describe('parseOsc52', () => {
  it('decodes UTF-8 text, including Thai', () => {
    expect(parseOsc52('c;' + b64('hello'))).toBe('hello')
    expect(parseOsc52('c;' + b64('สวัสดี ok'))).toBe('สวัสดี ok')
    expect(parseOsc52(';' + b64('no target'))).toBe('no target')
    expect(parseOsc52('pc;' + b64('multi'))).toBe('multi')
  })

  it('ignores clipboard read requests', () => {
    expect(parseOsc52('c;?')).toBeNull()
  })

  it('ignores empty, malformed and invalid payloads', () => {
    expect(parseOsc52('c;')).toBeNull()
    expect(parseOsc52('no-separator')).toBeNull()
    expect(parseOsc52('c;not base64!')).toBeNull()
  })

  it('tolerates line breaks inside the base64', () => {
    const encoded = b64('wrapped text')
    expect(parseOsc52('c;' + encoded.slice(0, 4) + '\n' + encoded.slice(4))).toBe('wrapped text')
  })
})

describe('attachOsc52', () => {
  const setup = (): {
    handler: (data: string) => boolean
    writeText: ReturnType<typeof vi.fn>
    dispose: ReturnType<typeof vi.fn>
    detach: () => void
  } => {
    let handler: (data: string) => boolean = () => false
    const dispose = vi.fn()
    const registerOscHandler = vi.fn((ident: number, cb: (data: string) => boolean) => {
      expect(ident).toBe(52)
      handler = cb
      return { dispose }
    })
    const writeText = vi.fn()
    const detach = attachOsc52({ parser: { registerOscHandler } }, writeText)
    return { handler: (d) => handler(d), writeText, dispose, detach }
  }

  it('writes copied text to the clipboard', () => {
    const { handler, writeText } = setup()
    expect(handler('c;' + b64('copied'))).toBe(true)
    expect(writeText).toHaveBeenCalledWith('copied')
  })

  it('does not touch the clipboard on a read request', () => {
    const { handler, writeText } = setup()
    expect(handler('c;?')).toBe(true)
    expect(writeText).not.toHaveBeenCalled()
  })

  it('disposes the handler', () => {
    const { detach, dispose } = setup()
    detach()
    expect(dispose).toHaveBeenCalled()
  })
})
