import { describe, it, expect, vi, afterEach } from 'vitest'
import { loadThaiTerminalFont, THAI_TERMINAL_FONT } from '../../src/renderer/src/thaiFont'

afterEach(() => vi.useRealTimers())

describe('loadThaiTerminalFont', () => {
  it('loads regular and bold with a Thai sample so unicode-range matches', async () => {
    const load = vi.fn(() => Promise.resolve([]))
    await loadThaiTerminalFont({ load })
    expect(load).toHaveBeenCalledWith(`400 16px "${THAI_TERMINAL_FONT}"`, 'ก')
    expect(load).toHaveBeenCalledWith(`700 16px "${THAI_TERMINAL_FONT}"`, 'ก')
  })

  it('resolves when loading fails', async () => {
    await expect(
      loadThaiTerminalFont({ load: () => Promise.reject(new Error('x')) })
    ).resolves.toBe(undefined)
  })

  it('resolves after the timeout when loading hangs', async () => {
    vi.useFakeTimers()
    const done = loadThaiTerminalFont({ load: () => new Promise(() => {}) }, 500)
    vi.advanceTimersByTime(500)
    await expect(done).resolves.toBe(undefined)
  })

  it('resolves without a FontFaceSet', async () => {
    await expect(loadThaiTerminalFont(undefined)).resolves.toBe(undefined)
  })
})
