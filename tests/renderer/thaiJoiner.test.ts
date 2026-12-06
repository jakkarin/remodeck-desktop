import { describe, it, expect, vi } from 'vitest'
import { attachThaiJoiner, thaiRanges } from '../../src/renderer/src/thaiJoiner'

describe('thaiRanges', () => {
  it('returns each run of Thai characters', () => {
    const text = 'git ข้อจำกัด ok ไม่ได้'
    expect(thaiRanges(text).map(([a, b]) => text.slice(a, b))).toEqual(['ข้อจำกัด', 'ไม่ได้'])
  })

  it('ignores text without Thai and single Thai characters', () => {
    expect(thaiRanges('hello world')).toEqual([])
    expect(thaiRanges('a ก b')).toEqual([])
  })
})

describe('attachThaiJoiner', () => {
  it('registers the joiner and deregisters it on dispose', () => {
    const term = { registerCharacterJoiner: vi.fn(() => 7), deregisterCharacterJoiner: vi.fn() }
    const detach = attachThaiJoiner(term)
    expect(term.registerCharacterJoiner).toHaveBeenCalledWith(thaiRanges)
    detach()
    expect(term.deregisterCharacterJoiner).toHaveBeenCalledWith(7)
  })
})
