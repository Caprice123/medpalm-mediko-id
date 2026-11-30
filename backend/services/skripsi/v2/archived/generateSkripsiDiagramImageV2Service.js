import fs from 'fs'
import os from 'os'
import path from 'path'
import prisma from '#prisma/client'
import { BaseService } from '#services/baseService'
import { ValidationError } from '#errors/validationError'
import { NotFoundError } from '#errors/notFoundError'
import { EraserService } from '#services/ai/archived/eraser.service'
import { GetConstantsService } from '#services/constant/getConstantsService'
import { checkAccessAndDeductCredit } from '#services/shared/checkAccessAndDeductCreditService'
import attachmentService from '#services/attachment/attachmentService'

const UPLOAD_FOLDER = 'skripsi-diagrams'
const MAX_PROMPT_LENGTH = 1000

// What the student types is a topic ("patofisiologi crush syndrome"), not a
// drawing brief. This turns it into one, so the result reads like a textbook
// figure instead of an illustration.
const PROMPT_PLACEHOLDER = '{{deskripsi}}'

// The admin owns the whole brief, so the brief has to say where the student's
// topic goes. A brief edited by hand can lose the placeholder, and one with no
// topic in it has the model inventing its own subject — so the topic is
// appended rather than dropped silently.
const applyTemplate = (template, description) => (
  template.includes(PROMPT_PLACEHOLDER)
    ? template.split(PROMPT_PLACEHOLDER).join(description)
    : `${template}\n\n"${description}"`
)

// Everything the row needs to be re-rendered later lives in `diagram_data`.
// `diagram_type` stays 'image' because that is what marks a V2 picture row for
// the list query and the history filter — the Eraser type is a different axis
// and goes inside.
export const packDiagramData = ({ code, diagramType, requestId }) => JSON.stringify({
  source: 'eraser', code, diagramType, requestId,
})

// Rows generated before the Eraser switch hold '' here, and rows from the
// Excalidraw era hold a scene. Neither is editable DSL, so both read as empty.
export const unpackDiagramData = (value) => {
  if (!value) return { code: '', diagramType: null }

  try {
    const parsed = JSON.parse(value)
    if (parsed?.source !== 'eraser') return { code: '', diagramType: null }

    return { code: parsed.code || '', diagramType: parsed.diagramType || null }
  } catch {
    return { code: '', diagramType: null }
  }
}

// attachmentService uploads from a path, so a rendered diagram is fetched into
// a temp file that is removed either way. Shared with the re-render service.
export async function storeRenderedImage({ diagramId, imageUrl }) {
  const response = await fetch(imageUrl)

  if (!response.ok) {
    throw new ValidationError('Gambar diagram gagal diunduh, coba generate ulang')
  }

  const buffer = Buffer.from(await response.arrayBuffer())
  const filePath = path.join(os.tmpdir(), `skripsi-diagram-${diagramId}-${Date.now()}.png`)

  try {
    fs.writeFileSync(filePath, buffer)

    return await attachmentService.uploadAndAttach({
      filePath,
      recordType: 'skripsi_diagram',
      recordId: diagramId,
      name: 'image',
      folder: UPLOAD_FOLDER,
    })
  } finally {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
  }
}

const buildImagePrompt = (description) => [
  'Buat diagram alur edukatif untuk laporan PBL mahasiswa kedokteran berdasarkan permintaan berikut:',
  `"${description}"`,
  '',
  'Ketentuan:',
  '- Semua label dalam Bahasa Indonesia dengan ejaan medis yang benar.',
  '- Susun alurnya dari atas ke bawah agar mudah diikuti.',
  '- Satu kotak satu langkah, ringkas; jangan menulis paragraf di dalam kotak.',
  '- Tandai titik awal dan diagnosis/kesimpulan agar terlihat berbeda dari langkah biasa.',
].join('\n')

// The Diagram Builder draws from a description through Eraser.
//
// It went image-model -> Eraser because of one thing the image model could not
// do: an image is final. The feedback asked for a diagram the student can still
// edit, and Eraser hands back the DSL it drew from, so the picture and its
// source are stored together and either can be re-rendered.
//
// The picture is stored the way every other file in this project is — uploaded
// as a blob and linked through the polymorphic attachments table — so the
// diagram row itself holds no URL.
export class GenerateSkripsiDiagramImageV2Service extends BaseService {
  static async call({ tabId, userId, description }) {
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
      'pbl_diagram_prompt',
    ])

    if (constants.pbl_diagram_enabled !== 'true') {
      throw new ValidationError('Diagram Builder sedang tidak aktif')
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

    // buildImagePrompt is the unseeded fallback; otherwise the admin's brief is
    // the prompt, with only the placeholder substituted.
    const imagePrompt = constants.pbl_diagram_prompt
      ? applyTemplate(constants.pbl_diagram_prompt, prompt)
      : buildImagePrompt(prompt)

    const rendered = await EraserService.render({ text: imagePrompt })

    const diagram = await prisma.skripsi_diagrams.create({
      data: {
        tab_id: tab.id,
        diagram_type: 'image',
        description: prompt,
        diagram_data: packDiagramData(rendered),
        creation_method: 'ai_generated',
      },
    })

    const { blob } = await storeRenderedImage({ diagramId: diagram.id, imageUrl: rendered.imageUrl })

    const stored = await attachmentService.getAttachmentWithUrl('skripsi_diagram', diagram.id, 'image')

    return {
      ...diagram,
      imageUrl: stored?.url ?? null,
      blobId: blob.id,
      code: rendered.code,
      diagramKind: rendered.diagramType,
    }
  }
}
