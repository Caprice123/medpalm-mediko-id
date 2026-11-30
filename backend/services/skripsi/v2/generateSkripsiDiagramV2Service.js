import prisma from '#prisma/client'
import { BaseService } from '#services/baseService'
import { ValidationError } from '#errors/validationError'
import { NotFoundError } from '#errors/notFoundError'
import { RouterUtils } from '#utils/aiUtils/routerUtils'
import { GetConstantsService } from '#services/constant/getConstantsService'
import { checkAccessAndDeductCredit } from '#services/shared/checkAccessAndDeductCreditService'
import { normalizeDiagramStructure } from '#utils/diagram/normalizeStructure'
import { buildDrawioXml } from '#utils/diagram/mxgraph'
import { buildReportContext } from '#services/skripsi/v2/skripsiReportContextV2'
import { resolveMentions } from '#services/skripsi/v2/skripsiMentionsV2'

const MAX_PROMPT_LENGTH = 1000
const PROMPT_PLACEHOLDER = '{{deskripsi}}'

// Marks the rows this service made. Older rows in the same table hold an
// Excalidraw scene or an Eraser payload, and neither opens in draw.io.
export const DIAGRAM_FORMAT = 'drawio'

// The admin owns the whole brief, so the brief has to say where the student's
// topic goes. A brief edited by hand can lose the placeholder, and one with no
// topic in it has the model inventing its own subject — so the topic is
// appended rather than dropped silently.
const applyTemplate = (template, description) => (
  template.includes(PROMPT_PLACEHOLDER)
    ? template.split(PROMPT_PLACEHOLDER).join(description)
    : `${template}\n\n"${description}"`
)

// Everything needed to reopen the diagram lives here. The column is named for
// Excalidraw and has held three formats over its life, so what it holds says
// so itself rather than being guessed from `diagram_type`.
export const packDiagram = (xml) => JSON.stringify({ format: DIAGRAM_FORMAT, xml })

export const unpackDiagram = (value) => {
  if (!value) return null

  try {
    const parsed = JSON.parse(value)
    return parsed?.format === DIAGRAM_FORMAT ? parsed.xml || null : null
  } catch {
    // An Excalidraw-era row: valid JSON, but not a drawio file.
    return null
  }
}

// The Diagram Builder, fourth attempt and the first one that is actually
// editable.
//
// What the model is asked for is the content of the diagram — which boxes
// exist, what points at what — and nothing else. It is not asked to draw, and
// it is not asked where the boxes go: a picture cannot be corrected, and a
// model told to invent coordinates overlaps them. Position is arithmetic and
// happens after, and the result is a draw.io file the student edits like any
// other document, with the AI out of the loop from that moment on.
export class GenerateSkripsiDiagramV2Service extends BaseService {
  // `diagramId` is what separates the two buttons. Absent, this is "Buat
  // diagram baru" from the list and a row is created. Present, it is "Generate
  // ulang" from inside one diagram's own page: that diagram is rebuilt in
  // place, because the student is reworking this diagram, not collecting
  // another one beside it.
  static async call({ tabId, userId, description, context = {}, mentions = null, diagramId = null }) {
    const prompt = typeof description === 'string' ? description.trim() : ''

    if (!prompt) {
      throw new ValidationError('Deskripsi diagram wajib diisi')
    }

    if (prompt.length > MAX_PROMPT_LENGTH) {
      throw new ValidationError(`Deskripsi maksimal ${MAX_PROMPT_LENGTH} karakter`)
    }

    // Ownership is held by the report, not the tab, so it is checked through
    // the relation rather than on the tab row.
    const tab = await prisma.skripsi_tabs.findFirst({
      where: { id: parseInt(tabId) },
      include: { skripsi_set: true },
    })

    if (!tab || tab.skripsi_set.user_id !== userId) {
      throw new NotFoundError('Tab tidak ditemukan')
    }

    const constants = await GetConstantsService.call([
      'skripsi_access_type',
      'pbl_diagram_enabled',
      'pbl_diagram_cost',
      'pbl_diagram_model',
      'pbl_diagram_structure_prompt',
    ])

    if (constants.pbl_diagram_enabled !== 'true') {
      throw new ValidationError('Diagram Builder sedang tidak aktif')
    }

    const modelName = constants.pbl_diagram_model || 'gemini-2.5-flash'
    const ModelService = RouterUtils.call(modelName)

    if (!ModelService) {
      throw new ValidationError(`Model ${modelName} tidak didukung`)
    }

    await checkAccessAndDeductCredit(prisma, {
      userId,
      userRole: 'user',
      accessTypeKey: 'skripsi_access_type',
      creditCostKey: 'pbl_diagram_cost',
      // Matching the chat path, which checks access but has never charged.
      deductCredit: false,
      description: '',
      featureKey: 'skripsi_builder',
    })

    if (!constants.pbl_diagram_structure_prompt) {
      throw new ValidationError('Brief Diagram Builder belum diatur. Hubungi admin.')
    }

    // "@2.1 Patofisiologi" in the prompt means both "send me that section"
    // and "say it in words the model understands" - same as the draft modal.
    const resolved = await resolveMentions({
      setId: tab.skripsi_set.id,
      instruction: prompt,
      mentions,
      context,
    })

    const brief = await this.withReportContext({
      brief: applyTemplate(constants.pbl_diagram_structure_prompt, resolved.instruction),
      set: tab.skripsi_set,
      selection: resolved.selection,
    })

    // The reply comes back as text and is parsed by normalizeDiagramStructure,
    // which is also what refuses a reply with nothing usable in it. Only the
    // call itself is guarded here - a model that is down, rate limited or
    // misconfigured must not reach the student as a parser error.
    let raw
    try {
      raw = await ModelService.generateFromText(modelName, brief)
    } catch (error) {
      console.error('[Diagram] struktur gagal dibaca:', error?.message)
      throw new ValidationError('AI tidak berhasil menyusun diagram dari deskripsi itu. Coba tulis lebih spesifik.')
    }

    const { nodes, edges } = normalizeDiagramStructure(raw)
    const xml = buildDrawioXml({ nodes, edges, title: prompt.slice(0, 60) })

    const saved = diagramId
      ? await this.replaceExisting({ diagramId, tabId: tab.id, prompt, xml })
      : await prisma.skripsi_diagrams.create({
        data: {
          tab_id: tab.id,
          diagram_type: DIAGRAM_FORMAT,
          description: prompt,
          diagram_data: packDiagram(xml),
          creation_method: 'ai_generated',
        },
      })

    return { ...saved, xml }
  }

  // Ticked boxes mean the student wants this diagram drawn from what the
  // report already says rather than from the sentence alone — the case text,
  // the sections they picked. Nothing ticked and the brief is sent untouched.
  static async withReportContext({ brief, set, selection }) {
    const hasSelection = selection.includeCase
      || selection.includeCitations
      || selection.sectionIds.length > 0

    if (!hasSelection) return brief

    const reportContext = await buildReportContext({ set, selection })
    if (!reportContext) return brief

    return [
      brief,
      '',
      '--- KONTEKS LAPORAN MAHASISWA ---',
      'Susun diagramnya dari isi laporan berikut. Jangan mengarang langkah yang tidak ada di sini.',
      '',
      reportContext,
      '--- AKHIR KONTEKS ---',
    ].join('\n')
  }

  // Scoped to the tab the caller already proved they own, so a diagram id from
  // another student's report updates nothing.
  static async replaceExisting({ diagramId, tabId, prompt, xml }) {
    const existing = await prisma.skripsi_diagrams.findFirst({
      where: { id: parseInt(diagramId), tab_id: tabId },
    })

    if (!existing) {
      throw new NotFoundError('Diagram tidak ditemukan')
    }

    return prisma.skripsi_diagrams.update({
      where: { id: existing.id },
      data: {
        diagram_type: DIAGRAM_FORMAT,
        description: prompt,
        diagram_data: packDiagram(xml),
      },
    })
  }
}
