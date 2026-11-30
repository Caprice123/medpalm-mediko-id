import prisma from '#prisma/client'
import { BaseService } from '#services/baseService'
import { NotFoundError } from '#errors/notFoundError'
import { unpackDiagram } from '#services/skripsi/v2/generateSkripsiDiagramV2Service'

// Every diagram in this tab, newest first, each with the draw.io file itself.
//
// V1's history service excludes `diagram_data` because an Excalidraw scene is
// large; a drawio file for a dozen boxes is a few kilobytes and a tab holds a
// handful of them, so the panel fetches once and opens any of them without a
// second round trip. Rows from the older formats come back with `xml: null` —
// they are listed, but there is nothing for the editor to open.
export class GetSkripsiDiagramsV2Service extends BaseService {
  static async call({ tabId, userId }) {
    const tab = await prisma.skripsi_tabs.findFirst({
      where: { id: parseInt(tabId) },
      include: { skripsi_set: true },
    })

    if (!tab || tab.skripsi_set.user_id !== userId) {
      throw new NotFoundError('Tab tidak ditemukan')
    }

    const diagrams = await prisma.skripsi_diagrams.findMany({
      where: { tab_id: tab.id },
      orderBy: { id: 'desc' },
    })

    return diagrams.map(diagram => ({ ...diagram, xml: unpackDiagram(diagram.diagram_data) }))
  }
}
