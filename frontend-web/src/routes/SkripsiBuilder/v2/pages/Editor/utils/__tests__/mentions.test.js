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

// The menu is open only while something still matches — that predicate lives in
// useMentions, but what decides it is these two functions, so this is where the
// behaviour the student sees is pinned down.
describe('menu menutup sendiri', () => {
  const options = ['Kasus PBL', 'Daftar referensi', '2.2 Tinjauan Pustaka']
  const matchCount = (text) => {
    const query = findMentionQuery(text)
    return query === null ? 0 : options.filter(label => matchesMentionQuery(label, query)).length
  }

  it('terbuka penuh begitu "@" diketik', () => {
    expect(matchCount('Ringkas @')).toBe(3)
  })

  it('menyaring sambil diketik', () => {
    expect(matchCount('Ringkas @tinjauan')).toBe(1)
  })

  it('tetap terbuka walau judulnya mengandung spasi', () => {
    expect(matchCount('Ringkas @2.2 Tinjauan')).toBe(1)
  })

  // Ini yang dulu bikin dropdown menggantung: "@xyz " tidak cocok apa pun,
  // tapi query-nya masih ada, jadi menunya tidak pernah menutup.
  it('menutup setelah kata yang tidak cocok', () => {
    expect(matchCount('Ringkas @xyz')).toBe(0)
    expect(matchCount('Ringkas @xyz ')).toBe(0)
    expect(matchCount('Ringkas @xyz lalu jelaskan')).toBe(0)
  })

  it('terbuka lagi kalau dihapus balik ke yang cocok', () => {
    expect(matchCount('Ringkas @kas')).toBe(1)
  })

  it('menutup di baris baru', () => {
    expect(matchCount('Ringkas @kasus\nlalu')).toBe(0)
  })
})
