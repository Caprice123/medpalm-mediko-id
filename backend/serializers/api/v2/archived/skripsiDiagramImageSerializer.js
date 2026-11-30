import { toJakartaISO } from '#utils/dateUtils'

// A generated diagram picture. `imageUrl` is signed and expires within the
// hour, so it is for showing; `blobId` is what the document embeds, through
// /api/v1/blobs/:id, which never expires.
//
// `code` is the Eraser DSL the picture was drawn from, and is what the panel's
// edit box holds. It is empty for rows generated before the Eraser switch —
// those are pictures and nothing more, so the panel offers them no edit box.
export class SkripsiDiagramImageV2Serializer {
  static serializeOne(diagram) {
    return {
      id: diagram.id,
      description: diagram.description ?? '',
      imageUrl: diagram.imageUrl ?? null,
      blobId: diagram.blobId ?? null,
      code: diagram.code ?? '',
      createdAt: toJakartaISO(diagram.created_at),
    }
  }

  static serialize(diagrams) {
    return (diagrams || []).map(diagram => this.serializeOne(diagram))
  }
}
