import PDFDocument from 'pdfkit'

// Helvetica only covers Latin-1 (U+0000–U+00FF). Strip anything outside that
// range so pdfkit doesn't emit garbled bytes (e.g. ⭐ → "+P").
function t(text) {
  if (!text) return ''
  return text.replace(/[^\x00-\xFF]/g, '').trim()
}

const PAGE_W = 595
const MARGIN = 40
const CW = PAGE_W - MARGIN * 2   // 515pt usable width
const MAX_Y = 820                  // page break threshold (A4 = 842, leave 22pt bottom)
const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E']

const C = {
  primary:       '#0369a1',
  purple:        '#7c3aed',
  success:       '#16a34a',
  danger:        '#dc2626',
  successBg:     '#f0fdf4',
  dangerBg:      '#fff7f7',
  successBorder: '#bbf7d0',
  dangerBorder:  '#fecaca',
  scoreBg:       '#f0f9ff',
  scoreBorder:   '#bae6fd',
  gray:          '#6b7280',
  dark:          '#111827',
  text:          '#374151',
  white:         '#ffffff',
  lightGray:     '#e5e7eb',
}

function normalizeReferences(references) {
  if (!Array.isArray(references)) return []
  return references
    .map(r => {
      if (!r) return null
      if (typeof r === 'string') return { label: r, url: null }
      const label = t(r.label) || t(r.url) || ''
      const url = r.url || null
      if (!label && !url) return null
      return { label: label || url, url }
    })
    .filter(Boolean)
}

const EXP_IMG_MAX_H = 180
const EXP_IMG_GAP_TOP = 8
const EXP_IMG_GAP_BOTTOM = 12
const EXP_GAP_TOP = 6          // above "Pembahasan:"
const EXP_GAP_BOTTOM = 12      // below the last line, before "Referensi:"

// The explanation arrives pre-flattened into text lines and image buffers (the
// editor is rich text, pdfkit is not). A caller still passing a plain
// `explanation` string — or a row written before the editor changed — collapses
// to one text block.
function explanationBlocks(q) {
  if (Array.isArray(q.explanationBlocks)) return q.explanationBlocks
  return q.explanation ? [{ kind: 'text', text: q.explanation }] : []
}

// How tall `doc.image(..., { fit })` will actually draw this buffer. Reserving a
// flat maximum instead would leave a hole under every wide, short image.
function explanationImageHeight(doc, buffer) {
  try {
    const img = doc.openImage(buffer)
    const scale = Math.min((CW - 20) / img.width, EXP_IMG_MAX_H / img.height)
    return img.height * scale
  } catch {
    return 0
  }
}

// Must stay in step with the explanation render loop; the measure pass adds its
// own slack on top so a drift costs whitespace, not a clipped card.
function blockHeight(doc, b) {
  if (b.kind === 'image') {
    const h = explanationImageHeight(doc, b.buffer)
    return h ? EXP_IMG_GAP_TOP + h + EXP_IMG_GAP_BOTTOM : 0
  }
  const text = t(b.text)
  if (!text) return 0
  return doc.heightOfString(text, { width: CW - 20 }) + 4
}

function measureCardHeight(doc, q) {
  const qTextW = CW - 88

  doc.font('Helvetica-Bold').fontSize(12)
  const qTextH = doc.heightOfString(`${q.num}. ${t(q.questionText) || '(tanpa teks)'}`, { width: qTextW })

  const expBlocks = explanationBlocks(q)
  let expH = 0
  if (expBlocks.length) {
    doc.font('Helvetica').fontSize(10)
    expH = EXP_GAP_TOP + 14 + expBlocks.reduce((sum, b) => sum + blockHeight(doc, b), 0) + EXP_GAP_BOTTOM + 4
  }

  const refs = normalizeReferences(q.references)
  let refH = 0
  if (refs.length) {
    doc.font('Helvetica').fontSize(9)
    refH = 14
    refs.forEach((r, i) => {
      refH += doc.heightOfString(`${i + 1}. ${r.label}`, { width: CW - 40 }) + 2
    })
    refH += 12
  }

  let h = 24                                     // top + bottom padding
  h += qTextH + 10                               // question text
  if (q.questionImageBuffer) h += 210            // question image (200 + 10 gap)
  if (!q.isCorrect) h += 20                      // "jawaban kamu" line
  h += 20                                        // "jawaban benar" line
  if (q.optionImageBuffers?.length) {
    for (const buf of q.optionImageBuffers) {
      if (buf) h += 146                          // 16 label + 120 img + 10 gap
    }
  }
  h += expH
  h += refH

  return Math.ceil(h) + 8                        // small safety buffer
}

function ensureSpace(doc, y, needed) {
  if (y + needed > MAX_Y) {
    doc.addPage()
    return MARGIN
  }
  return y
}

export function generateChallengeAnswerKeyPdf({ userName, challengeTitle, score, finalRank, questions }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: true })
    const chunks = []
    doc.on('data', c => chunks.push(c))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)

    // ── HEADER ──────────────────────────────────────────────────────────────
    const headerGrad = doc.linearGradient(0, 0, PAGE_W, 80)
    headerGrad.stop(0, '#0369a1').stop(1, '#15803d')
    doc.rect(0, 0, PAGE_W, 80).fill(headerGrad)
    doc.font('Helvetica-Bold').fontSize(22).fillColor(C.white)
      .text('MedPal', 0, 22, { align: 'center', width: PAGE_W })
    doc.font('Helvetica').fontSize(11).fillColor('#c7e6f7')
      .text('Platform Belajar Medis', 0, 50, { align: 'center', width: PAGE_W })

    let y = 100

    // ── TITLE ───────────────────────────────────────────────────────────────
    doc.font('Helvetica-Bold').fontSize(18).fillColor(C.dark)
      .text('Kunci Jawaban', MARGIN, y, { align: 'center', width: CW })
    y += 28
    doc.font('Helvetica').fontSize(12).fillColor(C.gray)
      .text(t(challengeTitle), MARGIN, y, { align: 'center', width: CW })
    y += 24
    doc.font('Helvetica').fontSize(11).fillColor(C.text)
      .text(
        `Halo ${t(userName)}, challenge telah berakhir. Berikut adalah kunci jawaban beserta pembahasannya.`,
        MARGIN, y, { width: CW }
      )
    y += 40

    // ── SCORE BOX ───────────────────────────────────────────────────────────
    doc.rect(MARGIN, y, CW, 64).fill(C.scoreBg)
    doc.rect(MARGIN, y, CW, 64).stroke(C.scoreBorder)

    const half = CW / 2

    doc.font('Helvetica-Bold').fontSize(26).fillColor(C.primary)
      .text(String(score), MARGIN, y + 8, { width: half, align: 'center' })
    doc.font('Helvetica').fontSize(10).fillColor(C.gray)
      .text('Total Poin', MARGIN, y + 42, { width: half, align: 'center' })

    doc.moveTo(MARGIN + half, y + 10).lineTo(MARGIN + half, y + 54).stroke(C.scoreBorder)

    doc.font('Helvetica-Bold').fontSize(26).fillColor(C.purple)
      .text(`#${finalRank ?? '-'}`, MARGIN + half, y + 8, { width: half, align: 'center' })
    doc.font('Helvetica').fontSize(10).fillColor(C.gray)
      .text('Peringkat Akhir', MARGIN + half, y + 42, { width: half, align: 'center' })

    y += 80

    // ── SECTION HEADING ─────────────────────────────────────────────────────
    y = ensureSpace(doc, y, 40)
    doc.font('Helvetica-Bold').fontSize(14).fillColor(C.dark)
      .text('Pembahasan Soal', MARGIN, y)
    y += 28

    // ── QUESTIONS ───────────────────────────────────────────────────────────
    for (const q of questions) {
      const cardH = measureCardHeight(doc, q)

      // If card doesn't fit on the remaining page, start a new one
      if (y + cardH > MAX_Y) {
        doc.addPage()
        y = MARGIN
      }

      const isCorrect = q.isCorrect
      const bgColor     = isCorrect ? C.successBg     : C.dangerBg
      const borderColor = isCorrect ? C.successBorder : C.dangerBorder
      const statusColor = isCorrect ? C.success       : C.danger
      const badgeText   = isCorrect ? 'Benar'          : 'Salah'

      // Card background (drawn first so text renders on top)
      doc.rect(MARGIN, y, CW, cardH).fill(bgColor)
      doc.rect(MARGIN, y, CW, cardH).stroke(borderColor)

      let cy = y + 12

      // Badge (top-right corner)
      const badgeW = 60
      const badgeX = MARGIN + CW - badgeW - 8
      doc.rect(badgeX, cy, badgeW, 18).fill(statusColor)
      doc.font('Helvetica-Bold').fontSize(9).fillColor(C.white)
        .text(badgeText, badgeX, cy + 5, { width: badgeW, align: 'center' })

      // Question text
      const qTextW = CW - badgeW - 28
      const qText = `${q.num}. ${t(q.questionText) || '(tanpa teks)'}`
      doc.font('Helvetica-Bold').fontSize(12).fillColor(C.dark)
        .text(qText, MARGIN + 10, cy, { width: qTextW })
      doc.font('Helvetica-Bold').fontSize(12)
      cy += doc.heightOfString(qText, { width: qTextW }) + 10

      // Question image
      if (q.questionImageBuffer) {
        try {
          doc.image(q.questionImageBuffer, MARGIN + 10, cy, { fit: [CW - 20, 200] })
        } catch (e) {
          console.warn(`[PDF] Skipping question image for Q${q.num}:`, e.message)
        }
        cy += 210
      }

      // Answer lines
      if (!isCorrect) {
        doc.font('Helvetica').fontSize(11).fillColor(C.gray)
          .text('Jawaban kamu:  ', MARGIN + 10, cy, { continued: true })
        doc.font('Helvetica-Bold').fillColor(C.danger)
          .text(t(q.selectedOption) || 'Tidak dijawab')
        cy += 20
      }

      doc.font('Helvetica').fontSize(11).fillColor(C.gray)
        .text('Jawaban benar:  ', MARGIN + 10, cy, { continued: true })
      doc.font('Helvetica-Bold').fillColor(C.success)
        .text(t(q.correctOption) || '-')
      cy += 20

      // Option images
      if (q.optionImageBuffers?.length) {
        for (let i = 0; i < q.optionImageBuffers.length; i++) {
          const buf = q.optionImageBuffers[i]
          if (!buf) continue
          doc.font('Helvetica-Bold').fontSize(11).fillColor(C.text)
            .text(`Pilihan ${OPTION_LABELS[i] ?? i}:`, MARGIN + 10, cy)
          cy += 16
          try {
            doc.image(buf, MARGIN + 10, cy, { fit: [CW - 20, 120] })
          } catch (e) {
            console.warn(`[PDF] Skipping option image ${i} for Q${q.num}:`, e.message)
          }
          cy += 130
        }
      }

      // Explanation box
      const expBlocks = explanationBlocks(q)
      if (expBlocks.length) {
        cy += EXP_GAP_TOP
        // Everything in a card shares one left edge at +10 — question, answers, images.
        doc.font('Helvetica-Bold').fontSize(10).fillColor(C.primary)
          .text('Pembahasan:', MARGIN + 10, cy)
        cy += 14
        for (const b of expBlocks) {
          if (b.kind === 'image') {
            const imgH = explanationImageHeight(doc, b.buffer)
            if (!imgH) {
              console.warn(`[PDF] Skipping unreadable explanation image for Q${q.num}`)
              continue
            }
            cy += EXP_IMG_GAP_TOP
            doc.image(b.buffer, MARGIN + 10, cy, { fit: [CW - 20, EXP_IMG_MAX_H] })
            cy += imgH + EXP_IMG_GAP_BOTTOM
            continue
          }
          const text = t(b.text)
          if (!text) continue
          doc.font('Helvetica').fontSize(10).fillColor(C.text)
            .text(text, MARGIN + 10, cy, { width: CW - 20 })
          cy += doc.heightOfString(text, { width: CW - 20 }) + 4
        }
        cy += EXP_GAP_BOTTOM
      }

      // References list
      const refs = normalizeReferences(q.references)
      if (refs.length) {
        doc.font('Helvetica-Bold').fontSize(9).fillColor(C.purple)
          .text('Referensi:', MARGIN + 10, cy)
        cy += 14
        doc.font('Helvetica').fontSize(9).fillColor(C.text)
        refs.forEach((r, i) => {
          const line = `${i + 1}. ${r.label}`
          const lineH = doc.heightOfString(line, { width: CW - 40 })
          if (r.url) {
            doc.fillColor(C.primary).text(line, MARGIN + 18, cy, { width: CW - 40, link: r.url, underline: true })
          } else {
            doc.fillColor(C.text).text(line, MARGIN + 18, cy, { width: CW - 40 })
          }
          cy += lineH + 2
        })
        cy += 12
      }

      y += cardH + 12
    }

    // ── FOOTER ──────────────────────────────────────────────────────────────
    y = ensureSpace(doc, y, 40)
    doc.moveTo(MARGIN, y).lineTo(MARGIN + CW, y).stroke(C.lightGray)
    y += 12
    doc.font('Helvetica').fontSize(10).fillColor(C.gray)
      .text(
        'Dokumen ini dikirim otomatis oleh MedPal. © 2026 MedPal. All rights reserved.',
        MARGIN, y, { align: 'center', width: CW }
      )

    doc.end()
  })
}
