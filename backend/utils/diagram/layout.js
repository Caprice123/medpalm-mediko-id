// Where each box goes.
//
// The model is never asked for coordinates — a model told to place boxes
// overlaps them — so it returns only which boxes exist and what points at
// what, and the geometry is worked out here.
//
// dagre would do this too, and V1 imported it, but it is not installed in this
// project and never was: that import is why V1's Mermaid service throws on
// load. A PBL flowchart is a short mostly-linear chain, so a layered pass is
// enough and costs less than a dependency.
export const NODE_SIZES = {
  start: { width: 160, height: 50 },
  end: { width: 160, height: 50 },
  box: { width: 190, height: 60 },
  diamond: { width: 180, height: 90 },
}

const H_GAP = 45
const V_GAP = 55

// Left edge of the drawing. draw.io's page starts at 0,0 and a diagram sitting
// against the corner is awkward to grab.
const MARGIN = 40

export const sizeOf = (shape) => NODE_SIZES[shape] || NODE_SIZES.box

// How many steps from the start each box is, by the LONGEST path rather than
// the shortest: a box that is both the next step after A and the fourth step
// after B belongs on row 4, or its incoming arrow points upwards.
//
// Relaxed a bounded number of times instead of walking the graph, so a cycle —
// which a model does produce, "syok → hipoksia → syok" — settles instead of
// looping forever.
export function rankNodes(nodes, edges) {
  const ranks = new Map(nodes.map(node => [node.id, 0]))

  for (let pass = 0; pass < nodes.length; pass += 1) {
    let moved = false

    for (const edge of edges) {
      const next = ranks.get(edge.from) + 1
      if (next > ranks.get(edge.to)) {
        ranks.set(edge.to, next)
        moved = true
      }
    }

    if (!moved) break
  }

  return ranks
}

// Positions every node, returning a copy with x, y, width and height.
export function layoutNodes(nodes, edges) {
  const ranks = rankNodes(nodes, edges)

  // Within a row the model's own order is kept. It writes the diagram in the
  // order the flow reads, so that order is already close to right, and a
  // crossing-reduction pass is not worth its weight for a dozen boxes.
  const byRank = []
  nodes.forEach((node) => {
    const rank = ranks.get(node.id)
    byRank[rank] = byRank[rank] || []
    byRank[rank].push(node)
  })

  // Ranks skip numbers: a cycle pushes a node past its neighbours, so rank 7
  // can end up empty while 8 is used. The holes are dropped before anything
  // measures this, because a hole spread into Math.max is NaN — and every box
  // then carried x="NaN" into the file, which draw.io cannot open at all.
  const rows = byRank.filter(Boolean)

  // Each row is centred on the widest row, so the flow reads down the middle.
  const rowWidths = rows.map(row => (
    row.reduce((total, node) => total + sizeOf(node.shape).width, 0) + H_GAP * (row.length - 1)
  ))
  const widest = Math.max(...rowWidths)

  const positioned = []
  let y = MARGIN

  rows.forEach((row, rank) => {
    const rowHeight = Math.max(...row.map(node => sizeOf(node.shape).height))
    let x = MARGIN + (widest - rowWidths[rank]) / 2

    row.forEach((node) => {
      const { width, height } = sizeOf(node.shape)

      positioned.push({
        ...node,
        x: Math.round(x),
        // Boxes of different heights on one row sit on a shared centre line,
        // otherwise a diamond beside a box looks like it belongs elsewhere.
        y: Math.round(y + (rowHeight - height) / 2),
        width,
        height,
      })

      x += width + H_GAP
    })

    y += rowHeight + V_GAP
  })

  return positioned
}
