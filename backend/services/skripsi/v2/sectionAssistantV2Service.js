import prisma from '#prisma/client'
import { BaseService } from '#services/baseService'
import { ValidationError } from '#errors/validationError'
import { GeminiService } from '#services/ai/gemini.service'
import { PerplexityService } from '#services/ai/perplexity.service'
import { RouterUtils } from '#utils/aiUtils/routerUtils'
import { GetConstantsService } from '#services/constant/getConstantsService'
import { checkAccessAndDeductCredit } from '#services/shared/checkAccessAndDeductCreditService'
import { findOwnedSection } from '#services/skripsi/v2/skripsiSetOwnership'
import { buildReportContext, normalizeContextSelection } from '#services/skripsi/v2/skripsiReportContextV2'
import { CreateSkripsiCitationV2Service } from '#services/skripsi/v2/citations/createSkripsiCitationV2Service'
import { GetSkripsiCitationsV2Service } from '#services/skripsi/v2/citations/getSkripsiCitationsV2Service'
import { SkripsiCitationV2Serializer } from '#serializers/api/v2/skripsiCitationSerializer'

const MAX_SELECTION_CHARS = 6000
const MAX_INSTRUCTION_CHARS = 500
const DEFAULT_MODEL = 'gemini-2.5-flash'
// Drafting has its own model because it has a different job. A rewrite reworks
// sentences the student already wrote and needs no sources; a draft writes
// claims that did not exist yet, and a PBL report cannot carry those unsourced.
// `sonar` searches as it writes, so the draft arrives with its citations.
const DEFAULT_DRAFT_MODEL = 'sonar'
// Enough to cover a section; past this the reference list is longer than the
// paragraph it supports.
const MAX_DRAFT_SOURCES = 8

export const ASSISTANT_MODES = ['rewrite', 'draft']

// Shared by both modes: the rules that protect what a student already has.
const COMMON_RULES = [
  '- Gunakan Bahasa Indonesia ilmiah yang baku dan sesuai gaya penulisan laporan akademik.',
  '- Pertahankan istilah medis, nama obat, dosis, satuan dan angka apa adanya.',
  '- Jangan mengarang data, diagnosis, angka, atau sumber yang tidak ada pada konteks yang diberikan.',
  '- Jika konteks menyertakan daftar referensi, pakai penanda [n] yang sama persis; jangan membuat nomor baru.',
]

// Rewriting what the student highlighted. Identical in spirit to the prompt
// EditSectionTextV2Service uses — that service still serves the selection
// bubble untouched — with the citation rule kept word for word.
const REWRITE_PROMPT = [
  'Anda adalah asisten penyunting untuk laporan PBL (Problem-Based Learning) mahasiswa kedokteran berbahasa Indonesia.',
  'Tugas Anda hanya menyunting potongan teks yang diberikan sesuai instruksi penyunting.',
  '',
  'Aturan wajib:',
  '- Jawab HANYA dengan teks hasil suntingan. Tanpa pembuka, tanpa penutup, tanpa penjelasan, tanpa tanda kutip pembungkus, tanpa blok kode markdown.',
  ...COMMON_RULES,
  '- Pertahankan semua penanda sitasi seperti [1], [2] persis di posisi yang sama relatif terhadap kalimatnya.',
  '- Jangan menambah fakta, diagnosis, atau klaim baru yang tidak ada pada teks asli.',
  '- Jika teks asli sudah memenuhi instruksi, kembalikan teks tersebut dengan perbaikan seperlunya saja.',
].join('\n')

// Writing a section that does not exist yet. The output lands in a rich text
// editor, so a handful of HTML tags are allowed — and only that handful,
// because anything else arrives in the document as literal markup.
const DRAFT_PROMPT = [
  'Anda adalah asisten penulis untuk laporan PBL (Problem-Based Learning) mahasiswa kedokteran berbahasa Indonesia.',
  'Tugas Anda menulis draf untuk satu bagian laporan sesuai instruksi mahasiswa dan konteks laporan yang diberikan.',
  '',
  'Aturan wajib:',
  '- Jawab HANYA dengan isi bagian tersebut. Tanpa pembuka, tanpa penutup, tanpa komentar, tanpa blok kode markdown.',
  '- Jangan menulis ulang judul bagian; mahasiswa sudah punya judulnya.',
  '- Format dengan HTML sederhana saja: <p>, <ul>, <ol>, <li>, <strong>, <em>. Tanpa atribut, tanpa tag lain.',
  ...COMMON_RULES,
  '- Tulis draf yang masih wajar untuk disunting mahasiswa, bukan teks final yang mengaku lengkap.',
  '- Setiap klaim klinis wajib diberi penanda sitasi [1], [2] sesuai urutan sumber yang kamu pakai, diletakkan di akhir kalimat sebelum titik.',
  '- Jangan menulis daftar pustaka di akhir draf; daftar sumbernya disusun otomatis di luar teks.',
].join('\n')

// "Asisten bagian": one request, one result, nothing saved.
//
// Two modes behind one call. `rewrite` is the selection flow the editor has
// always had; `draft` is the one it could not do — a section that is still
// empty has nothing to select, so the student could never ask for a first
// version. Both read the same attachable context, which is what makes the
// answer about this report rather than about PBL reports in general.
export class SectionAssistantV2Service extends BaseService {
  static async call({ userId, sectionId, mode = 'rewrite', selectedText = '', instruction = '', context = null }) {
    if (!ASSISTANT_MODES.includes(mode)) {
      throw new ValidationError('Mode asisten tidak valid')
    }

    const text = typeof selectedText === 'string' ? selectedText.trim() : ''
    const customInstruction = typeof instruction === 'string' ? instruction.trim() : ''

    if (!customInstruction) {
      throw new ValidationError('Perintah untuk AI wajib diisi')
    }

    if (customInstruction.length > MAX_INSTRUCTION_CHARS) {
      throw new ValidationError(`Perintah terlalu panjang (maksimal ${MAX_INSTRUCTION_CHARS} karakter)`)
    }

    if (mode === 'rewrite') {
      if (!text) {
        throw new ValidationError('Teks yang mau diedit wajib dipilih')
      }

      if (text.length > MAX_SELECTION_CHARS) {
        throw new ValidationError(`Teks terpilih terlalu panjang (maksimal ${MAX_SELECTION_CHARS} karakter)`)
      }
    }

    // Ownership first: the section is also what gives the model its context.
    const section = await findOwnedSection(sectionId, userId)

    const constants = await GetConstantsService.call([
      'skripsi_access_type',
      'pbl_ai_edit_enabled',
      'pbl_ai_edit_cost',
      'pbl_ai_edit_model',
      'pbl_ai_draft_model',
      'pbl_ai_edit_rewrite_prompt',
      'pbl_ai_edit_draft_prompt',
    ])

    if (constants.pbl_ai_edit_enabled !== 'true') {
      throw new ValidationError('Fitur asisten AI sedang tidak aktif')
    }

    await checkAccessAndDeductCredit(prisma, {
      userId,
      userRole: 'user',
      accessTypeKey: 'skripsi_access_type',
      creditCostKey: 'pbl_ai_edit_cost',
      // Matching the chat and searcher paths, which check access but do not
      // charge; turning billing on for the whole feature is one decision.
      deductCredit: false,
      description: '',
      featureKey: 'skripsi_builder',
    })

    const set = await prisma.skripsi_sets.findUnique({
      where: { id: section.set_id },
      select: { id: true, unique_id: true, title: true, case_text: true, citation_style: true },
    })

    const selection = normalizeContextSelection(context || {})

    // "Isi bagian ini" is a tick in the panel like any other, but it resolves
    // to this section rather than to an id the client has to name. In rewrite
    // mode it is what the surrounding paragraphs are, so the revision matches
    // the voice around it.
    const includeOwnSection = context?.section === true

    const reportContext = await buildReportContext({
      set,
      selection,
      alwaysSectionIds: includeOwnSection ? [section.id] : [],
    })

    const userPrompt = [
      reportContext,
      '',
      `Bagian yang sedang dikerjakan: ${section.title}`,
      '',
      'Instruksi mahasiswa:',
      `- ${customInstruction}`,
      mode === 'rewrite' ? `\nTeks yang harus disunting:\n"""\n${text}\n"""` : '',
    ].filter(Boolean).join('\n')

    const isDraft = mode === 'draft'

    // Two settings, because the two modes have different jobs: a rewrite
    // reworks sentences that are already on the page and needs no sources, a
    // draft writes claims that did not exist yet and a PBL report cannot carry
    // those unsourced.
    const model = isDraft
      ? (constants.pbl_ai_draft_model || DEFAULT_DRAFT_MODEL)
      : (constants.pbl_ai_edit_model || DEFAULT_MODEL)

    // The constant is the prompt, used as the admin typed it. The in-file
    // prompts are only the unseeded fallback — note what they carry, because
    // an admin replacing them owns those rules too: rewrite must return the
    // edited text alone, draft may emit only the tags the editor renders and
    // must mark every clinical claim with [n].
    const systemPrompt = isDraft
      ? (constants.pbl_ai_edit_draft_prompt || DRAFT_PROMPT)
      : (constants.pbl_ai_edit_rewrite_prompt || REWRITE_PROMPT)

    let answer = ''
    let found = []

    if (RouterUtils.getProvider(model) === 'perplexity') {
      const generated = await PerplexityService.generateProseWithSources(model, systemPrompt, userPrompt, {
        // The default is one month, built for news. A PBL report cites
        // guidelines that are years old.
        search_recency_filter: null,
      })

      answer = generated.text
      found = generated.sources.slice(0, MAX_DRAFT_SOURCES)
    } else {
      answer = await GeminiService.generateFromText(model, systemPrompt, [
        { role: 'user', parts: [{ text: userPrompt }] },
      ])
    }

    const cleaned = stripCodeFence(typeof answer === 'string' ? answer.trim() : '')

    if (!cleaned) {
      throw new ValidationError('AI tidak mengembalikan hasil, coba lagi')
    }

    // The model numbered its markers against its own source list, starting at
    // [1]. The report's reference list is shared and may already hold five
    // sources, so the same [1] in the document means something else entirely —
    // which is the whole point of showing a student which source a marker is.
    // Saving the sources is what resolves that: each one comes back with its
    // position in this report, and the markers are rewritten to match.
    const sources = isDraft
      ? await saveDraftSources({ setId: set.unique_id, userId, sources: found })
      : []

    const result = isDraft
      ? sanitizeDraftHtml(renumberMarkers(cleaned, sources))
      : stripTags(cleaned)

    return {
      sectionId: section.id,
      mode,
      original: text,
      result,
      sources: sources.filter(Boolean).map(({ number, title, url }) => ({ number, title, url })),
    }
  }
}

// Models wrap prose in a fence often enough to be worth undoing here rather
// than leaving ``` in the middle of a report.
function stripCodeFence(value) {
  const fenced = value.match(/^```[a-z]*\n([\s\S]*?)\n```$/i)
  return fenced ? fenced[1].trim() : value
}

function stripTags(value) {
  return value.replace(/<[^>]+>/g, '').trim()
}

// The prompt asks for a short list of tags; this is what makes that a
// guarantee. A draft goes straight into the student's document, so anything
// outside the allowlist — and every attribute, including an `onerror` on a tag
// that was never asked for — is dropped before it is ever stored.
const DRAFT_ALLOWED_TAGS = ['p', 'br', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i']

function sanitizeDraftHtml(value) {
  const stripped = value
    .replace(/<\/?(script|style|iframe|object|embed)[^>]*>/gi, '')
    .replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g, (tag, name) => {
      if (!DRAFT_ALLOWED_TAGS.includes(name.toLowerCase())) return ''
      return tag.startsWith('</') ? `</${name.toLowerCase()}>` : `<${name.toLowerCase()}>`
    })
    .trim()

  // A model that answered in plain prose despite the prompt still has to land
  // in the editor as paragraphs rather than as one run-on line.
  if (/<(p|ul|ol)>/i.test(stripped)) return stripped

  return stripped
    .split(/\n{2,}/)
    .map(block => block.trim())
    .filter(Boolean)
    .map(block => `<p>${block.replace(/\n/g, '<br>')}</p>`)
    .join('')
}

// Every source the draft cites is kept in the report's reference list, so
// "Kumpulkan referensi" already has them and the daftar pustaka matches what
// the paragraphs point at. Saving is idempotent per URL — the same source
// generated twice refreshes one row rather than making two — and a draft the
// student throws away leaves its sources behind, which is what the Referensi
// list's own delete button is for.
//
// shortcut: saved one at a time because the service numbers each new source off
// the current maximum, and running them in parallel hands two sources the same
// position. Eight sequential Crossref lookups add a second or two to a request
// that already waits on generation. Move the numbering into a transaction if
// that ever shows.
async function saveDraftSources({ setId, userId, sources }) {
  const savedUrls = []

  for (const source of sources) {
    if (!source.url) {
      savedUrls.push(null)
      continue
    }

    try {
      const citation = await CreateSkripsiCitationV2Service.call({
        setId,
        userId,
        title: source.title || source.url,
        url: source.url,
        date: source.date,
      })

      savedUrls.push(citation.url)
    } catch (error) {
      // A full reference list, or a lookup that failed, must not cost the
      // student the draft they just waited for. The marker is dropped instead.
      console.warn(`[SectionAssistant] source not saved (${source.url}): ${error.message}`)
      savedUrls.push(null)
    }
  }

  if (savedUrls.every(url => url === null)) return savedUrls

  // Numbered the way the panel and the generated daftar pustaka number it,
  // which is not simply the saved order: Vancouver and IEEE count insertions,
  // APA and Harvard sort by author. Asking the serializer is what keeps the
  // [3] in the paragraph and the 3rd entry in the daftar pustaka the same
  // source in every style.
  const { citations, style } = await GetSkripsiCitationsV2Service.call({ setId, userId })
  const numbered = new Map(
    SkripsiCitationV2Serializer.serialize(citations, style)
      .map(citation => [citation.url, citation]),
  )

  return savedUrls.map((url) => {
    const citation = url ? numbered.get(url) : null
    if (!citation) return null

    return { number: citation.number, title: citation.title, url: citation.url }
  })
}

// Rewrites [1], [2] from the model's own numbering to each source's position in
// this report, in ONE pass: replacing them one by one would turn [1] into [4]
// and then match that [4] again on the next source's turn. A marker whose
// source was not saved is dropped rather than left pointing at the wrong row.
export function renumberMarkers(html, sources) {
  return html.replace(/\[(\d+)\]/g, (marker, digits) => {
    const source = sources[parseInt(digits, 10) - 1]
    if (source === undefined) return marker
    return source ? `[${source.number}]` : ''
  })
}
