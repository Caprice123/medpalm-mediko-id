import { ValidationError } from '#errors/validationError'

const SHAPES = ['start', 'box', 'diamond', 'end']

// The reply is a string: the model services hand back `response.text` and
// parse nothing, whatever the brief asked for. So the JSON is read here, at the
// same boundary that polices the rest, and a model that wrapped its answer in a
// code fence is unwrapped rather than failed - they do it often enough that
// treating it as the student's fault would be a lie.
const parseStructure = (reply) => {
  const body = String(reply ?? '')
    .trim()
    .replace(/^```[a-z]*\s*/i, '')
    .replace(/```$/, '')
    .trim()

  try {
    return JSON.parse(body)
  } catch {
    console.error(`[Diagram] jawaban model bukan JSON: ${body.slice(0, 200)}`)
    return null
  }
}

const MAX_NODES = 40
const MAX_LABEL = 200

// What the model returns is text it chose the shape of, so nothing in it can
// be taken on trust: ids repeat, arrows point at boxes that were never
// written, labels arrive as numbers. This is the boundary where that becomes
// either a usable diagram or a clear error.
export function normalizeDiagramStructure(reply) {
  const raw = typeof reply === 'string' ? parseStructure(reply) : reply
  const rawNodes = Array.isArray(raw?.nodes) ? raw.nodes : []

  const nodes = []
  const seen = new Set()

  for (const candidate of rawNodes) {
    const id = String(candidate?.id ?? '').trim()
    const label = String(candidate?.label ?? '').trim()

    // A box with no id cannot be pointed at and a box with no label is an
    // empty rectangle: neither is worth placing.
    if (!id || !label || seen.has(id)) continue

    seen.add(id)
    nodes.push({
      id,
      label: label.slice(0, MAX_LABEL),
      shape: SHAPES.includes(candidate?.shape) ? candidate.shape : 'box',
    })

    if (nodes.length >= MAX_NODES) break
  }

  if (nodes.length < 2) {
    throw new ValidationError('AI tidak berhasil menyusun diagram dari deskripsi itu. Coba tulis lebih spesifik.')
  }

  // An arrow to a box that does not exist is dropped rather than failing the
  // whole generation: the diagram opens in an editor the student is about to
  // change anyway, and one missing arrow is cheaper to redraw than a whole
  // diagram is to regenerate.
  // shortcut: a dropped arrow is only logged, not surfaced in the UI — revisit
  // if students report arrows going missing rather than being wrong.
  const edges = []

  for (const candidate of Array.isArray(raw?.edges) ? raw.edges : []) {
    const from = String(candidate?.from ?? '').trim()
    const to = String(candidate?.to ?? '').trim()

    if (!seen.has(from) || !seen.has(to) || from === to) {
      console.warn(`[Diagram] panah dilewati: ${from || '?'} → ${to || '?'}`)
      continue
    }

    const label = String(candidate?.label ?? '').trim()
    edges.push({ from, to, label: label.slice(0, MAX_LABEL) })
  }

  return { nodes, edges }
}
