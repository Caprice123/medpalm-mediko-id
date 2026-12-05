import { describe, it, expect } from '@jest/globals'
import { htmlToBlocks, blobIdFromSrc } from '#utils/htmlToBlocks'

// The answer-key PDF is Helvetica-only pdfkit, which cannot render HTML. Since
// the Challenge explanation editor became rich text, every pembahasan that
// reaches a student's inbox passes through this flattening first — so a dropped
// image or a swallowed list item means the student silently gets a pembahasan
// that is missing part of the answer.

describe('htmlToBlocks', () => {
  it('passes plain text through, for rows written before the editor was rich text', () => {
    expect(htmlToBlocks('RCA memperdarahi dinding inferior.'))
      .toEqual([{ kind: 'text', text: 'RCA memperdarahi dinding inferior.' }])
  })

  it('returns nothing for empty input', () => {
    expect(htmlToBlocks('')).toEqual([])
    expect(htmlToBlocks('   ')).toEqual([])
    expect(htmlToBlocks(null)).toEqual([])
    expect(htmlToBlocks(undefined)).toEqual([])
  })

  it('collapses inline marks into the line and splits on paragraphs', () => {
    expect(htmlToBlocks('<p>ST elevasi di <strong>II, III, aVF</strong> = infark <em>inferior</em>.</p><p>LAD beda.</p>'))
      .toEqual([
        { kind: 'text', text: 'ST elevasi di II, III, aVF = infark inferior.' },
        { kind: 'text', text: 'LAD beda.' },
      ])
  })

  it('keeps images in document order', () => {
    expect(htmlToBlocks('<p>Lihat EKG:</p><img src="https://api.x/api/v1/blobs/42"><p>Elevasi jelas.</p>'))
      .toEqual([
        { kind: 'text', text: 'Lihat EKG:' },
        { kind: 'image', src: 'https://api.x/api/v1/blobs/42' },
        { kind: 'text', text: 'Elevasi jelas.' },
      ])
  })

  it('splits the text around an image sitting inside a paragraph', () => {
    expect(htmlToBlocks('<p>Sebelum<img src="/api/v1/blobs/7">sesudah</p>'))
      .toEqual([
        { kind: 'text', text: 'Sebelum' },
        { kind: 'image', src: '/api/v1/blobs/7' },
        { kind: 'text', text: 'sesudah' },
      ])
  })

  it('turns list markers into text, since Helvetica would strip a bullet', () => {
    expect(htmlToBlocks('<ul><li>RCA</li><li>LAD</li></ul><ol><li>Pertama</li><li>Kedua</li></ol>'))
      .toEqual([
        { kind: 'text', text: '- RCA' },
        { kind: 'text', text: '- LAD' },
        { kind: 'text', text: '1. Pertama' },
        { kind: 'text', text: '2. Kedua' },
      ])
  })

  it('keeps both levels of a nested list', () => {
    expect(htmlToBlocks('<ul><li>Induk<ul><li>Anak</li></ul></li></ul>'))
      .toEqual([{ kind: 'text', text: '- Induk' }, { kind: 'text', text: '- Anak' }])
  })

  it('drops the empty paragraphs the editor leaves behind', () => {
    expect(htmlToBlocks('<p>Satu</p><p></p><p>  </p><p>Dua</p>'))
      .toEqual([{ kind: 'text', text: 'Satu' }, { kind: 'text', text: 'Dua' }])
  })

  it('breaks a line on <br> and on headings or quotes', () => {
    expect(htmlToBlocks('<p>Baris satu<br>Baris dua</p>'))
      .toEqual([{ kind: 'text', text: 'Baris satu' }, { kind: 'text', text: 'Baris dua' }])
    expect(htmlToBlocks('<h3>Judul</h3><blockquote>Kutipan</blockquote>'))
      .toEqual([{ kind: 'text', text: 'Judul' }, { kind: 'text', text: 'Kutipan' }])
  })
})

describe('blobIdFromSrc', () => {
  it('reads the blob id out of an editor image src', () => {
    expect(blobIdFromSrc('https://api.mediko.id/api/v1/blobs/123')).toBe(123)
    expect(blobIdFromSrc('/api/v1/blobs/9')).toBe(9)
  })

  it('returns null for anything that is not a blob url', () => {
    expect(blobIdFromSrc('https://cdn.example/foo.png')).toBeNull()
    expect(blobIdFromSrc(null)).toBeNull()
  })
})
