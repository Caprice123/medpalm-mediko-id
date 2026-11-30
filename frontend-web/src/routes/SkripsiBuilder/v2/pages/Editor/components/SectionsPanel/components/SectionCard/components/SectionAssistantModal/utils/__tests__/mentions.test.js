import { describe, it, expect } from 'vitest'
import { findMentionQuery, insertMention, matchesMentionQuery } from '../mentions'

describe('findMentionQuery', () => {
  it('opens on a bare @', () => {
    expect(findMentionQuery('uraikan dari @')).toBe('')
  })

  it('keeps spaces in the query, because section titles have them', () => {
    expect(findMentionQuery('lihat @tinjauan pus')).toBe('tinjauan pus')
  })

  it('is closed when there is no @ at all', () => {
    expect(findMentionQuery('tulis patofisiologi')).toBeNull()
  })

  it('ignores an @ inside a word, so an email address opens nothing', () => {
    expect(findMentionQuery('kirim ke dosen@kampus.ac.id')).toBeNull()
  })

  it('reads the last mention, not the first', () => {
    expect(findMentionQuery('@Kasus lalu @refe')).toBe('refe')
  })
})

describe('insertMention', () => {
  it('replaces the half-typed query and keeps the text before it', () => {
    expect(insertMention('uraikan dari @kas', 'Kasus')).toBe('uraikan dari @Kasus ')
  })

  it('inserts a label that contains spaces as one label', () => {
    expect(insertMention('bandingkan @tinjauan', 'Tinjauan Pustaka'))
      .toBe('bandingkan @Tinjauan Pustaka ')
  })

  it('leaves text alone when no mention is being typed', () => {
    expect(insertMention('tulis draf', 'Kasus')).toBe('tulis draf')
  })
})

describe('matchesMentionQuery', () => {
  it('shows everything on an empty query', () => {
    expect(matchesMentionQuery('Kasus', '')).toBe(true)
  })

  it('matches case-insensitively anywhere in the label', () => {
    expect(matchesMentionQuery('2. Tinjauan Pustaka', 'pustaka')).toBe(true)
  })

  it('rejects a query the label does not contain', () => {
    expect(matchesMentionQuery('Kasus', 'referensi')).toBe(false)
  })
})
