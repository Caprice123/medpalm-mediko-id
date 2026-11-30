import prisma from '#prisma/client'
import { BaseService } from '#services/baseService'
import { NotFoundError } from '#errors/notFoundError'

// Dropping a source from the daftar pustaka. The rest are renumbered so the
// saved order stays dense — that order is the Vancouver numbering, and a gap in
// it would show up in the generated list.
//
// Markers already in the paragraphs are nodes holding a citation id, not the
// text "[3]", so the renumbering above reaches the survivors on its own — every
// marker pointing at a kept source reads its new number without the paragraph
// being touched.
//
// The markers pointing at THIS source are taken out of the paragraphs here.
// Doing it on the server rather than in the editor is what makes it safe: the
// browser cannot tell "this id is gone" from "the reference list has not
// arrived yet", and guessing wrong there would strip every marker in the
// report.
export class DeleteSkripsiCitationV2Service extends BaseService {
  static async call({ citationId, userId }) {
    const citation = await prisma.skripsi_citations.findFirst({
      where: {
        id: parseInt(citationId),
        skripsi_set: { user_id: userId, is_deleted: false },
      },
    })

    if (!citation) {
      throw new NotFoundError('Referensi tidak ditemukan')
    }

    let rewritten = []

    await prisma.$transaction(async (tx) => {
      // Narrowed in SQL first so a report with thirty sections is not read
      // whole to rewrite the two that cite this source. The closing quote is
      // part of the needle on purpose: without it, deleting id 4 would match
      // id 41 as well.
      const affected = await tx.skripsi_sections.findMany({
        where: {
          set_id: citation.set_id,
          content: { contains: `data-citation-id="${citation.id}"` },
        },
        select: { id: true, content: true },
      })

      rewritten = affected.map(section => ({
        id: section.id,
        content: stripCitationMarkers(section.content, citation.id),
      }))

      for (const section of rewritten) {
        await tx.skripsi_sections.update({
          where: { id: section.id },
          data: { content: section.content, updated_at: new Date() },
        })
      }

      await tx.skripsi_citations.delete({ where: { id: citation.id } })

      const remaining = await tx.skripsi_citations.findMany({
        where: { set_id: citation.set_id },
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        select: { id: true },
      })

      await Promise.all(remaining.map((row, index) => (
        tx.skripsi_citations.update({ where: { id: row.id }, data: { position: index } })
      )))
    })

    // The sections that changed, so the open editors can take the new text
    // instead of holding a marker the server no longer knows about.
    return { success: true, sections: rewritten }
  }
}

// A marker is a <span data-citation-id="..."> whose only child is the text it
// reads, so the span and its label come out in one piece. Attribute order is
// not fixed — tiptap writes its own class beside the id, and an older marker
// may carry data-citation-missing too.
export function stripCitationMarkers(html, citationId) {
  const marker = new RegExp(
    `<span[^>]*data-citation-id="${citationId}"[^>]*>[^<]*</span>`,
    'gi',
  )

  // The space the marker sat behind would otherwise double up: "terjadi.[4] Lalu"
  // becomes "terjadi. Lalu", not "terjadi.  Lalu".
  return String(html ?? '').replace(marker, '').replace(/ {2,}/g, ' ')
}
