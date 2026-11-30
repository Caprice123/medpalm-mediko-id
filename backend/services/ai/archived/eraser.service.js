import { ValidationError } from '#errors/validationError'

const ENDPOINT = 'https://app.eraser.io/api/render/prompt'

// Flowcharts are what a PBL report wants: patofisiologi, alur diagnosis,
// alur tatalaksana are all boxes and arrows top to bottom. Eraser's other
// types (cloud architecture, ER, sequence) describe software.
const DEFAULT_DIAGRAM_TYPE = 'flowchart-diagram'

// Eraser renders a diagram from a description AND hands back the DSL it wrote,
// which is the whole reason this replaced the image model: an image is final,
// and the feedback was that the student has to be able to keep editing. The
// same endpoint re-renders edited DSL, so generating and editing are one call
// with a different source.
//
// API access is a paid Eraser plan. With no key configured the Diagram Builder
// says so rather than failing with a 401 the student cannot act on.
export class EraserService {
  static get isConfigured() {
    return Boolean(process.env.ERASER_API_KEY)
  }

  /**
   * @param {Object} params
   * @param {string} params.text - what to draw, or what to change about `code`
   * @param {string} [params.code] - existing DSL to edit instead of starting fresh
   * @param {string} [params.diagramType]
   * @returns {Promise<{imageUrl: string, code: string, diagramType: string, requestId: string|null}>}
   */
  static async render({ text, code = null, diagramType = DEFAULT_DIAGRAM_TYPE }) {
    if (!this.isConfigured) {
      throw new ValidationError('Diagram Builder belum dikonfigurasi. Hubungi admin untuk mengatur ERASER_API_KEY.')
    }

    const body = {
      text,
      diagramType,
      // The rendered PNG is downloaded into a blob immediately, so there is no
      // Eraser file to keep and nothing to clean up on their side.
      includeImage: true,
      background: true,
      theme: 'light',
      imageQuality: 2,
    }

    // Editing an existing diagram means handing back the code the student just
    // changed; `text` then reads as the instruction on top of it. Eraser treats
    // inlineCodeEdit and priorRequestId as alternative edit sources, so only
    // one is ever sent.
    if (code) {
      body.inlineCodeEdit = { code, diagramType }
    }

    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.ERASER_API_KEY}`,
      },
      body: JSON.stringify(body),
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      console.error(`[Eraser] render failed ${response.status}: ${detail.slice(0, 500)}`)

      // 503 is Eraser throttling and 401/403 is a key or plan problem. Both are
      // worth telling apart in Indonesian, because the student can retry one
      // and only an admin can fix the other.
      if (response.status === 503) {
        throw new ValidationError('Layanan diagram sedang sibuk, coba lagi sebentar lagi')
      }

      if (response.status === 401 || response.status === 403) {
        throw new ValidationError('Akses Diagram Builder ditolak. Periksa API key Eraser di pengaturan server.')
      }

      throw new ValidationError('Gagal membuat diagram, coba ubah deskripsinya')
    }

    const data = await response.json()
    const diagram = data.diagrams?.[0] ?? null

    if (!data.imageUrl) {
      throw new ValidationError('Diagram tidak terbentuk, coba perjelas deskripsinya')
    }

    return {
      imageUrl: data.imageUrl,
      // The DSL is what makes the result editable. A response without it still
      // renders; the panel just cannot offer the code box for that one.
      code: diagram?.code ?? '',
      diagramType: diagram?.diagramType ?? diagramType,
      requestId: data.requestId ?? null,
    }
  }
}
