import prisma from '#prisma/client'
import { BaseService } from '#services/baseService'
import { ValidationError } from '#errors/validationError'
import { NotFoundError } from '#errors/notFoundError'
import { EraserService } from '#services/ai/archived/eraser.service'
import { GetConstantsService } from '#services/constant/getConstantsService'
import attachmentService from '#services/attachment/attachmentService'
import {
  packDiagramData,
  unpackDiagramData,
  storeRenderedImage,
} from '#services/skripsi/v2/archived/generateSkripsiDiagramImageV2Service'

const MAX_CODE_LENGTH = 20000

// The half of the feedback the image model could not do: the student edits the
// diagram instead of regenerating it from scratch and hoping.
//
// The edit happens in place rather than as a new row. A student nudging one box
// is correcting this diagram, not producing another one — a new row per nudge
// would bury the history list under near-identical pictures. "Generate diagram"
// is still how you get a second diagram.
export class RerenderSkripsiDiagramV2Service extends BaseService {
  static async call({ diagramId, userId, code }) {
    const cleanCode = typeof code === 'string' ? code.trim() : ''

    if (!cleanCode) {
      throw new ValidationError('Kode diagram wajib diisi')
    }

    if (cleanCode.length > MAX_CODE_LENGTH) {
      throw new ValidationError(`Kode diagram maksimal ${MAX_CODE_LENGTH} karakter`)
    }

    // Ownership is held by the report, reached through the tab the diagram
    // belongs to.
    const diagram = await prisma.skripsi_diagrams.findFirst({
      where: { id: parseInt(diagramId) },
      include: { skripsi_tab: { include: { skripsi_set: true } } },
    })

    if (!diagram || diagram.skripsi_tab.skripsi_set.user_id !== userId) {
      throw new NotFoundError('Diagram tidak ditemukan')
    }

    const constants = await GetConstantsService.call(['pbl_diagram_enabled'])

    if (constants.pbl_diagram_enabled !== 'true') {
      throw new ValidationError('Diagram Builder sedang tidak aktif')
    }

    const stored = unpackDiagramData(diagram.diagram_data)

    const rendered = await EraserService.render({
      // The instruction is the code itself: nothing is being asked for beyond
      // drawing exactly what the student now has in the box.
      text: 'Render diagram ini apa adanya sesuai kode yang diberikan.',
      code: cleanCode,
      ...(stored.diagramType ? { diagramType: stored.diagramType } : {}),
    })

    // Replacing the picture, not adding a second one — without detaching, the
    // row would accumulate an attachment per edit and
    // getAttachmentWithUrl would keep serving whichever came back first.
    await attachmentService.detachAll({ recordType: 'skripsi_diagram', recordId: diagram.id })

    const { blob } = await storeRenderedImage({ diagramId: diagram.id, imageUrl: rendered.imageUrl })

    const updated = await prisma.skripsi_diagrams.update({
      where: { id: diagram.id },
      // Eraser returns the code it actually rendered, which is what gets
      // stored: saving the student's unparsed input would let the box drift
      // away from the picture beside it.
      data: { diagram_data: packDiagramData(rendered) },
    })

    const attachment = await attachmentService.getAttachmentWithUrl('skripsi_diagram', diagram.id, 'image')

    return {
      ...updated,
      imageUrl: attachment?.url ?? null,
      blobId: blob.id,
      code: rendered.code,
      diagramKind: rendered.diagramType,
    }
  }
}
