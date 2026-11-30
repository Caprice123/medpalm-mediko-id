import { toJakartaISO } from '#utils/dateUtils'

// One diagram as the panel sees it. `xml` is the draw.io file — what the
// editor opens and what comes back when it is saved.
//
// It is null for rows made by the two earlier Diagram Builders, whose stored
// payload is an Excalidraw scene or an Eraser picture. Those are listed so a
// student's old work is not silently gone, but there is nothing to open, and
// `isEditable` is what the card reads rather than re-deriving it from a null.
export class SkripsiDiagramV2Serializer {
  static serializeOne(diagram) {
    return {
      id: diagram.id,
      description: diagram.description ?? '',
      xml: diagram.xml ?? null,
      isEditable: Boolean(diagram.xml),
      createdAt: toJakartaISO(diagram.created_at),
    }
  }

  static serialize(diagrams) {
    return (diagrams || []).map(diagram => this.serializeOne(diagram))
  }
}
