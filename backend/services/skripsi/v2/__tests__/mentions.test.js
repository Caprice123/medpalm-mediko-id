import { describe, it, expect } from '@jest/globals'
import { normalizeMentions, replaceMentions, selectionFromMentions } from '#services/skripsi/v2/sectionAssistantV2Service'

// The "@" menu replaced the context picker, so these two functions are now the
// only thing deciding what the model is given and what it thinks the student
// pointed at. A label eaten by a shorter one, or a mention whose section is
// someone else's, is a wrong answer that reads as a correct one — hence tests
// rather than a read-through.
const titles = new Map([
  [418, '2.2 Tinjauan Pustaka'],
  [419, '2.2'],
])

describe('normalizeMentions', () => {
  it('tells "no mentions field" apart from "mentioned nothing"', () => {
    expect(normalizeMentions(undefined)).toBeNull()
    expect(normalizeMentions(null)).toBeNull()
    expect(normalizeMentions([])).toEqual([])
  })

  it('drops entries with an unknown type, no label, or no section id', () => {
    const mentions = normalizeMentions([
      { type: 'case', label: 'Kasus PBL' },
      { type: 'diagram', label: 'Diagram' },
      { type: 'section', label: '' },
      { type: 'section', label: 'Tanpa id' },
      { type: 'section', label: '2.2 Tinjauan Pustaka', sectionId: '418' },
    ])

    expect(mentions).toEqual([
      { type: 'case', label: 'Kasus PBL', sectionId: null },
      { type: 'section', label: '2.2 Tinjauan Pustaka', sectionId: 418 },
    ])
  })

  it('keeps one mention per section, so a label typed twice is attached once', () => {
    const mentions = normalizeMentions([
      { type: 'section', label: '2.2 Tinjauan Pustaka', sectionId: 418 },
      { type: 'section', label: '2.2 Tinjauan Pustaka', sectionId: 418 },
      { type: 'case', label: 'Kasus PBL' },
      { type: 'case', label: 'Kasus PBL' },
    ])

    expect(mentions).toHaveLength(2)
  })
})

describe('selectionFromMentions', () => {
  it('maps the three kinds onto the context selection', () => {
    const mentions = normalizeMentions([
      { type: 'case', label: 'Kasus PBL' },
      { type: 'citations', label: 'Daftar referensi' },
      { type: 'section', label: '2.2 Tinjauan Pustaka', sectionId: 418 },
    ])

    expect(selectionFromMentions(mentions)).toEqual({
      case: true,
      citations: true,
      sectionIds: [418],
    })
  })

  it('attaches nothing when nothing was mentioned', () => {
    expect(selectionFromMentions([])).toEqual({ case: false, citations: false, sectionIds: [] })
  })
})

describe('replaceMentions', () => {
  it('rewrites a label to the words the context block titles that piece with', () => {
    const mentions = normalizeMentions([
      { type: 'case', label: 'Kasus PBL' },
      { type: 'section', label: '2.2 Tinjauan Pustaka', sectionId: 418 },
    ])

    expect(replaceMentions('uraikan @Kasus PBL, jangan ulang @2.2 Tinjauan Pustaka', mentions, titles))
      .toBe('uraikan Kasus PBL, jangan ulang bagian "2.2 Tinjauan Pustaka"')
  })

  it('replaces the longest label first, so a short title does not eat a long one', () => {
    const mentions = normalizeMentions([
      { type: 'section', label: '2.2', sectionId: 419 },
      { type: 'section', label: '2.2 Tinjauan Pustaka', sectionId: 418 },
    ])

    expect(replaceMentions('bandingkan @2.2 Tinjauan Pustaka dengan @2.2', mentions, titles))
      .toBe('bandingkan bagian "2.2 Tinjauan Pustaka" dengan bagian "2.2"')
  })

  it('keeps the student\'s own words when the section no longer exists', () => {
    const mentions = normalizeMentions([{ type: 'section', label: '2.9 Dihapus', sectionId: 999 }])

    expect(replaceMentions('lanjutkan @2.9 Dihapus', mentions, titles)).toBe('lanjutkan @2.9 Dihapus')
  })

  it('leaves an "@" nobody mentioned alone', () => {
    const mentions = normalizeMentions([{ type: 'case', label: 'Kasus PBL' }])

    expect(replaceMentions('kirim ke dosen@kampus.ac.id', mentions, titles))
      .toBe('kirim ke dosen@kampus.ac.id')
  })
})
