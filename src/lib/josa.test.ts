import { describe, expect, it } from 'vitest'
import { roParticle } from './josa'

describe('roParticle', () => {
  it('받침 없음 → 로', () => {
    expect(roParticle('문화')).toBe('로')
    expect(roParticle('바')).toBe('로')
  })
  it('ㄹ 받침 → 로', () => {
    expect(roParticle('축제일')).toBe('로')
  })
  it('그 외 받침 → 으로', () => {
    expect(roParticle('체험')).toBe('으로')
    expect(roParticle('오락')).toBe('으로')
    expect(roParticle('쇼핑')).toBe('으로')
  })
  it('한글이 아니면 로', () => {
    expect(roParticle('BBQ')).toBe('로')
    expect(roParticle('')).toBe('로')
  })
})
