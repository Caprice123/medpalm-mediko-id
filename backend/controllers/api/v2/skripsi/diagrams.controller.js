import { GenerateDiagramService } from '#services/skripsi/generateDiagramService'
import { SaveTabDiagramService } from '#services/skripsi/saveTabDiagramService'
import { GetDiagramHistoryService } from '#services/skripsi/getDiagramHistoryService'
import { GetDiagramDetailService } from '#services/skripsi/getDiagramDetailService'
import { UpdateDiagramService } from '#services/skripsi/updateDiagramService'
import { CreateDiagramService } from '#services/skripsi/createDiagramService'
import { ValidationError } from '#errors/validationError'
import { GenerateSkripsiDiagramV2Service } from '#services/skripsi/v2/generateSkripsiDiagramV2Service'
import { GetSkripsiDiagramsV2Service } from '#services/skripsi/v2/getSkripsiDiagramsV2Service'
import { SaveSkripsiDiagramV2Service } from '#services/skripsi/v2/saveSkripsiDiagramV2Service'
import { CreateSkripsiDiagramV2Service } from '#services/skripsi/v2/createSkripsiDiagramV2Service'
import { SkripsiDiagramV2Serializer } from '#serializers/api/v2/skripsiDiagramSerializer'

// Diagram business logic is unchanged between V1 and V2 — the same services
// answer both. What changes is the error handling: V1 wrapped each action in
// its own try/catch that string-matched `error.message` for 'not found' to
// choose a status code, and reported failures as a bare `{ error }` body that
// no other endpoint in the project uses. Here the errors carry their own
// status through asyncHandler, like every other route.
class SkripsiDiagramsV2Controller {
  async generate(req, res) {
    const { type, detailLevel, orientation, layoutStyle, description } = req.body

    if (!description || !description.trim()) {
      throw new ValidationError('Deskripsi diagram wajib diisi')
    }

    const result = await GenerateDiagramService.call({
      tabId: parseInt(req.params.tabId),
      userId: req.user.id,
      diagramConfig: {
        type,
        detailLevel,
        orientation,
        layoutStyle,
        description: description.trim(),
      },
    })

    return res.status(200).json({ data: result })
  }

  // The history list deliberately omits diagram_data: a stored canvas is large
  // and the list only needs to name its entries.
  async history(req, res) {
    const diagrams = await GetDiagramHistoryService.call({
      tabId: parseInt(req.params.tabId),
      userId: req.user.id,
    })

    return res.status(200).json({ data: diagrams })
  }

  async show(req, res) {
    const diagram = await GetDiagramDetailService.call({
      diagramId: parseInt(req.params.diagramId),
      userId: req.user.id,
    })

    return res.status(200).json({ data: diagram })
  }

  // A diagram the user drew rather than generated.
  async create(req, res) {
    const { diagramData, diagramConfig, creationMethod } = req.body

    if (!diagramData) {
      throw new ValidationError('Data diagram wajib diisi')
    }

    const result = await CreateDiagramService.call({
      tabId: parseInt(req.params.tabId),
      userId: req.user.id,
      diagramData,
      diagramConfig,
      creationMethod: creationMethod || 'manual',
    })

    return res.status(201).json({ data: result })
  }

  async update(req, res) {
    const { diagramData } = req.body

    if (!diagramData) {
      throw new ValidationError('Data diagram wajib diisi')
    }

    const result = await UpdateDiagramService.call({
      diagramId: parseInt(req.params.diagramId),
      userId: req.user.id,
      diagramData,
    })

    return res.status(200).json({ data: result })
  }

  // The Diagram Builder: the student describes a flow and gets a draw.io file
  // laid out from it, which they then edit like any other document.
  async generateDrawio(req, res) {
    const diagram = await GenerateSkripsiDiagramV2Service.call({
      tabId: req.params.tabId,
      userId: req.user.id,
      description: req.body.description,
      context: req.body.context,
      mentions: req.body.mentions ?? null,
      // Sent from a diagram's own page: rebuild that one rather than adding
      // another to the list.
      diagramId: req.body.diagramId ?? null,
    })

    return res.status(diagram.id && req.body.diagramId ? 200 : 201)
      .json({ data: SkripsiDiagramV2Serializer.serializeOne(diagram) })
  }

  // The first autosave of a canvas the student started from nothing.
  async createDrawio(req, res) {
    const diagram = await CreateSkripsiDiagramV2Service.call({
      tabId: req.params.tabId,
      userId: req.user.id,
      xml: req.body.xml,
    })

    return res.status(201).json({ data: SkripsiDiagramV2Serializer.serializeOne(diagram) })
  }

  // The student edited the diagram and closed the editor. In place: this is a
  // correction to one diagram, not a new one.
  async saveDrawio(req, res) {
    const diagram = await SaveSkripsiDiagramV2Service.call({
      diagramId: req.params.diagramId,
      userId: req.user.id,
      xml: req.body.xml,
    })

    return res.status(200).json({ data: SkripsiDiagramV2Serializer.serializeOne(diagram) })
  }

  // Everything made for this tab so far, newest first.
  async drawioList(req, res) {
    const diagrams = await GetSkripsiDiagramsV2Service.call({
      tabId: req.params.tabId,
      userId: req.user.id,
    })

    return res.status(200).json({ data: SkripsiDiagramV2Serializer.serialize(diagrams) })
  }

  // The diagram builder autosaves its canvas into the tab's own content, so
  // an in-progress drawing survives a reload without being saved as a version.
  async saveCanvas(req, res) {
    const { diagramData } = req.body

    if (!diagramData) {
      throw new ValidationError('Data diagram wajib diisi')
    }

    const result = await SaveTabDiagramService.call({
      tabId: parseInt(req.params.tabId),
      userId: req.user.id,
      diagramData,
    })

    return res.status(200).json({ data: result })
  }
}

export default new SkripsiDiagramsV2Controller()
