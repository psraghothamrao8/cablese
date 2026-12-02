import { describe, it, expect } from 'vitest'
import fc from 'fast-check'

describe('toolchain smoke test', () => {
  it('fast-check runs a property', () => {
    fc.assert(fc.property(fc.integer(), fc.integer(), (a, b) => a + b === b + a))
    expect(true).toBe(true)
  })
})
