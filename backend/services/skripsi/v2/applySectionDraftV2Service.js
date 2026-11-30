import prisma from '#prisma/client'
import { BaseService } from '#services/baseService'
import { ValidationError } from '#errors/validationError'
import { findOwnedSection } from '#services/skripsi/v2/skripsiSetOwnership'
import {
  linkCitationMarkers,
  sanitizeDraftHtml,
  saveDraftSources,
} from '#services/skripsi/v2/sectionAssistantV2Service'

// A draft is only as long as a section; past this it is not a draft a student
// asked for.
const MAX_DRAFT_CHARS = 40000
// The sources come back from the client, and each one costs a Crossref lookup,
// so the ceiling is the setting's own ceiling rather than whatever is sent.
const MAX_SOURCES = 20

// The second half of "Tulis bagian dengan AI": the student kept the draft.
//
// Generating does not touch the reference list any more - a student who
// generates four drafts and uses none should not have to clean up twelve
// sources afterwards. So the saving happens here, on the way in: the sources
// are kept, and the draft's own [1] [2] [3] become markers pointing at them by
// id before the HTML is handed back for the editor. The id is what lasts; the
// text it reads belongs to the citation style and is rendered, not stored.
//
// Nothing is written to the section itself. The editor applies the HTML the way
// it applies any other change, which is what keeps "tambahkan di akhir" and
// "ganti isi bagian" one decision on the client.
export class ApplySectionDraftV2Service extends BaseService {
  static async call({ userId, sectionId, html = '', sources = [] }) {
    const draft = typeof html === 'string' ? html.trim() : ''

    if (!draft) {
      throw new ValidationError('Draf yang mau dipakai kosong')
    }

    if (draft.length > MAX_DRAFT_CHARS) {
      throw new ValidationError(`Draf terlalu panjang (maksimal ${MAX_DRAFT_CHARS} karakter)`)
    }

    const section = await findOwnedSection(sectionId, userId)

    const set = await prisma.skripsi_sets.findUnique({
      where: { id: section.set_id },
      select: { unique_id: true },
    })

    const saved = await saveDraftSources({
      setId: set.unique_id,
      userId,
      sources: normalizeSources(sources),
    })

    // Sanitised again rather than trusted: this HTML came back from the
    // client, and the allowlist is what the draft path already promises the
    // editor.
    const result = sanitizeDraftHtml(linkCitationMarkers(draft, saved))

    return {
      sectionId: section.id,
      result,
      sources: saved.filter(Boolean).map(({ id, number, marker, title, url }) => (
        { id, number, marker, title, url }
      )),
    }
  }
}

// Order matters and is the client's: a marker [2] in the draft means the second
// entry of the list that was shown with it, so a source that cannot be used
// stays in place as a hole rather than shifting the ones after it.
function normalizeSources(sources) {
  if (!Array.isArray(sources)) return []

  return sources.slice(0, MAX_SOURCES).map((source) => {
    const url = String(source?.url ?? '').trim()
    if (!url) return {}

    return {
      title: String(source?.title ?? '').trim() || url,
      url,
      date: source?.date ?? null,
    }
  })
}
