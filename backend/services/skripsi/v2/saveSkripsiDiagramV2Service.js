import prisma from '#prisma/client'
import { BaseService } from '#services/baseService'
import { ValidationError } from '#errors/validationError'
import { NotFoundError } from '#errors/notFoundError'
import { packDiagram, unpackDiagram } from '#services/skripsi/v2/generateSkripsiDiagramV2Service'

// A drawio file for a page of boxes is a few kilobytes; this is a guard
// against a runaway editor state, not a budget.
const MAX_XML_LENGTH = 2_000_000

// The student closed the editor. What comes back is whatever draw.io now holds
// and it replaces the row outright: this is the same diagram after an edit,
// not another one. Generating again is what makes a second diagram, so a
// student's own work is never overwritten by the AI.
export class SaveSkripsiDiagramV2Service extends BaseService {
  static async call({ diagramId, userId, xml }) {
    const clean = typeof xml === 'string' ? xml.trim() : ''

    if (!clean) {
      throw new ValidationError('Data diagram wajib diisi')
    }

    if (clean.length > MAX_XML_LENGTH) {
      throw new ValidationError('Diagram terlalu besar untuk disimpan')
    }

    // Not a schema check, just the one thing that distinguishes a draw.io file
    // from anything else that could reach this endpoint.
    if (!clean.includes('<mxGraphModel') && !clean.includes('<mxfile')) {
      throw new ValidationError('Format diagram tidak valid')
    }

    const diagram = await prisma.skripsi_diagrams.findFirst({
      where: { id: parseInt(diagramId) },
      include: { skripsi_tab: { include: { skripsi_set: true } } },
    })

    if (!diagram || diagram.skripsi_tab.skripsi_set.user_id !== userId) {
      throw new NotFoundError('Diagram tidak ditemukan')
    }

    const updated = await prisma.skripsi_diagrams.update({
      where: { id: diagram.id },
      data: { diagram_data: packDiagram(clean) },
    })

    // The report's own timestamp, so a saved diagram counts as work on the
    // report rather than leaving it looking untouched since yesterday.
    await prisma.skripsi_sets.update({
      where: { id: diagram.skripsi_tab.set_id },
      data: { updated_at: new Date() },
    })

    return { ...updated, xml: unpackDiagram(updated.diagram_data) }
  }
}
