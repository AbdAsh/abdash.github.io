import { describe, it, expect } from 'vitest'
import { TAB_TO_HASH } from './legacy'

describe('old ?tab= links', () => {
  it('sends each of the five old tabs to a chapter', () => {
    expect(TAB_TO_HASH).toEqual({
      about: '',
      experience: '#experience',
      projects: '#projects',
      skills: '#skills',
      ai: '#labs',
    })
  })
})
