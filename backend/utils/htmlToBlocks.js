import { JSDOM } from 'jsdom'

// Elements that end the current line. Everything else (strong, em, a, span…) is
// inline, so its text joins the line being built.
const BLOCK_TAGS = new Set(['P', 'DIV', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'FIGURE', 'TR'])

/**
 * Flattens rich-text HTML into the only two things pdfkit can draw: lines of
 * text and images, in document order. Bold/italic/colour are dropped on
 * purpose — the PDF is Helvetica-only — but list markers are kept as text so
 * the structure still reads.
 *
 * Rows written before the editor became rich text hold plain text, which is
 * returned as a single block untouched.
 *
 * @returns {Array<{ kind: 'text', text: string } | { kind: 'image', src: string }>}
 */
export function htmlToBlocks(html) {
  if (!html || !String(html).trim()) return []
  const source = String(html)
  if (!/<[a-z!/]/i.test(source)) return [{ kind: 'text', text: source.trim() }]

  const dom = new JSDOM(`<body>${source}</body>`)
  const blocks = []
  let line = ''

  const flush = () => {
    const text = line.replace(/\s+/g, ' ').trim()
    if (text) blocks.push({ kind: 'text', text })
    line = ''
  }

  const walk = (node) => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) { line += child.nodeValue; continue }
      if (child.nodeType !== 1) continue

      const tag = child.tagName
      if (tag === 'IMG') {
        flush()
        const src = child.getAttribute('src')
        if (src) blocks.push({ kind: 'image', src })
        continue
      }
      if (tag === 'BR') { flush(); continue }
      if (tag === 'UL' || tag === 'OL') {
        flush()
        let n = 1
        for (const li of child.children) {
          if (li.tagName !== 'LI') continue
          // "-" not "•": Helvetica is Latin-1 only, so a bullet would be stripped.
          line += tag === 'OL' ? `${n++}. ` : '- '
          walk(li)
          flush()
        }
        continue
      }
      if (BLOCK_TAGS.has(tag)) { flush(); walk(child); flush(); continue }
      walk(child)
    }
  }

  walk(dom.window.document.body)
  flush()
  dom.window.close()
  return blocks
}

/** Blob id out of the editor's image src (`<API_BASE>/api/v1/blobs/123`), or null. */
export function blobIdFromSrc(src) {
  const match = /\/api\/v1\/blobs\/(\d+)/.exec(src || '')
  return match ? Number(match[1]) : null
}
