import { jest } from '@jest/globals'
import { rankNodes, layoutNodes } from '#utils/diagram/layout'
import { buildDrawioXml } from '#utils/diagram/mxgraph'
import { normalizeDiagramStructure } from '#utils/diagram/normalizeStructure'

const node = (id, shape = 'box') => ({ id, label: `Label ${id}`, shape })

describe('rankNodes', () => {
  it('puts each node below every node that points at it', () => {
    const nodes = [node('a'), node('b'), node('c')]
    const edges = [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }]

    const ranks = rankNodes(nodes, edges)

    expect(ranks.get('a')).toBe(0)
    expect(ranks.get('b')).toBe(1)
    expect(ranks.get('c')).toBe(2)
  })

  it('uses the longest path, so no arrow ever points upwards', () => {
    const nodes = [node('a'), node('b'), node('c')]
    // c is reachable in one step from a and in two via b: the two wins.
    const edges = [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'a', to: 'c' }]

    const ranks = rankNodes(nodes, edges)

    expect(ranks.get('c')).toBe(2)
  })

  it('settles on a cycle instead of looping forever', () => {
    const nodes = [node('a'), node('b')]
    const edges = [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }]

    const ranks = rankNodes(nodes, edges)

    expect(Number.isFinite(ranks.get('a'))).toBe(true)
    expect(Number.isFinite(ranks.get('b'))).toBe(true)
  })
})

describe('layoutNodes', () => {
  it('never overlaps two boxes on the same row', () => {
    const nodes = [node('a'), node('b', 'diamond'), node('c')]
    const edges = [{ from: 'a', to: 'b' }, { from: 'a', to: 'c' }]

    const placed = layoutNodes(nodes, edges)
    const row = placed.filter(item => item.id !== 'a').sort((x, y) => x.x - y.x)

    expect(row[0].x + row[0].width).toBeLessThanOrEqual(row[1].x)
  })

  it('puts a later step below an earlier one', () => {
    const placed = layoutNodes([node('a'), node('b')], [{ from: 'a', to: 'b' }])
    const [a, b] = ['a', 'b'].map(id => placed.find(item => item.id === id))

    expect(b.y).toBeGreaterThan(a.y + a.height)
  })
})

describe('buildDrawioXml', () => {
  it('escapes characters that would truncate the file', () => {
    const xml = buildDrawioXml({
      nodes: [
        { id: 'n1', label: 'TD <40% & turun', shape: 'box' },
        { id: 'n2', label: 'Syok', shape: 'end' },
      ],
      edges: [{ from: 'n1', to: 'n2', label: '"ya"' }],
    })

    expect(xml).toContain('TD &lt;40% &amp; turun')
    expect(xml).not.toContain('<40%')
    expect(xml).toContain('&quot;ya&quot;')
  })

  it('writes one cell per box and one per arrow, inside a single model', () => {
    const xml = buildDrawioXml({
      nodes: [node('n1'), node('n2')],
      edges: [{ from: 'n1', to: 'n2' }],
    })

    expect(xml.match(/vertex="1"/g)).toHaveLength(2)
    expect(xml.match(/edge="1"/g)).toHaveLength(1)
    expect(xml).toContain('source="n1" target="n2"')
    expect(xml.match(/<mxGraphModel/g)).toHaveLength(1)
  })
})

describe('normalizeDiagramStructure', () => {
  it('drops arrows pointing at boxes the model never wrote', () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})

    const result = normalizeDiagramStructure({
      nodes: [node('a'), node('b')],
      edges: [{ from: 'a', to: 'b' }, { from: 'a', to: 'ghost' }],
    })

    expect(result.edges).toHaveLength(1)
    expect(result.edges[0].to).toBe('b')
  })

  it('drops repeated ids rather than placing two boxes on one id', () => {
    const result = normalizeDiagramStructure({
      nodes: [node('a'), node('a'), node('b')],
      edges: [],
    })

    expect(result.nodes.map(item => item.id)).toEqual(['a', 'b'])
  })

  it('falls back to a plain box for a shape it does not know', () => {
    const result = normalizeDiagramStructure({
      nodes: [{ id: 'a', label: 'A', shape: 'hexagon' }, node('b')],
      edges: [],
    })

    expect(result.nodes[0].shape).toBe('box')
  })

  it('refuses a reply with nothing usable in it', () => {
    expect(() => normalizeDiagramStructure({ nodes: [{ id: '', label: '' }] }))
      .toThrow(/tidak berhasil menyusun diagram/)
  })

  // The model services return response.text and parse nothing, so what arrives
  // here is a string. Reading it as an object was why every single generation
  // failed with "coba tulis lebih spesifik" no matter how specific it was.
  it('reads the reply when it arrives as JSON text', () => {
    const reply = '{"nodes":[{"id":"a","label":"A","shape":"start"},{"id":"b","label":"B"}],'
      + '"edges":[{"from":"a","to":"b","label":"lalu"}]}'

    const result = normalizeDiagramStructure(reply)

    expect(result.nodes.map(item => item.id)).toEqual(['a', 'b'])
    expect(result.edges).toEqual([{ from: 'a', to: 'b', label: 'lalu' }])
  })

  it('unwraps a code fence the model added around its JSON', () => {
    const reply = [
      '```json',
      '{"nodes":[{"id":"a","label":"A"},{"id":"b","label":"B"}],"edges":[]}',
      '```',
    ].join('\n')

    expect(normalizeDiagramStructure(reply).nodes).toHaveLength(2)
  })

  it('refuses prose rather than letting it through as an empty diagram', () => {
    expect(() => normalizeDiagramStructure('Tentu, berikut diagramnya: mulai dari ...'))
      .toThrow(/tidak berhasil menyusun diagram/)
  })
})
