import { describe, it, expect } from '@jest/globals'
import { linkCitationMarkers, sanitizeDraftHtml } from '#services/skripsi/v2/sectionAssistantV2Service'
import { stripCitationMarkers } from '#services/skripsi/v2/citations/deleteSkripsiCitationV2Service'

// The draft arrives numbered against the model's own source list, always
// starting at [1], and those numbers are not what the report prints: Vancouver
// shows "[3]", APA shows "(Smith, 2019)", and APA's alphabetical order moves
// the number inside it. So the marker is replaced by a node carrying the
// citation's id, and the editor renders the text from whatever style is set.
// Getting this wrong points a student's citation at the wrong paper silently,
// which is the exact problem the "trace referensi" feedback was about - hence
// a test rather than a read-through.
const source = (id, number, marker) => ({
  id,
  number,
  marker: marker ?? `[${number}]`,
  title: `Source ${number}`,
  url: `https://x/${number}`,
})

describe('linkCitationMarkers', () => {
  it('points each marker at the citation it was saved as', () => {
    const html = '<p>Rabdomiolisis dapat terjadi.[1] Pendekatan ABCDE dipakai.[2]</p>'

    // This report already held three sources, so the draft's two land at 4 and 5.
    expect(linkCitationMarkers(html, [source(41, 4), source(42, 5)])).toBe(
      '<p>Rabdomiolisis dapat terjadi.<span data-citation-id="41">[4]</span>'
      + ' Pendekatan ABCDE dipakai.<span data-citation-id="42">[5]</span></p>',
    )
  })

  it('writes the author-date marker when that is what the style prints', () => {
    expect(linkCitationMarkers('<p>Demam berdarah.[1]</p>', [source(7, 1, '(Smith, 2019)')]))
      .toBe('<p>Demam berdarah.<span data-citation-id="7">(Smith, 2019)</span></p>')
  })

  it('rewrites in one pass, so a produced marker is never matched again', () => {
    const html = '<p>Satu.[1] Dua.[2] Tiga.[3]</p>'

    // [1] becomes [2] here; a second pass would then treat it as source two.
    const linked = linkCitationMarkers(html, [source(1, 2), source(2, 3), source(3, 4)])

    expect(linked).toContain('Satu.<span data-citation-id="1">[2]</span>')
    expect(linked).toContain('Dua.<span data-citation-id="2">[3]</span>')
    expect(linked).toContain('Tiga.<span data-citation-id="3">[4]</span>')
  })

  it('drops a marker whose source could not be saved rather than pointing it elsewhere', () => {
    expect(linkCitationMarkers('<p>Satu.[1] Dua.[2]</p>', [null, source(42, 5)]))
      .toBe('<p>Satu. Dua.<span data-citation-id="42">[5]</span></p>')
  })

  it('removes a marker past the end of the source list', () => {
    // Either the model invented it, or the "maksimal sumber" cap trimmed the
    // source it pointed at. Both leave a number the reference list cannot
    // answer, which is worse in a report than no marker at all.
    expect(linkCitationMarkers('<p>Satu.[9]</p>', [source(41, 4)])).toBe('<p>Satu.</p>')
  })

  it('escapes a marker so an author name can never close the span early', () => {
    expect(linkCitationMarkers('<p>Satu.[1]</p>', [source(8, 1, '(Smith & <b>Co</b>, 2019)')]))
      .toBe('<p>Satu.<span data-citation-id="8">(Smith &amp; &lt;b&gt;Co&lt;/b&gt;, 2019)</span></p>')
  })
})

describe('sanitizeDraftHtml', () => {
  it('keeps a citation span and nothing else about it', () => {
    const html = '<p>Satu.<span data-citation-id="41" onclick="x()" class="evil">[4]</span></p>'

    expect(sanitizeDraftHtml(html))
      .toBe('<p>Satu.<span data-citation-id="41">[4]</span></p>')
  })

  it('drops a span that carries no citation id, closing tag and all ignored', () => {
    // The orphan </span> is left behind: a one-pass strip cannot know whether
    // the tag it opened was kept. Every HTML parser drops it, so it costs
    // nothing - asserted here so the output is not mistaken for a bug.
    expect(sanitizeDraftHtml('<p>Satu <span style="color:red">dua</span> tiga.</p>'))
      .toBe('<p>Satu dua</span> tiga.</p>')
  })

  it('still strips the tags and attributes it always did', () => {
    expect(sanitizeDraftHtml('<p onclick="x()">Satu <script>alert(1)</script><div>dua</div></p>'))
      .toBe('<p>Satu alert(1)dua</p>')
  })
})

// Deleting a source takes its markers out of the paragraphs with it. The regex
// is the whole implementation, so the cases that would quietly eat a
// neighbouring marker - or the sentence around it - are the ones worth pinning.
describe('stripCitationMarkers', () => {
  it('takes out the marker and nothing else', () => {
    const html = '<p>Rabdomiolisis dapat terjadi.<span data-citation-id="41">[4]</span> Lalu ABCDE.</p>'

    expect(stripCitationMarkers(html, 41)).toBe('<p>Rabdomiolisis dapat terjadi. Lalu ABCDE.</p>')
  })

  it('leaves the markers pointing at other sources', () => {
    const html = '<p>Satu.<span data-citation-id="4">[1]</span>'
      + 'Dua.<span data-citation-id="41">[2]</span></p>'

    // "4" must not match inside "41" - the closing quote is what stops it.
    expect(stripCitationMarkers(html, 4)).toBe('<p>Satu.Dua.<span data-citation-id="41">[2]</span></p>')
  })

  it('matches however the editor wrote the span', () => {
    const html = '<p>A.<span class="rte-inline-cite" data-citation-id="7" data-citation-missing="true">'
      + '(Smith, 2019)</span>B.<span data-citation-id="7">(Smith, 2019)</span></p>'

    expect(stripCitationMarkers(html, 7)).toBe('<p>A.B.</p>')
  })

  it('survives a section that was never written in', () => {
    expect(stripCitationMarkers(null, 7)).toBe('')
  })
})
