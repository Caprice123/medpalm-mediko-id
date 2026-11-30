import { layoutNodes } from '#utils/diagram/layout'

// The draw.io file itself.
//
// A .drawio file is XML describing cells: one per box, one per arrow. It is
// built by hand here rather than asked of the model, because every attribute
// matters and one malformed one makes the whole file unreadable — and because
// the model has nothing to add to it beyond what it already told us.

// mxGraph style strings, not app theme colours: these travel inside the saved
// file and are read by draw.io, which knows nothing about our CSS variables.
// They are draw.io's own default palette, so an edited diagram and a generated
// one look like the same tool made them.
// Times New Roman, like the report the diagram is going into: draw.io's own
// default is Helvetica, which reads as a screenshot from another document the
// moment the figure sits under a paragraph of body text.
const FONT = 'fontFamily=Times New Roman;fontSize=12;'

const SHAPE_STYLES = {
  start: `rounded=1;arcSize=50;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;${FONT}`,
  end: `rounded=1;arcSize=50;whiteSpace=wrap;html=1;fillColor=#f8cecc;strokeColor=#b85450;${FONT}`,
  box: `rounded=0;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;${FONT}`,
  diamond: `rhombus;whiteSpace=wrap;html=1;fillColor=#fff2cc;strokeColor=#d6b656;${FONT}`,
}

// Orthogonal, so an arrow routes around the boxes between its ends instead of
// cutting through them — the thing that made the previous canvas fall apart as
// soon as a student moved a box.
const EDGE_STYLE = 'edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;exitX=0.5;exitY=1;entryX=0.5;entryY=0;'
  + 'fontFamily=Times New Roman;fontSize=11;'

// Labels come from the model and go into XML attributes, where an unescaped
// `<` or `&` truncates the document. "TD <40%" and "ibu & anak" are both
// things a medical flowchart genuinely says.
const escapeXml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;')

export function buildDrawioXml({ nodes, edges, title = 'Diagram' }) {
  const positioned = layoutNodes(nodes, edges)

  const cells = positioned.map(node => [
    `        <mxCell id="${escapeXml(node.id)}" value="${escapeXml(node.label)}"`,
    ` style="${SHAPE_STYLES[node.shape] || SHAPE_STYLES.box}" vertex="1" parent="1">`,
    `\n          <mxGeometry x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" as="geometry" />`,
    '\n        </mxCell>',
  ].join(''))

  const arrows = edges.map((edge, index) => [
    `        <mxCell id="edge-${index + 1}" value="${escapeXml(edge.label || '')}"`,
    ` style="${EDGE_STYLE}" edge="1" parent="1"`,
    ` source="${escapeXml(edge.from)}" target="${escapeXml(edge.to)}">`,
    '\n          <mxGeometry relative="1" as="geometry" />',
    '\n        </mxCell>',
  ].join(''))

  return [
    '<mxfile host="app.diagrams.net">',
    `  <diagram name="${escapeXml(title)}">`,
    '    <mxGraphModel dx="800" dy="600" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="850" pageHeight="1100" math="0" shadow="0">',
    '      <root>',
    '        <mxCell id="0" />',
    '        <mxCell id="1" parent="0" />',
    ...cells,
    ...arrows,
    '      </root>',
    '    </mxGraphModel>',
    '  </diagram>',
    '</mxfile>',
  ].join('\n')
}
