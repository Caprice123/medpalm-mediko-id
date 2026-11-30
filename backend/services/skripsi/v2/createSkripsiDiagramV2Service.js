import prisma from '#prisma/client'
import { BaseService } from '#services/baseService'
import { ValidationError } from '#errors/validationError'
import { NotFoundError } from '#errors/notFoundError'
import { DIAGRAM_FORMAT, packDiagram } from '#services/skripsi/v2/generateSkripsiDiagramV2Service'

// Same guard as the save path: a page of boxes is kilobytes.
const MAX_XML_LENGTH = 2_000_000

// A diagram the student drew instead of generating.
//
// The editor now opens on an empty canvas with no row behind it, so the first
// autosave arrives with nothing to update — and this is what it creates. No
// model, no prompt, no credit: it is the save path one step earlier.
//
// The feature flag is deliberately not checked here. An admin turning the
// Diagram Builder off while a student has boxes on screen should not be the
// reason that drawing is lost; the flag's job is to stop new generates.
export class CreateSkripsiDiagramV2Service extends BaseService {
  static async call({ tabId, userId, xml }) {
    const clean = typeof xml === 'string' ? xml.trim() : ''

    if (!clean) {
      throw new ValidationError('Data diagram wajib diisi')
    }

    if (clean.length > MAX_XML_LENGTH) {
      throw new ValidationError('Diagram terlalu besar untuk disimpan')
    }

    if (!clean.includes('<mxGraphModel') && !clean.includes('<mxfile')) {
      throw new ValidationError('Format diagram tidak valid')
    }

    // Ownership is held by the report, not the tab.
    const tab = await prisma.skripsi_tabs.findFirst({
      where: { id: parseInt(tabId) },
      include: { skripsi_set: true },
    })

    if (!tab || tab.skripsi_set.user_id !== userId) {
      throw new NotFoundError('Tab tidak ditemukan')
    }

    const created = await prisma.skripsi_diagrams.create({
      data: {
        tab_id: tab.id,
        diagram_type: DIAGRAM_FORMAT,
        description: '',
        diagram_data: packDiagram(clean),
        creation_method: 'manual',
      },
    })

    await prisma.skripsi_sets.update({
      where: { id: tab.set_id },
      data: { updated_at: new Date() },
    })

    return { ...created, xml: clean }
  }
}
