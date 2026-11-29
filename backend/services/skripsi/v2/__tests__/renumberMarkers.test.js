import { describe, it, expect } from '@jest/globals'
import { renumberMarkers } from '#services/skripsi/v2/sectionAssistantV2Service'

// The draft arrives numbered against the model's own source list, always
// starting at [1]. The report's reference list is shared, so the same [1] in
// the document usually means a different source. Getting this wrong points a
// student's citation at the wrong paper silently, which is the exact problem
// the "trace referensi" feedback was about — hence a test rather than a
// read-through.
const source = (number) => ({ number, title: `Source ${number}`, url: `https://x/${number}` })

describe('renumberMarkers', () => {
  it('shifts markers to the positions the sources were saved at', () => {
    const html = '<p>Rabdomiolisis dapat terjadi.[1] Pendekatan ABCDE dipakai.[2]</p>'

    // This report already held three sources, so the draft's two land at 4 and 5.
    expect(renumberMarkers(html, [source(4), source(5)]))
      .toBe('<p>Rabdomiolisis dapat terjadi.[4] Pendekatan ABCDE dipakai.[5]</p>')
  })

  it('remaps in one pass, so a new number is never remapped again', () => {
    // The trap: replacing one at a time turns [1] into [2], which the next
    // round then matches and turns into [1] — swapping them back.
    const html = '<p>A.[1] B.[2]</p>'

    expect(renumberMarkers(html, [source(2), source(1)])).toBe('<p>A.[2] B.[1]</p>')
  })

  it('repeats the same marker everywhere it appears', () => {
    const html = '<p>A.[1] B.[2] C.[1]</p>'

    expect(renumberMarkers(html, [source(7), source(8)])).toBe('<p>A.[7] B.[8] C.[7]</p>')
  })

  it('drops a marker whose source could not be saved rather than mispointing it', () => {
    const html = '<p>A.[1] B.[2]</p>'

    // A full reference list, or a failed metadata lookup, leaves a null here.
    expect(renumberMarkers(html, [null, source(4)])).toBe('<p>A. B.[4]</p>')
  })

  it('leaves a marker the model invented beyond its own source list alone', () => {
    const html = '<p>A.[1] B.[9]</p>'

    expect(renumberMarkers(html, [source(3)])).toBe('<p>A.[3] B.[9]</p>')
  })

  it('returns the draft untouched when it carries no markers', () => {
    const html = '<p>Tidak ada sitasi di sini.</p>'

    expect(renumberMarkers(html, [source(1)])).toBe(html)
  })
})
