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
import { GetSkripsiChatSettingsV2Service } from '#services/skripsi/v2/chatSettingsV2Service'
import { CreateSkripsiCitationV2Service } from '#services/skripsi/v2/citations/createSkripsiCitationV2Service'
import { resolveCitationMetadata } from '#services/skripsi/v2/citations/citationMetadata'
import { GetSkripsiCitationsV2Service } from '#services/skripsi/v2/citations/getSkripsiCitationsV2Service'
import { SkripsiCitationV2Serializer } from '#serializers/api/v2/skripsiCitationSerializer'
import { SkripsiResearchV2Handler } from '#services/skripsi/handlers/skripsiResearchV2Handler'

const MAX_SELECTION_CHARS = 6000
const MAX_INSTRUCTION_CHARS = 500
const DEFAULT_MODEL = 'gemini-2.5-flash'
// Drafting has its own model because it has a different job. A rewrite reworks
// sentences the student already wrote and needs no sources; a draft writes
// claims that did not exist yet, and a PBL report cannot carry those unsourced.
// `sonar` searches as it writes, so the draft arrives with its citations.
const DEFAULT_DRAFT_MODEL = 'sonar'
export const ASSISTANT_MODES = ['rewrite', 'draft']

// The "@" menu's side of the contract. A mention does two things: it decides
// what travels as context, and its label in the prompt is rewritten to the
// same words the context block uses to title that piece - without that the
// model reads a literal "@2.2 Tinjauan Pustaka" and has to guess which of the
// blocks below it names.
export const MENTION_TYPES = ['case', 'citations', 'section']
const MAX_MENTIONS = 20

// Shared by both modes: the rules that protect what a student already has.
const COMMON_RULES = [
  '- Gunakan Bahasa Indonesia ilmiah yang baku dan sesuai gaya penulisan laporan akademik.',
  '- Pertahankan istilah medis, nama obat, dosis, satuan dan angka apa adanya.',
  '- Jangan mengarang data, diagnosis, angka, atau sumber yang tidak ada pada konteks yang diberikan.',
  '- Penanda sitasi yang sudah ada pada teks atau konteks ditulis ulang apa adanya, persis sama; jangan mengubah, menomori ulang, atau mengarang penanda baru.',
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
  '- Teks dapat memuat token sitasi berbentuk [[cite:41]]. Pertahankan setiap token itu persis seperti aslinya, termasuk angkanya, di posisi yang sama relatif terhadap kalimatnya.',
  '- Jangan membuat token [[cite:...]] baru, jangan mengubah angkanya, dan jangan menggantinya dengan [1] atau nama penulis: angka itu menunjuk sumber tertentu di daftar referensi mahasiswa.',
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
  static async call({ userId, sectionId, mode = 'rewrite', selectedText = '', instruction = '', context = null, mentions = null }) {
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

    // Two ways to say what travels, and only one of them is a UI any more.
    // The assistant modal sends `mentions` (what the student wrote with "@");
    // the generate-the-whole-report run still sends a plain `context`, which is
    // not typed by anyone and has no labels to rewrite.
    const mentionList = normalizeMentions(mentions)
    const selection = normalizeContextSelection(
      mentionList ? selectionFromMentions(mentionList) : (context || {}),
    )

    // The section being worked on is the one piece of context the client never
    // has to name: it is resolved from the request instead. In rewrite mode it
    // is what the surrounding paragraphs are, so the revision matches the voice
    // around it.
    const includeOwnSection = context?.section === true

    // The titles come from the database rather than from the labels the client
    // sent, and the `set_id` here is also what stops a mention naming a section
    // in someone else's report: a foreign id simply resolves to no title.
    const sectionTitles = new Map()
    if (selection.sectionIds.length > 0) {
      const rows = await prisma.skripsi_sections.findMany({
        where: { set_id: set.id, id: { in: selection.sectionIds } },
        select: { id: true, title: true },
      })

      for (const row of rows) sectionTitles.set(row.id, row.title)
    }

    const resolvedInstruction = mentionList
      ? replaceMentions(customInstruction, mentionList, sectionTitles)
      : customInstruction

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
      `- ${resolvedInstruction}`,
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
      // What the student set for this report in the "Sumber" bar. The draft and
      // the AI Chat tab read the same row on purpose: widening the net is one
      // decision in one place, not two that drift.
      const search = await GetSkripsiChatSettingsV2Service.call({ setId: set.unique_id, userId })

      const generated = await PerplexityService.generateProseWithSources(model, systemPrompt, userPrompt, {
        // A null drops the key entirely, which is the point: the API default is
        // one month, built for news, and a PBL report cites guidelines that are
        // years old.
        search_recency_filter: search.recency || null,
        search_domain_filter: search.domains.length > 0 ? search.domains : null,
      })

      // Sonar returns everything it searched, which is far more than a draft
      // of three paragraphs cites. Keeping all of them would hand the report a
      // reference list nothing points at, so only the sources carrying a
      // marker survive - renumbered to 1..n, the same helper research mode
      // uses - and the cap applies to what is left.
      const cited = SkripsiResearchV2Handler.filterAndRenumberSources(
        generated.text,
        generated.sources,
      )

      answer = cited.renumberedContent
      found = cited.filteredSources.slice(0, search.maxSources)
    } else {
      answer = await GeminiService.generateFromText(model, systemPrompt, [
        { role: 'user', parts: [{ text: userPrompt }] },
      ])
    }

    const cleaned = stripCodeFence(typeof answer === 'string' ? answer.trim() : '')

    if (!cleaned) {
      throw new ValidationError('AI tidak mengembalikan hasil, coba lagi')
    }

    // Numbered as the model numbered them: [1] is this draft's first source,
    // not the report's. The report's numbering does not exist yet, because
    // nothing has been saved - that happens only when the student actually uses
    // the draft (ApplySectionDraftV2Service), so generating four drafts and
    // keeping none leaves the reference list exactly as it was.
    const sources = isDraft
      ? found.map((source, index) => ({
        number: index + 1,
        title: source.title,
        url: source.url,
        date: source.date ?? null,
      }))
      : []

    const result = isDraft ? sanitizeDraftHtml(cleaned) : stripTags(cleaned)

    return {
      sectionId: section.id,
      mode,
      original: text,
      result,
      sources,
    }
  }
}

/**
 * The mentions a client may send, normalised. `null` means the caller sent no
 * mentions field at all, which is how the generate-the-whole-report run keeps
 * its plain `context` - an empty array means "the student mentioned nothing".
 */
export function normalizeMentions(raw) {
  if (!Array.isArray(raw)) return null

  const seen = new Set()
  const mentions = []

  for (const entry of raw.slice(0, MAX_MENTIONS)) {
    const type = String(entry?.type ?? '')
    const label = String(entry?.label ?? '').trim()

    if (!MENTION_TYPES.includes(type) || !label) continue

    const sectionId = type === 'section' ? Number(entry?.sectionId) : null
    if (type === 'section' && !Number.isInteger(sectionId)) continue

    const key = `${type}:${sectionId ?? ''}`
    if (seen.has(key)) continue

    seen.add(key)
    mentions.push({ type, label, sectionId })
  }

  return mentions
}

export const selectionFromMentions = (mentions) => ({
  case: mentions.some(mention => mention.type === 'case'),
  citations: mentions.some(mention => mention.type === 'citations'),
  sectionIds: mentions
    .filter(mention => mention.type === 'section')
    .map(mention => mention.sectionId),
})

/**
 * Rewrites every "@label" the student typed into the words the context block
 * uses for that piece.
 *
 * Longest label first, because one section's whole title can be the start of
 * another's: replacing "@2.2" before "@2.2 Tinjauan Pustaka" would leave the
 * rest of the title dangling. Matched by split/join rather than a regex, since
 * a title may contain regex metacharacters and does not need escaping this way.
 */
export function replaceMentions(instruction, mentions, sectionTitles = new Map()) {
  return [...mentions]
    .sort((left, right) => right.label.length - left.label.length)
    .reduce(
      (text, mention) => text.split(`@${mention.label}`).join(mentionPhrase(mention, sectionTitles)),
      String(instruction ?? ''),
    )
}

function mentionPhrase(mention, sectionTitles) {
  if (mention.type === 'case') return 'Kasus PBL'
  if (mention.type === 'citations') return 'daftar referensi laporan'

  const title = sectionTitles.get(mention.sectionId)

  // A section that no longer exists keeps the student's own words, "@" and all,
  // rather than being quietly reworded into a sentence that now names nothing.
  return title ? `bagian "${title}"` : `@${mention.label}`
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

// The one attribute that survives, and only on a span whose value is digits.
// A citation marker has to carry the id it points at - that is the whole point
// of the node - but nothing else about a span is worth keeping, so the opening
// tag is rebuilt from the id rather than filtered.
const CITATION_SPAN = /^<span\s[^>]*data-citation-id="(\d+)"[^>]*>$/i

export function sanitizeDraftHtml(value) {
  const stripped = value
    .replace(/<\/?(script|style|iframe|object|embed)[^>]*>/gi, '')
    .replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g, (tag, name) => {
      const citation = CITATION_SPAN.exec(tag)
      if (citation) return `<span data-citation-id="${citation[1]}">`

      const lower = name.toLowerCase()
      // A closing </span> is kept only because an opening one may have been:
      // an orphan closing tag renders as nothing either way.
      if (lower === 'span') return tag.startsWith('</') ? '</span>' : ''

      if (!DRAFT_ALLOWED_TAGS.includes(lower)) return ''
      return tag.startsWith('</') ? `</${lower}>` : `<${lower}>`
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
// The registry lookups run together; the inserts do not. One lookup is up to
// four network calls behind a 6s timeout, so eight of them in sequence is what
// made pressing "Tambahkan di akhir" feel broken - that wait used to hide
// behind the generation and now the student is sitting in front of it. The
// inserts stay sequential because each new row numbers itself off the current
// maximum, and two at once would be handed the same position.
export async function saveDraftSources({ setId, userId, sources }) {
  const metadata = await Promise.all(sources.map(source => (
    source.url
      ? resolveCitationMetadata({
        title: source.title || source.url,
        url: source.url,
        date: source.date,
      })
      : null
  )))

  const savedUrls = []

  for (const [index, source] of sources.entries()) {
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
        metadata: metadata[index],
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
  const saved = new Map(
    SkripsiCitationV2Serializer.serialize(citations, style)
      .map(citation => [citation.url, citation]),
  )

  return savedUrls.map((url) => {
    const citation = url ? saved.get(url) : null
    if (!citation) return null

    // `id` is what the marker in the paragraph will point at, `marker` is only
    // how it reads today - in this report's current citation style.
    return {
      id: citation.id,
      number: citation.number,
      marker: citation.marker,
      title: citation.title,
      url: citation.url,
    }
  })
}

/**
 * Turns the model's own [1], [2] into citation markers that point at the saved
 * sources by id.
 *
 * Not simply renumbered, because a number is not what a marker is: Vancouver
 * prints "[3]" while APA prints "(Smith, 2019)", and APA's order is
 * alphabetical, so the right text changes with the style and so does the
 * number inside it. Writing either one as plain text means a paragraph that is
 * wrong the moment the student switches style - and already wrong on insert if
 * the report was APA all along. So the id is written into the document and the
 * editor renders the rest.
 *
 * ONE pass over the string: replacing them one by one would rewrite a marker
 * this function had just produced. A marker with no source behind it - one
 * whose save failed, or one past the end of the list because the model wrote
 * more markers than it had sources - is removed rather than left in the
 * paragraph pointing at an entry the reference list does not have.
 */
export function linkCitationMarkers(html, sources) {
  return html.replace(/\[(\d+)\]/g, (marker, digits) => {
    const source = sources[parseInt(digits, 10) - 1]
    if (!source) return ''

    // The text inside is a cache for anything reading this HTML without a
    // resolver - an export, a plain preview. The editor overwrites it.
    return `<span data-citation-id="${source.id}">${escapeHtml(source.marker)}</span>`
  })
}

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
